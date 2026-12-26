// Le rouge à lèvres : les lèvres sont repérées à chaque image, puis teintées sur la carte graphique en gardant leurs plis et leurs reflets.
// L'exemple a ses points déjà relevés ; le modèle n'est chargé que pour la caméra ou une photo. Rien ne quitte l'appareil.
import exemple from './media/exemple.webp';
import modele from './media/face_landmarker.task';
import points from './media/exemple.json';

const $ = s => document.querySelector(s), RVB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const cv = $('#vue'), g = cv.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
if (!g) { document.body.classList.add('sans'); throw Error('WebGL 2 indisponible'); }
const DEHORS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185], DEDANS = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];      // les deux contours, dans la numérotation du modèle

const CODE = `#version 300 es
precision highp float;
in vec2 u; out vec4 o; uniform sampler2D t, masque; uniform vec2 cadre, milieu; uniform vec4 boite; uniform vec3 teinte; uniform float force, brillant, moyenne, jour, miroir;
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 ecran(vec3 c){return mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float bord(vec2 b){float s=texture(masque,b).r*2.;for(int i=0;i<8;i++){float a=float(i)*.7854;vec2 e=vec2(cos(a)/512.,sin(a)/320.);s+=texture(masque,b+e*3.).r+texture(masque,b+e*6.).r*.6;}return smoothstep(.12,.95,s/14.8);}      // un bord doux, comme le pigment sur la peau
void main(){
  vec2 q=milieu+(u-.5)*cadre; if(miroir>.5)q.x=1.-q.x; vec3 p=lin(texture(t,q).rgb); vec2 b=(q-boite.xy)/boite.zw;
  float m=all(greaterThan(b,vec2(0)))&&all(lessThan(b,vec2(1)))?bord(b):0.;
  if(m>.003&&force>0.){
    float L=lum(p),r=L/moyenne,terne=1.-smoothstep(.10,.24,(max(p.r,max(p.g,p.b))-min(p.r,min(p.g,p.b)))/max(max(p.r,p.g),1e-3));
    m*=1.-terne*smoothstep(1.3,2.2,r);                                                 // une dent est claire et sans couleur : elle reste blanche
    vec3 c=lin(teinte)*jour*pow(clamp(r,.02,2.2),mix(.72,.95,brillant));                // le pigment remplace la couleur, la lumière et les plis restent
    float eclat=max(r-mix(1.55,1.12,brillant),0.)*moyenne; c+=eclat*mix(.10,1.5,brillant);      // mat : les reflets s'éteignent ; brillant : ils ressortent, blancs comme la lampe
    p=mix(p,c,m*force);
  }
  o=vec4(ecran(clamp(p,0.,1.)),1);
}`;
const P = g.createProgram(), sh = (T, s) => { const x = g.createShader(T); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(x)); g.attachShader(P, x); };
sh(g.VERTEX_SHADER, '#version 300 es\nout vec2 u;void main(){vec2 a=vec2(gl_VertexID==1?3:-1,gl_VertexID==2?3:-1);u=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0,1);}'); sh(g.FRAGMENT_SHADER, CODE);
g.linkProgram(P); if (!g.getProgramParameter(P, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(P)); g.useProgram(P);
const U = new Proxy({}, { get: (o, k) => o[k] ??= g.getUniformLocation(P, k) });
for (const i of [0, 1]) { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, g.createTexture()); for (const [a, b] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, a, b); }
g.uniform1i(U.t, 0); g.uniform1i(U.masque, 1);

const TEINTES = [['Nude', '#b9705f'], ['Rose', '#c9506b'], ['Corail', '#d8523f'], ['Rouge', '#b3121f'], ['Cerise', '#8e0f2c'], ['Bordeaux', '#5e1020'], ['Prune', '#5b1e45'], ['Brun', '#6b3428']];
const etat = { teinte: TEINTES[3][1], force: .85, brillant: .35, avant: false, mode: 'exemple', levres: points, visage: true };
const calque = document.createElement('canvas'), d = calque.getContext('2d'), petit = document.createElement('canvas'), k = petit.getContext('2d', { willReadFrequently: true }); calque.width = 512; calque.height = 320; petit.width = 32; petit.height = 20;
const camera = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
const fige = document.createElement('canvas'), fg = fige.getContext('2d'); let source = null, largeur = 1, hauteur = 1, moyenne = null, jour = 1;

