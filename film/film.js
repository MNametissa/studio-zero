// Le film de présentation : sept plans, sans voix. Tout ce qu'on voit sort du dépôt : les vues des articles, les films portés, la pièce, les pages du site.
import { THREE, L, H, IPS, RVB, doux, piste, cv, photo, plan, panneau, ombre, matiere, texture, regler, tirer } from './moteur.js';

const M = '/boutique/media/', I = '/film/images/', n4 = i => String(i).padStart(4, '0'), n3 = i => String(i).padStart(3, '0'), mod = (a, n) => ((a % n) + n) % n;
const T = Object.fromEntries(await Promise.all(['sweat', 'baskets', 'sac'].map(async k => [k, await (await fetch(`${M}tours/${k}/tour.json`)).json()])));
const TEINTES = ['#0d7a5f', '#c48a10', '#24304f', '#a03f2a', '#a8abb0', '#77806a', '#26262a'], CUIR = ['#a8452f', '#2c3a63', '#c48a10', '#1d6b5d', '#a8abb0', '#2b2b2f'];
while (!document.querySelector('iframe').contentWindow.direct) await new Promise(r => setTimeout(r, 100));
await document.querySelector('iframe').contentWindow.direct.pretes; if (document.querySelector('iframe').contentWindow.direct.manque()) throw Error('il manque une matière');
document.querySelector('iframe').contentWindow.requestAnimationFrame = () => 0;      // la page du sol ne dessine plus que sur demande
await document.fonts.load('700 100px Titre'); await document.fonts.load('40px Texte');

/** Un article ou une personne debout au point (x, z), face à la direction cap (en tours). La caméra voit la vraie vue qui correspond à son angle. */
const debout = (k, x, z, taille, teinte, cap = 0, y = 0) => {
  const m = photo(taille * T[k].l / T[k].h, taille, T[k].clair); m.position.set(x, y + taille / 2, z); m.material.uniforms.c1.value = RVB(teinte); m.material.uniforms.c2.value = RVB(teinte); m.cap = cap;
  m.voir = async pos => { const a = Math.atan2(pos[0] - x, pos[2] - z) / 6.283185, u = mod(a - m.cap, 1), t = T[k], j = t.t ? t.t.filter(v => v <= u + .3 / t.n).length - 1 : Math.round(u * t.n); m.material.uniforms.t.value = await texture(`${M}tours/${k}/${n3(mod(j, t.n))}.webp`); };
  m.bas = (c, champ) => { const [px, py, pz, vx, vy, vz] = c, dx = vx - px, dz = vz - pz, n = Math.hypot(dx, dz), d = ((x - px) * dx + (z - pz) * dz) / n; m.position.y = taille / 2 + Math.min(y, py + d * ((vy - py) / n - Math.tan(champ / 114.6)) - .03); };      // la photo s'arrête aux cuisses : son bas reste sous le cadre
  m.tourner = pos => { m.rotation.y = Math.atan2(pos[0] - x, pos[2] - z); m.renderOrder = -Math.hypot(pos[0] - x, pos[2] - z); }; return m;
};
const scene = (...o) => { const s = new THREE.Scene(); s.add(...o); return s; }, U = m => m.material.uniforms;

