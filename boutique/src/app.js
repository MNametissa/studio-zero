// Boutique En Route : aucune 3D. Chaque article a son tour complet en images, chaque film porté change de couleur, le panier reste sur l'appareil.
import TOURS from 'tours';
import { peindre, peintre, RVB, MAX } from './image.js';
import { decoder, reserve } from './decode.js';
import ombre from '../media/ombre.png';
import vCapuche from '../media/capuche.mp4'; import vPas from '../media/pas.mp4'; import vEpaule from '../media/epaule.mp4';
import aCapuche from '../media/capuche.av1.mp4'; import aPas from '../media/pas.av1.mp4'; import aEpaule from '../media/epaule.av1.mp4';      // les mêmes films, trois fois plus légers, pour les navigateurs qui lisent l'AV1
import iCapuche from '../media/capuche.webp'; import iPas from '../media/pas.webp'; import iEpaule from '../media/epaule.webp';      // première image de chaque film, montrée en attendant
import fCapuche from '../media/capuche.json'; import fPas from '../media/pas.json'; import fEpaule from '../media/epaule.json';

const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)], calme = matchMedia('(prefers-reduced-motion:reduce)').matches;
// un média est une adresse (version en ligne) ou des octets (version en un seul fichier)
const source = (b, type) => typeof b === 'string' ? new URL(b, document.baseURI).href : new Blob([b], { type }), lien = (b, type) => { const s = source(b, type); return s instanceof Blob ? URL.createObjectURL(s) : s; };
// prix : provisoires, à remplacer par les vrais. Prairie est la couleur filmée. taille, haut, bas : cadrage de l'article dans sa scène.
const P = {
  sweat: { nom: 'Sweat', cat: 'Sweats', ligne: 'Molleton épais, capuche à cordons, poche kangourou.', prix: 25000, tailles: ['S', 'M', 'L', 'XL'], t: 1, c: 1, bas: 1, films: ['capuche'],
    couleurs: [['Prairie', '#0d7a5f'], ['Moutarde', '#c48a10'], ['Nuit', '#24304f'], ['Sauge', '#77806a'], ['Brique', '#a03f2a'], ['Gris', '#a8abb0'], ['Noir', '#26262a']], mesure: () => '' },
  baskets: { nom: 'Baskets', cat: 'Chaussures', ligne: 'Montantes, lacets blancs, grosse semelle blanche.', prix: 45000, tailles: ['39', '40', '41', '42', '43', '44'], t: 3, c: 0, taille: 1.3, films: ['pas'],
    couleurs: [['Prairie', '#1d6b5d'], ['Nuit', '#2c3a63'], ['Brique', '#a8452f'], ['Moutarde', '#c48a10'], ['Gris', '#a8abb0'], ['Noir', '#2b2b2f']], mesure: t => `Pour un pied de ${(+t / 1.5 - 1.5).toFixed(1).replace('.', ',')} cm environ` },
  sac: { nom: 'Sac', cat: 'Sacs', ligne: 'Cuir grainé, poche zippée, anneaux argentés.', prix: 90000, tailles: ['Unique'], t: 0, c: 1, taille: 1.12, films: ['epaule'],
    couleurs: [['Prairie', '#0f6a48'], ['Camel', '#b07a48'], ['Bordeaux', '#6b2430'], ['Nuit', '#2a3550'], ['Gris', '#a8abb0'], ['Noir', '#2a2727']], mesure: () => '' },
};
const IDS = Object.keys(P), teinteDe = (k, i) => i ? RVB(P[k].couleurs[i][1]) : [...TOURS[k].natif], etat = Object.fromEntries(IDS.map(k => [k, { c: P[k].c, t: P[k].t, coul: teinteDe(k, P[k].c) }])), argent = n => n.toLocaleString('fr-FR') + ' F';
let panier = []; try { panier = JSON.parse(localStorage.enroute || '[]').filter(a => P[a.p]?.couleurs[a.c] && P[a.p].tailles[a.t] && a.n > 0); } catch { /* stockage refusé : panier vide */ }

