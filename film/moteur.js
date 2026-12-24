// La caméra du film. Chaque image est la moyenne de plusieurs prises : l'objectif bouge dans son ouverture (flou de profondeur),
// le temps avance pendant l'obturation (flou de mouvement), et le point se décale dans le pixel (contours lisses). Rien ne dépend de l'horloge.
import * as THREE from 'three';

export { THREE };
export const L = 1920, H = 1080, IPS = 24;
export const RVB = h => new THREE.Vector3(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
export const doux = (t, a, b) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * x * (x * (x * 6 - 15) + 10); };
/** Courbe lisse par des points [instant, valeur ou liste de valeurs]. */
export const piste = K => t => {
  const n = K.length - 1; let i = 0; while (i < n - 1 && t > K[i + 1][0]) i++;
  const [a, b] = [K[i], K[i + 1]], d = b[0] - a[0], x = Math.min(1, Math.max(0, (t - a[0]) / d)), x2 = x * x, x3 = x2 * x;
  const pente = (j, k) => { if (!j || j === n) return 0; const p = K[j - 1], s = K[j + 1]; return ([].concat(s[1])[k] - [].concat(p[1])[k]) / (s[0] - p[0]) * d; };
  const r = [].concat(a[1]).map((va, k) => va * (2 * x3 - 3 * x2 + 1) + pente(i, k) * (x3 - 2 * x2 + x) + [].concat(b[1])[k] * (3 * x2 - 2 * x3) + pente(i + 1, k) * (x3 - x2));
  return Array.isArray(a[1]) ? r : r[0];
};

export const cv = Object.assign(document.createElement('canvas'), { width: L, height: H }); document.body.append(cv);
export const rendu = new THREE.WebGLRenderer({ canvas: cv, preserveDrawingBuffer: true, antialias: false }); rendu.setPixelRatio(1); rendu.setSize(L, H, false); rendu.autoClear = false; rendu.outputColorSpace = THREE.LinearSRGBColorSpace;
const R = t => new THREE.WebGLRenderTarget(L, H, { type: t, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), prise = R(THREE.HalfFloatType), somme = R(THREE.FloatType);

const memoire = new Map();
export const regler = T => Object.assign(T, { flipY: false, colorSpace: THREE.NoColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8, needsUpdate: true });
/** Une image du disque -> texture. Les plus anciennes sont libérées. */
export async function texture(url) {
  let T = memoire.get(url); if (T) { memoire.delete(url); memoire.set(url, T); return T; }
  const r = await fetch(url); if (!r.ok) throw Error(url + ' ' + r.status);
  T = regler(new THREE.Texture(await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))); memoire.set(url, T);
  if (memoire.size > 26) { const [u, v] = memoire.entries().next().value; memoire.delete(u); v.image.close?.(); v.dispose(); }
  return T;
}

const SOMMET = 'varying vec2 u;void main(){u=vec2(uv.x,1.-uv.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', CARRE = new THREE.PlaneGeometry(1, 1);
export const matiere = (code, uniforms) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, vertexShader: SOMMET, fragmentShader: 'varying vec2 u;\n' + code, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])) });
export const plan = (l, h, m) => { const p = new THREE.Mesh(CARRE, m); p.scale.set(l, h, 1); return p; };
/** Une photo à trois étages (reste, contour, part de tissu), debout dans l'espace. La formule est celle de la boutique (boutique/src/image.js). mode : 0 entière, 1 le reste, 2 le contour, 3 la part de tissu, 4 l'ombre portée. */
export const photo = (l, h, ref, mode = 0) => plan(l, h, matiere(`uniform sampler2D t;uniform vec3 c1,c2;uniform float ref,front,voile,pied,teint;uniform int mode;
vec3 etage(float i){return texture2D(t,vec2(u.x,(i+clamp(u.y,.0015,.9985))/3.)).rgb;}
void main(){
 if(mode==4){float a=0.;for(int i=-2;i<3;i++)for(int j=-2;j<3;j++)a+=textureLod(t,vec2(u.x+float(i)*.03,(1.+clamp(u.y+float(j)*.03,.02,.98))/3.),6.).g/25.;gl_FragColor=vec4(vec3(.30,.31,.33),a*voile*smoothstep(0.,.16,min(min(u.x,1.-u.x),min(u.y,1.-u.y))));return;}
 float a=clamp((etage(1.).g-.012)/.976,0.,1.),s=etage(2.).g/ref; vec3 c=mix(c2,c1,smoothstep(front-.05,front+.05,u.x*.55+u.y*.85)); float l=dot(c,vec3(.299,.587,.114)),k=s*pow(max(s,.3),-.4*smoothstep(.3,.7,l)),tissu=smoothstep(.03,.12,s);
 vec3 o=min(etage(0.)+c*k,1.); if(mode==1)a*=(1.-tissu)*(1.-smoothstep(.16,.10,max(o.r,o.g))*smoothstep(.10,.2,textureLod(t,vec2(u.x,(2.+clamp(u.y,.03,.97))/3.),6.).g/ref))*smoothstep(.42,.24,textureLod(t,vec2(u.x,(2.+clamp(u.y,.03,.97))/3.),5.).g/ref)*(u.y>.18&&u.y<.72&&(u.x<mix(.512,.541,smoothstep(.175,.215,u.y))||u.x>.69)?0.:1.); if(mode==2){o=vec3(.19,.195,.21);a*=.9;} if(mode==3){o=mix(vec3(.86)*s,c*k,teint);a*=tissu;}
 a*=voile*smoothstep(0.,max(pied,1e-4),1.-u.y); gl_FragColor=vec4(pow(o,vec3(2.2)),a);
}`, { t: null, c1: RVB('#0d7a5f'), c2: RVB('#0d7a5f'), ref, front: -1, voile: 1, pied: 0, teint: 0, mode }));
/** Une image simple, aux coins ronds. */
export const panneau = (l, h, rayon = .03) => plan(l, h, matiere('uniform sampler2D t;uniform float voile,rayon;uniform vec2 dim;void main(){vec2 d=abs(u-.5)*dim-dim*.5+rayon;float b=length(max(d,0.))-rayon,e=fwidth(b);vec4 c=texture2D(t,u);gl_FragColor=vec4(pow(c.rgb,vec3(2.2)),c.a*voile*(1.-smoothstep(-e,e,b)));}', { t: null, voile: 1, rayon, dim: new THREE.Vector2(l, h) }));
/** L'ombre douce d'un panneau. */
export const ombre = (l, h, force = .3) => plan(l * 1.25, h * 1.3, matiere('uniform float force;void main(){vec2 d=smoothstep(vec2(0.),vec2(.3),.5-abs(u-.5));gl_FragColor=vec4(vec3(.12,.125,.14),force*d.x*d.y);}', { force }));