// 1. La matière : au plus près du tissu, les couleurs passent comme une vague, puis on recule et on découvre la personne.
function matierePlan() {
  const h = photo(1.0125, 1.35, T.sweat.clair), o = photo(1.0125, 1.35, T.sweat.clair, 4); o.position.set(.2, -.03, -.45); o.scale.multiplyScalar(1.12); o.renderOrder = -1; U(o).voile.value = .5; U(h).pied.value = .05;
  const C = piste([[0, [.34, -.02, .50, .03, .10, 0]], [2.2, [.16, .20, .62, -.01, .17, 0]], [4.2, [-.20, .10, 1.45, .0, .11, 0]], [6, [-.12, .12, 1.85, .0, .13, 0]]]), S = [0, 1, 3, 2].map(i => RVB(TEINTES[i]));
  return { d: 5.8, s: scene(o, h), prep: async () => { U(h).t.value = await texture(`${M}tours/sweat/hd.webp`); U(o).t.value = await texture(`${M}tours/sweat/000.webp`); }, poser(t) {
    const k = Math.min(2, Math.floor(Math.max(0, t - .5) / 1.45)), f = (t - .5 - k * 1.45) / 1.3; U(h).c1.value = S[k]; U(h).c2.value = S[k + 1]; U(h).front.value = -.1 + 1.65 * doux(f, 0, 1);
    const c = C(t); return { pos: c.slice(0, 3), vise: c.slice(3), champ: 34, ouvert: .009 * (1 - doux(t, 2.2, 4.6)) + .002, roulis: .10 * (1 - doux(t, 0, 4.4)), voile: 1 - doux(t, 0, .55) }; } };
}

// 2. La méthode : la photo s'ouvre en trois couches, la caméra tourne autour, puis elles se referment sur une nouvelle couleur.
function couches() {
  const f = mode => { const m = photo(1.0125, 1.35, T.sweat.clair, mode); U(m).pied.value = .05; return m; }, tout = f(0), reste = f(1), contour = f(2), tissu = f(3); U(tout).c1.value = U(tout).c2.value = RVB(TEINTES[2]); U(tissu).c1.value = U(tissu).c2.value = RVB(TEINTES[3]); const apres = f(0); U(apres).c1.value = U(apres).c2.value = RVB(TEINTES[3]);
  const C = piste([[0, [-.12, .12, 1.85, 0, .13, 0]], [2.2, [-1.35, .30, 1.6, -.02, .22, -.02]], [4.1, [-1.5, .28, 1.5, -.02, .22, 0]], [5.8, [.1, .12, 1.8, 0, .13, 0]]]), ordre = [reste, contour, tissu];
  return { d: 5.9, s: scene(tout, apres, ...ordre), prep: async () => { const x = await texture(`${M}tours/sweat/hd.webp`); [tout, apres, ...ordre].forEach(m => { U(m).t.value = x; }); }, poser(t) {
    const e = doux(t, .35, 2) * (1 - doux(t, 3.9, 4.75)); tout.visible = e < .002 && t < 2; apres.visible = e < .002 && t > 2; ordre.forEach((m, i) => { m.visible = e >= .002; m.position.z = (i - 1) * .62 * e; m.renderOrder = i; }); U(contour).voile.value = doux(e, .02, .3); U(tissu).teint.value = t < 2 ? 1 - doux(e, 0, .5) : doux(t, 2.7, 3.6); if (t < 1.2) U(tissu).c1.value = U(tissu).c2.value = RVB(TEINTES[2]); else U(tissu).c1.value = U(tissu).c2.value = RVB(TEINTES[3]);
    const c = C(t); return { pos: c.slice(0, 3), vise: c.slice(3), champ: 34, ouvert: .012, centre: [.5 + .08 * e, .42] }; } };
}

// 3. La foule : une seule personne filmée, sept couleurs. La caméra passe au milieu, chacun montre son vrai profil, son vrai dos.
function foule() {
  const G = [[-2.1, -.35, 0, .1], [-1.15, .35, 1, -.18], [-.25, -.75, 2, .3], [.75, .1, 3, .55], [1.65, -.65, 4, .02], [2.6, .25, 5, -.3], [3.5, -.5, 6, .12]].map(([x, z, c, cap]) => { const m = debout('sweat', x, z, 1.35, TEINTES[c], cap); m.cap0 = cap; return m; });
  const C = piste([[0, [-3.0, .98, 1.55, -1.2, .86, -.2]], [2.6, [-.3, .93, 1.75, .5, .83, -.3]], [5.2, [2.2, .97, 1.95, 1.9, .84, -.3]], [7.4, [3.9, 1.0, 1.7, 2.2, .84, -.35]]]);
  const net = c => { let s = 0, p = 0; const dx = c[3] - c[0], dz = c[5] - c[2], n = Math.hypot(dx, dz); for (const m of G) { const x = m.position.x - c[0], z = m.position.z - c[2], d = (x * dx + z * dz) / n, k = (x * dz - z * dx) / n / d; if (d > .3) { const w = Math.exp(-((k / .22) ** 2)) / d ** 6 + 1e-6; s += w * d; p += w; } } return s / p; };      // la mise au point suit la personne au centre
  return { d: 7.2, s: scene(...G), prep: async t => { const p = C(t); for (const m of G) { m.cap = m.cap0 + t * .045; await m.voir(p); } }, poser(t) { const c = C(t); G.forEach(m => { m.tourner(c); m.bas(c, 36); }); return { pos: c.slice(0, 3), vise: c.slice(3), champ: 36, ouvert: .02, net: net(c) }; } };
}