// ---------- images réelles ----------
for (const T of Object.values(TOURS)) { const B = b => source(b, 'image/webp'); T.grandes = reserve(T.vues.map(B), 4); T.src = T.petites.map(B); T.legeres = reserve(T.src, 16); T.grand = B(T.grand); if (T.t) T.ips = T.n / 7;
  decoder(B(T.mini)).then(async b => { const l = b.width / 36; T.minis = await Promise.all(Array.from({ length: 36 }, (_, i) => createImageBitmap(b, i * l, 0, l, b.height))); }); }
/** Prend d'avance tout le tour, à partir de la vue j. L'article ne tourne seul que si la suite arrivera à temps : il ne saccade jamais, même sur une ligne lente. */
const provision = (T, j) => {
  if (T.debut) return; T.debut = performance.now(); T.la = T.src.filter(b => b instanceof Blob).length; const file = T.src.map((_, d) => (j + d) % T.n).filter(i => !(T.src[i] instanceof Blob));
  const suivante = async () => { const i = file.shift(); if (i === undefined) return; try { const r = await fetch(T.src[i]); if (!r.ok) throw 0; T.src[i] = await r.blob(); T.la++; } catch { file.push(i); await new Promise(r => setTimeout(r, 1500)); } return suivante(); }; for (let k = 0; k < 4; k++) suivante();
}, fluide = T => T.la === T.n || T.la > 14 && (T.n - T.la) * (performance.now() - T.debut) / T.la < 850 * T.n / T.ips;
const av1 = document.createElement('video').canPlayType('video/mp4; codecs="av01.0.12M.10"') === 'probably';
const FILMS = Object.fromEntries(Object.entries({ capuche: [av1 ? aCapuche : vCapuche, fCapuche, iCapuche], pas: [av1 ? aPas : vPas, fPas, iPas], epaule: [av1 ? aEpaule : vEpaule, fEpaule, iEpaule] }).map(([k, [b, J, i]]) => [k, { J, i, q: IDS.find(p => P[p].films.includes(k)), v: Object.assign(document.createElement('video'), { src: lien(b, 'video/mp4'), muted: true, loop: true, playsInline: true, preload: 'none' }) }]));      // chargé dès qu'il est à l'écran
const tour = (k, cv, i, o = {}) => {     // i avance à vitesse constante ; T.t dit quelle vue correspond à quel angle ; o.net : à l'arrêt ou de près, pleine définition
  const T = TOURS[k], A = 2 * T.n - 2; let sens = o.sens || 1; if (T.retour) { i = (i % A + A) % A; if (i > A - i) { i = A - i; sens = -sens; } }      // une personne tourne dans un sens, puis dans l'autre
  const u = ((i / T.n) % 1 + 1) % 1, z = o.zoom || 1, j = (T.t ? T.t.filter(x => x <= u + 0.3 / T.n).length - 1 : Math.round(u * T.n)) % T.n, voisine = d => (j + d + 2 * T.n) % T.n, w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  const cadre = w / h / (T.l / T.h), taille = Math.max(1, Math.min(P[k].taille || 1, 1.1 * cadre));      // grossi autant que le cadre le permet, sans rien couper
  const mini = o.mini || w <= 120; if (!mini) provision(T, j);
  let b, exacte = true; if (o.net) {
    const px = z > 1.02 ? T.h : Math.min(T.h, Math.ceil(h * Math.min(devicePixelRatio, 2) * taille * Math.min(1, cadre) / 32) * 32); T.grandes.taille(Math.round(T.l * px / T.h), px * 3); b = T.grandes.prends(j);
    if (z > 1.15 && !j) { if (!T.hd) { T.hd = decoder(T.grand); T.hd.then(m => { T.hd = m && m.height <= MAX ? m : { non: 1 }; }); } if (T.hd.width) b = T.hd; }      // de face et de près : l'image haute définition
  }
  const net = !!b; if (mini) b = T.minis?.[Math.round(u * 36) % 36]; else if (!b) { b = T.legeres.prends(j); for (let d = 1; d < 6; d++) T.legeres.demande(voisine(d * sens)); if (!b) { b = T.legeres.proche(j, T.n); exacte = false; } } if (!b) return;      // vue pas encore arrivée : la plus proche, pour que la couleur suive tout de suite
  const cle = [j, net, exacte, b.width, w, h, ...(o.coul || etat[k].coul).map(v => v.toFixed(2)), ...['zoom', 'x', 'y'].map(q => (o[q] || 0).toFixed(3))].join(); if (cv.cle === cle) return exacte; cv.cle = cle;      // rien n'a changé : on ne redessine pas
  (cv.peintre || peindre)(cv, b, { coul: etat[k].coul, ref: T.clair, bas: P[k].bas, ...o, zoom: z * taille, y: (o.y || 0) + (P[k].haut || 0) }); return exacte; };

