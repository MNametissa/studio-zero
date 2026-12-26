// <tour-couleur article="tours/sac/" couleur="#24304f" tourne><img src="sac.jpg" alt="Sac"></tour-couleur>
// Un article filmé une fois, qui tourne et change de couleur dans n'importe quelle page. article : le dossier fait par machine/studio.py.
// L'image placée dedans reste visible tant que le tour n'est pas prêt, et pour toujours si le navigateur ne peut pas l'afficher.
import { peintre, peindre, MAX, RVB } from '../boutique/src/image.js';
import { reserve } from '../boutique/src/decode.js';

const calme = matchMedia('(prefers-reduced-motion: reduce)'), mod = (a, n) => ((a % n) + n) % n, ecran = () => Math.min(devicePixelRatio, 2);
const prendre = async (u, signal, quoi) => { for (let i = 0; ; i++) try { const r = await fetch(u, { signal }); if (!r.ok) throw Error(`${r.status} ${u}`); return await r[quoi](); } catch (e) { if (i > 3 || signal.aborted) throw e; await new Promise(r => setTimeout(r, 600 * 2 ** i)); } };
const STYLE = ':host{display:block;position:relative;min-width:0;touch-action:pan-y;cursor:grab;user-select:none;-webkit-user-select:none}:host([hidden]){display:none}canvas{position:absolute;inset:0;width:100%;height:100%}::slotted(img){display:block;width:100%;height:100%;object-fit:contain}.pret slot{display:none}';
let surfaces = 0;      // un navigateur n'accepte qu'une quinzaine de surfaces graphiques : au-delà de quatre tours, les suivants s'en partagent une
let chacun = Promise.resolve();      // une vue sur quatre pour tous, puis les articles se complètent l'un après l'autre : le premier tourne bien plus tôt sur une ligne lente