// 4. Le geste : la capuche se ferme, et la couleur change avec lui.
function capuche() {
  const h = photo(.832, 1.12, .259), o = photo(.832, 1.12, .259, 4); o.position.set(-.16, -.03, -.35); o.scale.multiplyScalar(1.15); o.renderOrder = -1; U(o).voile.value = .5; const S = [3, 1, 5, 2].map(i => RVB(TEINTES[i])), C = piste([[0, [-.64, .08, 1.36, -.42, .12, 0]], [2.4, [-.42, .16, 1.22, -.34, .17, 0]], [5, [-.12, .14, 1.36, -.32, .13, 0]]]); h.scale.x *= -1; o.scale.x *= -1; o.position.x = -.02;      // le bras sort de la photo filmée : ce bord reste hors du cadre
  return { d: 4.8, s: scene(o, h), prep: async t => { U(h).t.value = U(o).t.value = await texture(`${I}capuche/${n4(Math.min(253, 6 + Math.floor(t * 24)))}.jpg`); }, poser(t) {
    const k = Math.min(2, Math.floor(Math.max(0, t) / 1.5)), f = (t - .35 - k * 1.5) / .8; U(h).c1.value = S[k]; U(h).c2.value = S[k + 1]; U(h).front.value = -.1 + 1.65 * doux(f, 0, 1); const c = C(t); return { pos: c.slice(0, 3), vise: c.slice(3), champ: 34, ouvert: .006, centre: [.5, .4] }; } };
}

// 5. Les objets : la caméra glisse au ras du sol entre les chaussures, puis s'arrête sur le sac.
function objets() {
  const B = CUIR.map((c, i) => debout('baskets', -1.6 + i * .52, i % 2 ? -.34 : .1, .62, c, .06 + i * .13)), S = [debout('sac', 1.75, -.1, .95, '#6b2430', -.04, -.06), debout('sac', 2.5, -.75, .95, '#b07a48', .1, -.06), debout('sac', 1.15, -1.0, .95, '#2a3550', -.12, -.06)], G = [...B, ...S];
  const C = piste([[0, [-2.0, .36, 1.05, -1.3, .24, -.1]], [2.4, [-.2, .30, 1.15, .1, .25, -.15]], [4.4, [1.35, .40, 1.5, 1.5, .36, -.2]], [6, [2.05, .46, 1.75, 1.8, .42, -.2]]]);
  return { d: 5.9, s: scene(...G), prep: async t => { const p = C(t); for (const m of G) { if (m.cap0 === undefined) m.cap0 = m.cap; m.cap = m.cap0 - t * .035; await m.voir(p); } }, poser(t) { const c = C(t); G.forEach(m => m.tourner(c)); return { pos: c.slice(0, 3), vise: c.slice(3), champ: 34, ouvert: .02, net: 1.15 + .6 * doux(t, 2.6, 4.6), centre: [.5, .35] }; } };
}