// ---------- pages ----------
let vues = [], main = null;
const vignette = k => `<canvas data-v="${k}" aria-hidden="true"></canvas>`, film = (f, t) => `<canvas data-f="${f}" role="img" aria-label="${t}"></canvas>`;
const nuancier = k => P[k].couleurs.map(([n, h], i) => `<button class="teinte" style="--c:${h}" data-q="${k}" data-c="${i}" aria-pressed="${etat[k].c === i}" aria-label="${n}" title="${n}"></button>`).join('');
function choisir(k, i) { etat[k].c = i; $$(`.teinte[data-q=${k}]`).forEach(b => b.setAttribute('aria-pressed', +b.dataset.c === i)); const n = $('#nomc'); if (n) n.textContent = P[k].couleurs[i][0]; $('#dit').textContent = P[k].couleurs[i][0]; }
addEventListener('click', e => { const b = e.target.closest?.('.teinte'); if (b) choisir(b.dataset.q, +b.dataset.c); });
const PAGES = {
  accueil() {
    $('#page').innerHTML = `<section class="accueil"><canvas class="film" data-f="capuche" data-bas="1" role="img" aria-label="Un homme en sweat remet sa capuche"></canvas><div class="mots"><h1>Ferme ta capuche et pars.</h1><p>Change la couleur : c’est lui qui la porte.</p><div class="teintes">${nuancier('sweat')}</div></div>
      <div class="rail">${IDS.map(k => `<a class="carte" href="#/p/${k}">${vignette(k)}<span><b>${P[k].nom}</b>${argent(P[k].prix)}</span></a>`).join('')}</div></section>`;
  },
  boutique() {
    let cat = 'Tout', mot = '';
    const gens = [['capuche', 'Sweat', 'sweat'], ['pas', 'Baskets', 'baskets'], ['epaule', 'Sac', 'sac']];
    $('#page').innerHTML = `<section class="boutique"><div class="outils"><div class="cats">${['Tout', ...IDS.map(k => P[k].cat)].map((c, i) => `<button class="cat" data-cat="${c}" aria-pressed="${!i}"><span>${vignette(i ? IDS[i - 1] : 'sac')}</span>${c}</button>`).join('')}</div><input class="cherche" type="search" placeholder="Que cherches-tu ?" aria-label="Rechercher"></div><div class="titre"><h1></h1><p></p></div><div class="grille"></div></section>`;
    const poser = () => {
      const ok = (c, ...t) => (cat === 'Tout' || c === cat) && t.join(' ').toLowerCase().includes(mot), l = [], trouve = IDS.filter(k => ok(P[k].cat, P[k].nom, P[k].ligne, ...P[k].couleurs.map(c => c[0])));
      const bas = (k, n, d, prix) => `<div class="bas"><a href="#/p/${k}"><b>${n}</b><small>${d}</small></a>${prix ? `<span>${argent(P[k].prix)}</span>` : ''}</div><div class="teintes petites">${nuancier(k)}</div>`;
      gens.forEach(([f, n, q], i) => {
        const k = IDS[i]; if (k && trouve.includes(k)) l.push(`<article class="case"><a class="vue" href="#/p/${k}" tabindex="-1">${vignette(k)}</a>${bas(k, P[k].nom, P[k].couleurs.length + ' couleurs', 1)}</article>`);
        if (trouve.includes(q)) l.push(`<article class="case"><a class="vue" href="#/p/${q}" tabindex="-1">${film(f, n + ' porté')}</a>${bas(q, n, 'Porté')}</article>`);
      });
      $('.titre h1').textContent = cat; $('.titre p').textContent = `${trouve.length} article${trouve.length > 1 ? 's' : ''}`; $('.grille').innerHTML = l.join('') || '<p class="vide">Rien à ce nom. Essaie « sweat » ou « sac ».</p>'; relever();
    };
    $$('.cat').forEach(b => { b.onclick = () => { cat = b.dataset.cat; $$('.cat').forEach(x => x.setAttribute('aria-pressed', x === b)); poser(); }; }); $('.cherche').oninput = e => { mot = e.target.value.trim().toLowerCase(); poser(); }; poser();
  },
  produit(k) {
    const p = P[k], i = IDS.indexOf(k), av = IDS[(i + 2) % 3], ap = IDS[(i + 1) % 3];
    $('#page').innerHTML = `<section class="produit"><div class="infos"><div class="tete"><h1>${p.nom}</h1><p class="ligne">${p.ligne}</p></div><div class="choix"><p>Couleur : <b id="nomc">${p.couleurs[etat[k].c][0]}</b></p><div class="teintes">${nuancier(k)}</div></div><div class="choix"><p>Taille</p><div class="tailles">${p.tailles.map((t, j) => `<button class="taille" data-t="${j}" aria-pressed="${etat[k].t === j}">${t}</button>`).join('')}</div><p class="mesure"></p></div></div>
      <div class="scene"><canvas id="vue" class="${k}" tabindex="0" role="img" aria-label="${p.nom}, tour complet. Flèches gauche et droite pour tourner, Entrée pour agrandir."></canvas><div class="porte"></div><p class="aide">Glisse pour tourner, touche pour agrandir</p>
        <div class="medias"><button data-m="" aria-pressed="true">360°</button><button data-m="hd" aria-pressed="false">Détail</button>${p.films.map(f => `<button data-m="${f}" aria-pressed="false" aria-label="Voir porté">${film(f, 'Porté')}</button>`).join('')}</div></div>
      <div class="achat"><p class="prix">${argent(p.prix)}</p><button class="plus">Ajouter au panier</button></div><div class="pas"><a href="#/p/${av}">← ${P[av].nom}</a><a href="#/p/${ap}">${P[ap].nom} →</a></div></section>`;
    main = { k, a: 0, v: 0, libre: !calme, tient: null, z: 1, vz: 1, x: 0, y: 0, vx: 0, vy: 0 }; const c = $('#vue'); c.peintre = peintre(c); const mes = () => { $('.mesure').textContent = p.mesure(p.tailles[etat[k].t]); }; mes();
    $$('.taille').forEach(b => { b.onclick = () => { etat[k].t = +b.dataset.t; $$('.taille').forEach(x => x.setAttribute('aria-pressed', x === b)); mes(); }; });
    const n = TOURS[k].n, viser = e => { const r = c.getBoundingClientRect(); main.vx = ((e.clientX - r.left) / r.width - 0.5) * (1 - 1 / main.vz); main.vy = ((e.clientY - r.top) / r.height - 0.5) * (1 - 1 / main.vz); };
    const agrandir = e => { if (main.vz === 1) $('.aide').classList.add('vu'); main.vz = main.vz > 1 ? 1 : 2.2; main.libre = false; if (main.vz > 1 && e) viser(e); else main.vx = main.vy = 0; c.classList.toggle('pres', main.vz > 1); };
    c.onpointerdown = e => { $('.aide').classList.add('vu'); main.tient = { x: e.clientX, d: 0 }; main.libre = false; main.v = 0; c.setPointerCapture(e.pointerId); };
    c.onpointermove = e => { if (main.vz > 1) return viser(e); if (!main.tient) return; const d = e.clientX - main.tient.x; main.tient.x = e.clientX; main.tient.d += Math.abs(d); main.v = -d / c.clientWidth * n; main.a += main.v; };
    c.onpointerup = e => { if (main.tient && main.tient.d < 5) agrandir(e); main.tient = null; }; c.onpointercancel = () => { main.tient = null; };
    c.onkeydown = e => { const s = { ArrowLeft: 1, ArrowRight: -1 }[e.key]; if (s) { main.libre = false; main.a = Math.round(main.a) + s; e.preventDefault(); } else if (e.key === 'Enter') agrandir(); };
    $$('[data-m]').forEach(b => { b.onclick = () => { const pres = b.dataset.m === 'hd', f = pres ? '' : b.dataset.m; main.vz = pres ? 1 : 2; agrandir(); if (pres) main.a = main.v = 0; else main.libre = !calme; $('.scene').classList.toggle('sur', !!f); $('.porte').innerHTML = f ? film(f, p.nom + ' porté') : ''; $$('[data-m]').forEach(x => x.setAttribute('aria-pressed', x === b)); relever(); }; }); $('.plus').onclick = () => ajouter(k);
  },
};
function relever() { vues = $$('canvas[data-v],canvas[data-f]').map((c, i) => ({ c, k: c.dataset.v, f: c.dataset.f, i })); }
function aller() {
  $('#vue')?.peintre?.rendre(); const [, r, k] = location.hash.split('/'); main = null;      // un navigateur limite le nombre de surfaces ouvertes $('#volet').hidden = true; $('#menu').setAttribute('aria-expanded', false);
  if (r === 'p' && P[k]) PAGES.produit(k); else if (r === 'boutique') PAGES.boutique(); else PAGES.accueil(); relever(); scrollTo(0, 0); $('#ombre').style.opacity = r ? '' : 0.05; document.title = (r === 'p' && P[k] ? P[k].nom + ', ' : '') + 'En Route';
}