// ---------- lèvres ----------
const contour = (L, B) => { const p = L.map(([x, y]) => [(x - B[0]) / B[2] * 512, (y - B[1]) / B[3] * 320]), n = p.length, q = i => p[(i + n) % n], t = (i, s) => [0, 1].map(k => q(i)[k] + s * (q(i + 1)[k] - q(i - 1)[k]) / 6); d.moveTo(...p[0]); for (let i = 0; i < n; i++) d.bezierCurveTo(...t(i, 1), ...t(i + 1, -1), ...q(i + 1)); d.closePath(); };      // une courbe qui passe par chaque point
const preparer = () => {      // dessine le masque dans une petite boîte autour de la bouche, et relève la clarté des lèvres
  const { dehors, dedans } = etat.levres, X = dehors.map(p => p[0]), Y = dehors.map(p => p[1]), l = Math.max(...X) - Math.min(...X), h = Math.max(...Y) - Math.min(...Y), B = [Math.min(...X) - l * .12, Math.min(...Y) - h * .2, l * 1.24, h * 1.4];
  d.fillStyle = '#000'; d.fillRect(0, 0, 512, 320); d.fillStyle = '#fff'; d.beginPath(); contour(dehors, B); contour(dedans, B); d.fill('evenodd');
  g.activeTexture(g.TEXTURE1); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, calque); g.activeTexture(g.TEXTURE0); g.uniform4fv(U.boite, B);
  k.drawImage(source, B[0] * largeur, B[1] * hauteur, B[2] * largeur, B[3] * hauteur, 0, 0, 32, 20); const I = k.getImageData(0, 0, 32, 20).data; k.drawImage(calque, 0, 0, 32, 20); const M = k.getImageData(0, 0, 32, 20).data;
  let s = 0, n = 0, peau = 0, a = 0; for (let i = 0; i < I.length; i += 4) { const y = .2126 * (I[i] / 255) ** 2.2 + .7152 * (I[i + 1] / 255) ** 2.2 + .0722 * (I[i + 2] / 255) ** 2.2, m = M[i] / 255, H = Math.max(I[i], I[i + 1], I[i + 2], 1), vif = Math.min(1, .02 + Math.max(0, (H - Math.min(I[i], I[i + 1], I[i + 2])) / H - .15) * 8); s += y * m * vif; n += m * vif; if (m < .05) { peau += y; a++; } }
  if (n < .1) return;      // vif : ni les dents ni le fond ne comptent dans la clarté des lèvres
  const x = Math.max(s / n, .008), v = .12 + 1.05 * (1 - Math.exp(-5.2 * peau / Math.max(a, 1))), f = moyenne === null || etat.mode !== 'camera' ? 1 : .25; moyenne = (moyenne ?? x) * (1 - f) + x * f; jour = jour * (1 - f) + v * f;      // lissé d'une image à l'autre : la teinte ne clignote pas
};
const lisser = (A, N) => {      // immobile : très lissé ; en mouvement : presque pas, pour ne pas traîner
  if (!A) return N; const l = Math.hypot(N.dehors[0][0] - N.dehors[10][0], N.dehors[0][1] - N.dehors[10][1]), v = N.dehors.reduce((s, p, i) => s + Math.hypot(p[0] - A.dehors[i][0], p[1] - A.dehors[i][1]), 0) / 20 / l, f = Math.min(1, .35 + v * 14), m = (a, b) => b.map((p, i) => [a[i][0] + (p[0] - a[i][0]) * f, a[i][1] + (p[1] - a[i][1]) * f]);
  return { dehors: m(A.dehors, N.dehors), dedans: m(A.dedans, N.dedans) };
};
let repere = null, heure = 0;
const reperer = () => repere ??= (async () => {
  aide('Chargement du repérage des lèvres, une seule fois…'); const { FaceLandmarker } = await import(new URL('vision/vision.js', document.baseURI)), base = new URL('vision/', document.baseURI).href;
  const regle = async delegate => {      // un essai à blanc : certains navigateurs n'échouent qu'à la première image
    const blanc = document.createElement('canvas'); blanc.width = blanc.height = 64; blanc.getContext('2d').fillRect(0, 0, 64, 64);
    const R = await FaceLandmarker.createFromOptions({ wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' }, { baseOptions: { modelAssetPath: new URL(modele, document.baseURI).href, delegate }, canvas: document.createElement('canvas'), runningMode: 'VIDEO', numFaces: 1 });
    R.detectForVideo(blanc, heure = Math.max(heure + 1, performance.now())); return R;
  };
  return regle('GPU').catch(() => regle('CPU'));
})().catch(e => { repere = null; throw e; });
const trouver = (R, image) => { const F = R.detectForVideo(image, heure = Math.max(heure + 1, performance.now())).faceLandmarks[0], c = L => L.map(i => [F[i].x, F[i].y]); return F && { dehors: c(DEHORS), dedans: c(DEDANS) }; };

// ---------- image ----------
const tracer = () => {
  const r = Math.min(devicePixelRatio, 2), w = Math.round(cv.clientWidth * r), h = Math.round(cv.clientHeight * r); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } if (!source) return;
  const f = (w / h) / (largeur / hauteur); g.viewport(0, 0, w, h); const C = [Math.min(1, f), Math.min(1, 1 / f)]; etat.milieu = C.map((c, i) => etat.mode === 'photo' && etat.levres ? Math.min(1 - c / 2, Math.max(c / 2, etat.levres.dehors[15][i] - (i ? .08 * c : 0))) : .5); g.uniform2f(U.cadre, ...C); g.uniform2f(U.milieu, ...etat.milieu); g.uniform3fv(U.teinte, RVB(etat.teinte)); g.uniform1f(U.force, etat.avant || !etat.levres || !etat.visage ? 0 : etat.force); g.uniform1f(U.brillant, etat.brillant); g.uniform1f(U.moyenne, moyenne ?? .1); g.uniform1f(U.jour, jour); g.uniform1f(U.miroir, +(etat.mode === 'camera')); g.drawArrays(g.TRIANGLES, 0, 3);
};
const poser = (image, w, h) => { source = image; largeur = w; hauteur = h; g.activeTexture(g.TEXTURE0); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, image); if (etat.levres && etat.visage) preparer(); tracer(); };
const aide = t => { $('#aide').textContent = t; };
const montrer = () => { for (const m of ['exemple', 'camera', 'photo']) $('#' + m).setAttribute('aria-pressed', etat.mode === m); $('#teintes').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.value === etat.teinte)); tracer(); };
const arreter = () => { camera.srcObject?.getTracks().forEach(t => t.stop()); camera.srcObject = null; };
const changer = (mode, levres = null) => { etat.mode = mode; etat.levres = levres; etat.visage = !!levres; moyenne = null; montrer(); };
const depuis = async b => { const i = await createImageBitmap(b, { imageOrientation: 'from-image' }), M = Math.min(1, 2560 / Math.max(i.width, i.height)); if (M === 1) return i; const c = document.createElement('canvas'); c.width = i.width * M; c.height = i.height * M; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c; };
const photo = (async () => { const r = await fetch(new URL(exemple, document.baseURI)); if (!r.ok) throw Error(r.status); return depuis(await r.blob()); })();
const montrerExemple = async () => { arreter(); const i = await photo; changer('exemple', points); aide(''); poser(i, i.width, i.height); };