// 6. Le sol, en direct : les carreaux se retournent un à un sous les pas, puis on recule et la pièce devient une page parmi d'autres.
function piece() {
  const D = document.querySelector('iframe').contentWindow.direct, nom = i => D.SOLS.findIndex(s => s[0] === i), S = ['Damier', 'Bâtons rompus', 'Zellige', 'Ciment'].map(nom), cadre = document.querySelector('iframe').contentDocument.querySelector('#vue');
  const deux = [0, 1].map(() => { const c = Object.assign(document.createElement('canvas'), { width: 2560, height: 1440 }); return { c, x: c.getContext('2d'), t: regler(new THREE.CanvasTexture(c)) }; });
  // la même géométrie que direct/direct.js : un point de l'image -> un point du sol, en mètres
  const m = plan(3.2, 1.8, matiere(`uniform sampler2D ta,tb;uniform float r;uniform vec2 dim;
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
void main(){float y=max((u.y-.2222)*.5625,.02),a=.5603;vec2 s=vec2(u.x-.5,1.1055)/y*.85,w=mat2(cos(a),sin(a),-sin(a),cos(a))*s/.4,id=floor(w),l=abs(fract(w)-.5);
 vec2 c0=vec2(-.12,1.1055)/((.80-.2222)*.5625)*.85;c0=mat2(cos(a),sin(a),-sin(a),cos(a))*c0/.4; float k=clamp((r-length(id+.5-c0)-h(id)*2.4)/2.,0.,1.),q=.52*(1.-k*k),bord=max(l.x,l.y);      // l'ancien carreau se retire vers son centre, le nouveau est dessous, avec l'ombre du premier
 vec3 A=texture2D(ta,u).rgb,B=texture2D(tb,u).rgb; vec3 c=mix(A,B*(1.-.45*step(.001,k)*step(k,.999)*smoothstep(q+.16,q,bord)*smoothstep(.06,.2,length(A-B))),smoothstep(q-.01,q+.01,bord)); c=mix(mix(A,B,smoothstep(4.,16.,r)),c,smoothstep(.40,.46,u.y));      // au-dessus du sol, un simple fondu

 vec2 d=abs(u-.5)*dim-dim*.5+.05;float b=length(max(d,0.))-.05,e=fwidth(b);gl_FragColor=vec4(pow(c,vec3(2.2)),1.-smoothstep(-e,e,b));}`, { ta: deux[0].t, tb: deux[1].t, r: 0, dim: new THREE.Vector2(3.2, 1.8) }));
  const autres = [['accueil', 3.2, .42, -.35, 2.7], ['baskets', -3.2, .30, -.45, 2.7], ['liste', .25, 1.98, -.8, 2.9], ['mobile', 2.12, -1.12, .4, .74], ['sac', -2.12, -1.18, .45, .74]].map(([n, x, y, z, l]) => { const mob = l < 1, h = mob ? l * 800 / 390 : l * 9 / 16, p = panneau(l, h, mob ? .09 : .05), o = ombre(l, h, .26); p.position.set(x, y, z); o.position.set(x + .04, y - .14, z - .05); p.nom = n; o.renderOrder = z * 10 - .5; p.renderOrder = z * 10; return [p, o]; }), om = ombre(3.2, 1.8, .3); om.position.set(.04, -.16, -.06); om.renderOrder = -.5; m.renderOrder = 0;
  const C = piste([[0, [.0, 0, 1.53, 0, 0, 0]], [5.2, [.0, -.08, 1.38, 0, -.08, 0]], [7.3, [-2.4, .25, 5.6, .0, .15, 0]], [9.6, [-1.5, .35, 7.0, .05, .28, 0]]]), REL = 1.75, img = i => (i + 2) % 181;
  let vu = '';
  return { d: 9.4, s: scene(om, m, ...autres.flat()), prep: async t => {
    for (const [p] of autres) U(p).t.value = await texture(`${I}ecrans/${p.nom}.jpg`);
    const i = Math.floor(t * 24), k = Math.min(3, Math.floor(Math.max(0, t - .4) / REL)), f = await texture(`${I}piece/${n4(img(i))}.jpg`), v = Object.assign(document.createElement('canvas'), { width: f.image.width, height: f.image.height, videoWidth: f.image.width, videoHeight: f.image.height, currentTime: 1000 + i, image: img(i) }); v.getContext('2d').drawImage(f.image, 0, 0);
    for (const [j, q] of [[0, k], [1, k + 1]]) { D.etat.sol = S[q % 4]; D.image(v); deux[j].x.drawImage(cadre, 0, 0, 2560, 1440); deux[j].t.needsUpdate = true; } }, poser(t) {
    const k = Math.min(3, Math.floor(Math.max(0, t - .4) / REL)); U(m).r.value = Math.max(0, t - .4 - k * REL) * 13; const c = C(t); return { pos: c.slice(0, 3), vise: c.slice(3), champ: 58 - 24 * doux(t, 5, 7.6), ouvert: .03 * doux(t, 5.2, 7), centre: [.5, .45] }; } };
}