// ---------- panier ----------
const cliche = (k, c) => { const x = document.createElement('canvas'); Object.assign(x.style, { position: 'fixed', left: '-999px', width: '220px', height: '220px' }); document.body.append(x); tour(k, x, 0, { coul: teinteDe(k, c), mini: 1 }); const u = x.toDataURL(); x.remove(); return u; };
function garder() { try { localStorage.enroute = JSON.stringify(panier); } catch { /* le panier reste en mémoire */ } const n = panier.reduce((s, a) => s + a.n, 0), t = panier.reduce((s, a) => s + a.n * P[a.p].prix, 0); $('#total').textContent = argent(t); $('#compte').textContent = n; $('#compte').hidden = !n; return t; }
function ajouter(k) {
  const { c, t } = etat[k], a = panier.find(x => x.p === k && x.c === c && x.t === t); if (a) a.n++; else panier.push({ p: k, c, t, n: 1 });
  $('#dit').textContent = `${P[k].nom} ajouté au panier`; const im = new Image(); im.src = $('#vue').toDataURL(); im.className = 'vole'; const r = $('#vue').getBoundingClientRect(), s = $('#sac svg').getBoundingClientRect(); Object.assign(im.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); document.body.append(im);
  const dx = s.left + 12 - r.left - r.width / 2, dy = s.top + 12 - r.top - r.height / 2;      // l'objet saute dans le sac
  im.animate([{ transform: 'none' }, { transform: `translate(${dx * 0.45}px,${dy * 0.3 - 90}px) scale(.5) rotate(8deg)`, offset: 0.5 }, { transform: `translate(${dx}px,${dy}px) scale(.03) rotate(24deg)` }], { duration: calme ? 1 : 850, easing: 'cubic-bezier(.4,0,.5,1)' }).onfinish = () => { im.remove(); garder(); $('#sac svg').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: calme ? 1 : 380 }); };
}
function montrer() {
  const t = garder(); $('#panier').innerHTML = `<header><h2>Ton sac</h2><button class="lien" data-ferme>Fermer</button></header>${panier.map((a, i) => `<div class="article"><img src="${cliche(a.p, a.c)}" alt=""><div><b>${P[a.p].nom}</b><small>${P[a.p].couleurs[a.c][0]}, ${P[a.p].tailles[a.t]}</small>${argent(P[a.p].prix * a.n)}</div><div class="nb"><button data-m="${i}" aria-label="Un de moins">−</button>${a.n}<button data-p="${i}" aria-label="Un de plus">+</button></div></div>`).join('') || '<p>Il est vide pour l’instant.</p>'}${panier.length ? `<div class="somme"><span>Total</span><span>${argent(t)}</span></div><button class="plus" data-paye>Commander</button>` : ''}`;
  $('[data-ferme]').onclick = () => $('#panier').close(); $$('[data-m],[data-p]').forEach(b => { b.onclick = () => { const i = +(b.dataset.m ?? b.dataset.p); panier[i].n += b.dataset.m ? -1 : 1; if (!panier[i].n) panier.splice(i, 1); montrer(); }; });
  if ($('[data-paye]')) $('[data-paye]').onclick = e => { e.target.textContent = 'Le paiement n’est pas encore branché'; }; if (!$('#panier').open) $('#panier').showModal();
}
$('#sac').onclick = montrer; $('#panier').onclick = e => { if (e.target.id === 'panier') e.target.close(); };
$('#volet').innerHTML = `<a href="#/">Accueil</a><a href="#/boutique">Boutique</a>${IDS.map(k => `<a href="#/p/${k}">${P[k].nom}</a>`).join('')}<p class="credits">Images et films générés par IA : cette personne n’existe pas, ces articles sont des modèles de démonstration.</p>`; $('#menu').onclick = () => { const o = $('#volet').hidden; $('#volet').hidden = !o; $('#menu').setAttribute('aria-expanded', o); }; addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#volet').hidden) $('#menu').click(); });
$('#ombre').src = ombre;
for (const e of ['touchend', 'click']) addEventListener(e, () => { for (const { v } of Object.values(FILMS)) if (v.preload === 'auto' && v.paused) v.play().catch(() => {}); });      // un téléphone en économie d'énergie attend un toucher ; la boucle remet en pause ce qui n'est pas à l'écran