let derniere = -1, perdu = 0, vues = 0, demande = 0; const suivre = (R, moi) => {
  if (moi !== demande) return; requestAnimationFrame(() => suivre(R, moi)); if (camera.readyState < 2 || camera.currentTime === derniere) return; derniere = camera.currentTime; vues++;
  if (fige.width !== camera.videoWidth || fige.height !== camera.videoHeight) { fige.width = camera.videoWidth; fige.height = camera.videoHeight; } fg.drawImage(camera, 0, 0);      // la caméra avance pendant le calcul : on repère et on peint la même image
  const N = trouver(R, fige); if (N) { etat.levres = lisser(perdu ? null : etat.levres, N); etat.visage = true; perdu = 0; aide(''); } else { etat.visage = false; if (++perdu > 20) aide('Place ton visage face à la caméra.'); }
  poser(fige, fige.width, fige.height);
};
$('#exemple').onclick = () => { demande++; montrerExemple(); };
$('#camera').onclick = async () => {
  const moi = ++demande; try { arreter(); const flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); if (moi !== demande) return flux.getTracks().forEach(t => t.stop()); camera.srcObject = flux; await camera.play(); }
  catch { return aide(navigator.mediaDevices ? 'La caméra n’est pas accessible. Autorise-la dans le navigateur, puis réessaie.' : 'La caméra demande une adresse sécurisée (https).'); }
  try { const R = await reperer(); if (moi !== demande) return; changer('camera'); derniere = -1; perdu = 4; aide(''); suivre(R, moi); } catch (e) { console.error(e); arreter(); aide('Le repérage n’a pas pu se charger. Vérifie la connexion, puis réessaie.'); }
};
$('#photo').onclick = () => $('#fichier').click();
$('#fichier').onchange = async e => {
  const f = e.target.files[0], moi = ++demande; e.target.value = ''; if (!f) return; arreter();
  let i; try { i = await depuis(f); } catch { return aide('Cette image ne peut pas être lue. Essaie une photo JPEG ou PNG.'); }
  try { const R = await reperer(); if (moi !== demande) return; let N; for (let n = 0; n < 6; n++) N = trouver(R, i) || N; changer('photo', N); aide(N ? '' : 'Aucun visage trouvé. Essaie une photo de face, plus proche.'); poser(i, i.width, i.height); } catch (x) { console.error(x); aide('Le repérage n’a pas pu se charger. Vérifie la connexion, puis réessaie.'); }
};
TEINTES.forEach(([nom, t]) => { const b = document.createElement('button'); b.value = t; b.className = 'teinte'; b.style.setProperty('--c', t); b.setAttribute('aria-label', nom); b.title = nom; b.onclick = () => { etat.teinte = t; montrer(); }; $('#teintes').append(b); });
$('#force').oninput = e => { etat.force = +e.target.value; tracer(); }; $('#brillant').oninput = e => { etat.brillant = +e.target.value; tracer(); };
const comparer = v => { etat.avant = v; $('#avant').setAttribute('aria-pressed', v); tracer(); }; $('#avant').onclick = () => comparer(!etat.avant);
addEventListener('resize', tracer); addEventListener('pagehide', arreter);
await montrerExemple(); window.levres = { etat, reperer, trouver, source: () => source, taille: () => [largeur, hauteur], images: () => vues }; window.pret = true;