// 7. La fin : tous se tournent vers nous.
function fin() {
  const X = [-1.59, -1.06, -.53, 0, .53, 1.06, 1.59], G = X.map((x, i) => { const m = debout('sweat', x, i === 3 ? .12 : i % 2 ? -.35 : -.1, 1.35, TEINTES[[0, 1, 2, 3, 4, 5, 6][i]], 0); m.cap0 = [.32, -.42, .5, .5, -.5, .38, -.3][i]; return m; });
  const ecrit = (texte, police, taille, y, l) => { const c = Object.assign(document.createElement('canvas'), { width: 2400, height: 360 }), x = c.getContext('2d'); x.font = `${taille}px ${police}`; if (police === 'Titre') x.font = '700 ' + x.font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#0b0b0c'; x.fillText(texte, 1200, 180); const p = panneau(l, l * .15, 0); U(p).t.value = regler(new THREE.CanvasTexture(c)); p.position.set(0, y, -.9); p.renderOrder = -50; return p; };
  const a = ecrit('Filmé une fois. Toutes les couleurs.', 'Titre', 142, 1.86, 4.0), b = ecrit('3dstudio.byarkx.com', 'Texte', 74, 1.62, 4.0), C = piste([[0, [.9, 1.0, 3.5, .15, 1.0, 0]], [3, [.12, 1.1, 4.4, 0, 1.17, 0]], [6.5, [0, 1.1, 4.65, 0, 1.22, 0]]]);
  return { d: 6.4, s: scene(a, b, ...G), prep: async t => { const p = C(t); for (const [i, m] of G.entries()) { m.cap = m.cap0 * (1 - doux(t, .2 + Math.abs(i - 3) * .16, 2.3 + Math.abs(i - 3) * .16)); await m.voir([m.position.x + (p[0] - m.position.x) * .35, 0, p[2]]); } }, poser(t) {
    const c = C(t); G.forEach(m => { m.tourner(c); m.bas(c, 28); }); U(a).voile.value = doux(t, 2.0, 3.0); U(b).voile.value = doux(t, 2.7, 3.6); return { pos: c.slice(0, 3), vise: c.slice(3), champ: 28, ouvert: .012, net: c[2], voile: doux(t, 5.7, 6.35), centre: [.5, .4] }; } };
}

const PLANS = [matierePlan, couches, foule, capuche, objets, piece, fin].map(f => f()); let debut = 0; for (const p of PLANS) { p.a = debut; p.n = Math.round(p.d * IPS); debut += p.n; }
window.film = { total: debut, debuts: PLANS.map(p => p.a), async image(i, N) {
  const p = PLANS.findLast(p => p.a <= i), t = (i - p.a) / IPS; await p.prep(t); tirer(p.s, p.poser, t, i, N); if ([cv, document.querySelector('iframe').contentDocument.querySelector('#vue')].some(c => c.getContext('webgl2').isContextLost())) return ''; const r = await new Promise(f => cv.toBlob(f, 'image/jpeg', .96)), o = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let k = 0; k < o.length; k += 32768) s += String.fromCharCode(...o.subarray(k, k + 32768)); return btoa(s);
} };