// ---------- boucle ----------
let avant = performance.now(), n = 0, temps = 0;
function boucle(t) {
  const dt = Math.min(0.05, (t - avant) / 1000), l = 1 - Math.exp(-dt * 7); avant = t; n++; if (!calme) { temps += dt; for (const T of Object.values(TOURS)) if (T.debut && fluide(T)) T.temps = (T.temps || 0) + dt; }
  for (const k of IDS) { const e = etat[k], c = teinteDe(k, e.c); for (let i = 0; i < 3; i++) e.coul[i] += (c[i] - e.coul[i]) * l; }
  if (main && !$('.scene').classList.contains('sur')) {
    const m = main; if (m.libre) m.a += m.pret && fluide(TOURS[m.k]) ? dt * TOURS[m.k].ips : 0; else if (!m.tient) { m.a += m.v; m.v *= Math.exp(-dt * 4); if (Math.abs(m.v) < 0.02) m.v = 0; }
    const q = 1 - Math.exp(-dt * 11); m.z += (m.vz - m.z) * q; m.x += (m.vx - m.x) * q; m.y += (m.vy - m.y) * q; m.pret = tour(m.k, $('#vue'), m.a, { zoom: m.z, x: m.x, y: m.y, net: !m.libre && Math.abs(m.v) < 0.1, sens: m.libre ? 1 : Math.sign(m.v) || 1 });
  }
  const vis = vues.filter(v => { const r = v.c.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; }), utiles = new Set(vis.filter(v => v.c.clientWidth > 80).map(v => v.f));      // une vignette ne fait pas tourner son film
  for (const [f, { v, t0 }] of Object.entries(FILMS)) if (utiles.has(f)) { if (v.paused && (v.readyState > 3 || t - t0 > (v.networkState === 1 ? 1200 : 9000))) v.play().catch(() => {}); } else if (!v.paused) v.pause();
  vis.filter(v => v.f).forEach((v, i) => { const F = FILMS[v.f]; if (F.v.preload !== 'auto') { F.v.preload = 'auto'; decoder(source(F.i, 'image/webp')).then(b => { F.fixe = b; F.v.load(); F.t0 = performance.now(); }); }      // un téléphone peut refuser de précharger (networkState 1) : on lance alors la lecture sans attendre
 const im = F.v.readyState < 2 ? F.fixe : F.v, petit = v.c.clientWidth <= 80, cle = [im === F.v, petit || F.v.currentTime, ...etat[F.q].coul.map(x => x.toFixed(2))].join(); if (!im || v.t === cle || petit && (n + i * 3) % 12) return; v.t = cle; peindre(v.c, im, { coul: etat[F.q].coul, ref: F.J.clair, ...(v.c.dataset.bas ? { bas: 1, miroir: 1 } : v.f === 'pas' ? { plein: 1 } : { bas: 1 }) }); });      // une personne est toujours entière : ni tête ni coude coupé
  const ob = vis.filter(v => v.k); for (const v of ob) tour(v.k, v.c, v.c.clientWidth < 80 ? 0 : (v.c.clientWidth <= 120 ? temps : TOURS[v.k].temps || 0) * TOURS[v.k].ips * 0.8);
  requestAnimationFrame(boucle);
}
garder(); aller(); addEventListener('hashchange', aller); requestAnimationFrame(boucle); $('#attente').className = 'fini'; window.pret = true;