customElements.define('tour-couleur', class extends HTMLElement {
  static observedAttributes = ['couleur'];
  #but; #coul; #T; #L; #moi; #cle; #a = 0; #v = 0; #z = 1; #x = 0; #y = 0; #vise = { z: 1, x: 0, y: 0 }; #tient = null; #libre = false; #vu = true; #cv; #propre;

  attributeChangedCallback(_, avant, c) { if (/^#[0-9a-f]{6}$/i.test(c)) this.#but = RVB(c); else if (c) console.warn(`tour-couleur : « ${c} » n'est pas une couleur du type #24304f`); else this.#but = this.#T?.natif; }

  async connectedCallback() {
    const { signal } = this.#moi = new AbortController(), S = this.shadowRoot || this.attachShadow({ mode: 'open' }), base = new URL((this.getAttribute('article') || '').replace(/\/?$/, '/'), document.baseURI);
    S.innerHTML = `<style>${STYLE}</style><div><canvas></canvas><slot></slot></div>`; this.#cv = S.querySelector('canvas');
    try {
      const T = this.#T = await prendre(new URL('tour.json', base), signal, 'json'), nom = i => String(i).padStart(3, '0') + '.webp', L = this.#L = Array(T.n).fill(null); S.querySelector('style').append(`:host{aspect-ratio:${T.l}/${T.h}}`);
      const petite = async i => { L[i] = await prendre(new URL('p' + nom(i), base), signal, 'blob'); };
      await new Promise(r => { const oeil = new IntersectionObserver(E => { this.#vu = E.at(-1).isIntersecting; if (this.#vu) r(); }, { rootMargin: '400px' }); oeil.observe(this); signal.addEventListener('abort', () => { oeil.disconnect(); r(); }); });      // rien n'est chargé loin de l'écran
      if (signal.aborted) return; await petite(0);
      this.#but ??= T.natif; this.#coul = [...this.#but]; this.legeres = reserve(L, 16); this.nettes = reserve([...L.keys()].map(i => new URL(nom(i), base).href).concat(new URL('hd.webp', base).href), 3);
      this.#surface(); this.#gestes(signal);
      let avant = performance.now(); const boucle = t => { if (signal.aborted) return; requestAnimationFrame(boucle); const dt = Math.min(.05, Math.max(0, t - avant) / 1000); avant = t; if (this.#vu) this.#avancer(dt); }; requestAnimationFrame(boucle);
      // une vue sur seize, puis sur huit… : l'article se tourne dès les premières secondes, et devient fluide ensuite
      const file = new Set(); for (let p = 16; p >= 1; p /= 2) for (let i = p; i < T.n; i += p) file.add(i);
      const F = [...file], charger = async (L, n) => { const suite = async () => { while (L.length) await petite(L.shift()); }; await Promise.all(Array.from({ length: n }, suite)); };
      await charger(F.splice(0, Math.ceil(T.n / 4)), 4); const mien = chacun.then(() => signal.aborted || charger(F, 12)); chacun = mien.catch(() => {}); await mien; if (signal.aborted) return; this.#libre ||= this.hasAttribute('tourne') && !calme.matches && !this.touche; this.complet = true; this.dispatchEvent(new Event('complet'));
    } catch (e) { if (!signal.aborted) { console.error('tour-couleur :', e); this.dispatchEvent(new Event('error')); } }
  }
  disconnectedCallback() { this.#moi.abort(); if (this.#propre) { const p = this.#propre; this.#propre = null; surfaces--; p.rendre(); } this.#cle = null; this.complet = false; }

  #surface() {
    const p = surfaces < 4 && peintre(this.#cv); if (!p) return; surfaces++; this.#propre = p;
    this.#cv.addEventListener('webglcontextlost', () => { if (this.#propre !== p) return; surfaces--; this.#propre = this.#cle = null; const c = document.createElement('canvas'); this.#cv.replaceWith(c); this.#cv = c; });      // la carte graphique a décroché : on passe par la surface commune
  }

  #gestes(signal) {
    if (!this.hasAttribute('tabindex')) this.tabIndex = 0; if (!this.hasAttribute('role')) this.setAttribute('role', 'img');
    if (!this.hasAttribute('aria-label')) this.setAttribute('aria-label', (this.querySelector('img')?.alt || 'Article') + ', tour complet. Flèches gauche et droite pour tourner, Entrée pour agrandir.');
    const sur = (q, f) => this.addEventListener(q, f, { signal }), V = this.#vise;
    const viser = e => { const r = this.getBoundingClientRect(), f = r.width / r.height / (this.#T.l / this.#T.h), m = 1 - 1 / V.z; V.x = ((e.clientX - r.left) / r.width - .5) * m * Math.max(1, f); V.y = ((e.clientY - r.top) / r.height - .5) * m * Math.max(1, 1 / f); };
    const agrandir = e => { V.z = V.z > 1 ? 1 : 2.6; V.x = V.y = 0; if (e && V.z > 1) viser(e); this.style.touchAction = V.z > 1 ? 'none' : ''; this.style.cursor = V.z > 1 ? 'zoom-out' : ''; };
    const main = () => { this.touche = true; this.#libre = false; this.#v = 0; };
    sur('dragstart', e => e.preventDefault());
    sur('pointerdown', e => { if (e.button) return; main(); this.#tient = { x: e.clientX, d: 0 }; this.setPointerCapture(e.pointerId); });
    sur('pointermove', e => { const t = this.#tient; if (t) t.d += Math.abs(e.clientX - t.x) + Math.abs(e.movementY || 0); if (V.z > 1) { if (t) t.x = e.clientX; return viser(e); } if (!t) return; this.#v = -(e.clientX - t.x) / this.clientWidth * this.#T.n; t.x = e.clientX; this.#a += this.#v; });
    sur('pointerup', e => { if (this.#tient && this.#tient.d < 6) agrandir(e); this.#tient = null; }); sur('pointercancel', () => { this.#tient = null; });
    sur('keydown', e => { const s = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (s) { main(); this.#a = Math.round(this.#a) + s; e.preventDefault(); } else if (e.key === 'Enter' || (e.key === 'Escape' && V.z > 1)) { main(); agrandir(); } });
  }

  #avancer(dt) {
    const T = this.#T, V = this.#vise, q = 1 - Math.exp(-dt * 11), l = 1 - Math.exp(-dt * 9);
    if (this.#libre) this.#a += dt * (T.t ? T.n / 7 : T.ips); else if (!this.#tient) { this.#a += this.#v; this.#v *= Math.exp(-dt * 4); if (Math.abs(this.#v) < .02) this.#v = 0; }
    this.#z += (V.z - this.#z) * q; this.#x += (V.x - this.#x) * q; this.#y += (V.y - this.#y) * q; for (let i = 0; i < 3; i++) this.#coul[i] += (this.#but[i] - this.#coul[i]) * l;
    const tour = 2 * T.n - 2, i = T.retour ? T.n - 1 - Math.abs(T.n - 1 - mod(this.#a, tour)) : this.#a, u = mod(i / T.n, 1), j = T.t ? Math.max(0, T.t.filter(x => x <= u + .3 / T.n).length - 1) : Math.round(u * T.n) % T.n;      // une personne tourne dans un sens, puis dans l'autre ; T.t : l'angle vrai de chaque vue
    const w = this.clientWidth, h = this.clientHeight; if (!w || !h) return;
    let b, net = false; if (!this.#libre && Math.abs(this.#v) < .1) { if (this.#z > 1.15 && !j && MAX >= T.h * 6) b = this.nettes.prends(T.n); if (!b && (this.#z > 1.02 || w * ecran() > 832)) b = this.nettes.prends(j); net = !!b; }
    if (!b) { const sens = Math.sign(this.#v) || 1; let k = j; for (let d = 1; !this.#L[k] && d < T.n; d++) k = [j - d, j + d].map(x => mod(x, T.n)).find(x => this.#L[x]) ?? j; b = this.legeres.prends(k); for (let d = 1; d < 6; d++) { const s = mod(j + d * sens, T.n); if (this.#L[s]) this.legeres.demande(s); } b ||= this.legeres.proche(j, T.n); }
    if (!b) return; const cle = [j, net, b.width, w, h, ecran(), ...[...this.#coul, this.#z, this.#x, this.#y].map(x => x.toFixed(3)), this.legeres.prends(j) ? 1 : 0].join(); if (cle === this.#cle) return; this.#cle = cle;      // rien n'a changé : on ne redessine pas
    (this.#propre || peindre)(this.#cv, b, { coul: this.#coul, ref: T.clair, zoom: this.#z, x: this.#x, y: this.#y }); this.shadowRoot.querySelector('div').className = 'pret'; this.vue = j;
  }
});