const plein = new THREE.Scene(), oeil = new THREE.OrthographicCamera(-.5, .5, .5, -.5, -1, 1), feuille = plan(1, 1); feuille.frustumCulled = false; plein.add(feuille);
const passe = (m, cible) => { feuille.material = m; rendu.setRenderTarget(cible); rendu.render(plein, oeil); };
const fond = matiere('uniform vec2 centre;void main(){float d=length((u-centre)*vec2(1.25,1.));gl_FragColor=vec4(pow(mix(vec3(.985,.986,.989),vec3(.862,.867,.876),smoothstep(0.,.95,d)),vec3(2.2)),1.);}', { centre: new THREE.Vector2(.5, .42) });
const ajout = Object.assign(matiere('uniform sampler2D t;uniform float p;void main(){gl_FragColor=vec4(texture2D(t,vec2(u.x,1.-u.y)).rgb*p,1.);}', { t: prise.texture, p: 1 }), { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
const tirage = matiere(`uniform sampler2D t;uniform float n,voile;float h(vec2 p){p=fract(p*vec2(.1031,.1030)+n*.0137);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
void main(){vec3 c=pow(max(texture2D(t,vec2(u.x,1.-u.y)).rgb,0.),vec3(1./2.2));vec2 p=gl_FragCoord.xy;c*=1.-.10*pow(length((u-.5)*vec2(1.,.8))*1.45,3.);c=mix(c,vec3(.89,.893,.90),voile);c+=(h(p)+h(p+71.)-1.)*.016;gl_FragColor=vec4(c,1.);}`, { t: somme.texture, n: 0, voile: 0 });      // un grain très fin : sans lui, le gris doux fait des bandes une fois compressé

const halton = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const cam = new THREE.PerspectiveCamera(30, L / H, .02, 100);
/** poser(t) place tout et rend { pos, vise, champ, net (distance de mise au point, sinon la visée), ouvert (rayon de l'objectif), roulis, voile, centre }. N : nombre de prises. */
export function tirer(scene, poser, t, numero, N) {
  rendu.setRenderTarget(somme); rendu.setClearColor(0, 0); rendu.clear(); ajout.uniforms.p.value = 1 / N; let c;
  for (let i = 1; i <= N; i++) {
    c = poser(t + (halton(i, 5) - .5) * .5 / IPS);
    cam.fov = c.champ || 30; cam.position.set(...c.pos); cam.up.set(Math.sin(c.roulis || 0), Math.cos(c.roulis || 0), 0); cam.lookAt(...c.vise); cam.updateProjectionMatrix();
    const r = Math.sqrt(halton(i, 2)) * (c.ouvert || 0), a = halton(i, 3) * 6.2832, dx = r * Math.cos(a), dy = r * Math.sin(a), F = c.net || cam.position.distanceTo(new THREE.Vector3(...c.vise)), E = cam.projectionMatrix.elements;
    E[8] -= E[0] * dx / F + (halton(i, 7) - .5) * 2 / L; E[9] -= E[5] * dy / F + (halton(i, 11) - .5) * 2 / H; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.translateX(dx); cam.translateY(dy); cam.updateMatrixWorld();
    fond.uniforms.centre.value.set(...(c.centre || [.5, .42])); passe(fond, prise); rendu.render(scene, cam); passe(ajout, somme); if (!(i % 4)) rendu.getContext().finish();      // par petits lots : une carte modeste décroche si on lui donne tout d'un coup
  }
  tirage.uniforms.n.value = numero % 97; tirage.uniforms.voile.value = c.voile || 0; passe(tirage, null);
}
