// node module/essai.mjs [--firefox] [--images=dossier] : le module dans une page ordinaire, et échoue si quelque chose casse.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { servir } from '../serveur.mjs';
import { ouvrir } from '../navigateur.mjs';

const dossier = process.argv.find(a => a.startsWith('--images='))?.split('=')[1], w = ms => new Promise(r => setTimeout(r, ms)), T = 'tour-couleur'; if (dossier) mkdirSync(dossier, { recursive: true });
const s = await servir('public'), b = await ouvrir(process.argv.includes('--firefox') && 'firefox'), p = await b.newPage(), erreurs = [], charges = [];
p.on('pageerror', e => erreurs.push(String(e))); p.on('console', m => m.type() === 'error' && erreurs.push(m.text())); p.on('request', q => charges.push(q.url()));
const vue = x => dossier && p.screenshot({ path: `${dossier}/${x}.png` }), lire = f => p.$eval(T, f);
// couleur moyenne au milieu de l'article
const teinte = () => lire(t => { const c = t.shadowRoot.querySelector('canvas'), k = document.createElement('canvas'), d = k.getContext('2d'); k.width = k.height = 1; d.drawImage(c, c.width * .45, c.height * .6, c.width * .1, c.height * .1, 0, 0, 1, 1); return [...d.getImageData(0, 0, 1, 1).data]; });

await p.setViewport({ width: 1440, height: 900 }); const t0 = Date.now(); await p.goto(s.url + 'module/');
await p.waitForFunction(() => [...document.querySelectorAll('tour-couleur')].every(t => t.vue >= 0), { timeout: 30000 }); console.log('articles visibles en', Date.now() - t0, 'ms');
await p.waitForFunction(() => [...document.querySelectorAll('tour-couleur')].every(t => t.complet), { timeout: 60000 }); console.log('tours complets en', Date.now() - t0, 'ms'); await vue('page');
const n = await lire(t => new Promise(r => { const S = new Set(), d = performance.now(); (function g() { S.add(t.vue); performance.now() - d < 3000 ? requestAnimationFrame(g) : r(S.size); })(); })); console.log('vues en 3 s', n); assert(n > 20, 'le tour ne tourne pas bien');

const q = await (await p.$(T)).boundingBox(), x = q.x + q.width / 2, y = q.y + q.height * .6; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x - 100, y, { steps: 10 }); await p.mouse.up(); await w(1500);
const arret = await lire(t => t.vue); await w(700); assert.equal(await lire(t => t.vue), arret, 'l’article ne s’arrête pas après le geste');
await p.focus(T); await p.keyboard.press('ArrowLeft'); await w(400); assert.notEqual(await lire(t => t.vue), arret, 'les flèches ne tournent pas l’article');

const couleurs = {}; for (const c of ['#c01818', '#1830c0', '#2a2727']) { await p.$eval(T, (t, c) => t.setAttribute('couleur', c), c); await w(1200); couleurs[c] = await teinte(); await vue('sac-' + c.slice(1)); } console.log(couleurs);
const [r, u, k] = Object.values(couleurs); assert(r[3] > 250 && r[0] > r[1] * 2 && r[0] > r[2] * 2, 'pas rouge'); assert(u[2] > u[0] * 2, 'pas bleu'); assert(Math.max(...k.slice(0, 3)) - Math.min(...k.slice(0, 3)) < 14, 'reste de couleur sur le noir');
await p.$eval(T, t => t.setAttribute('couleur', 'n’importe quoi')); await w(300); assert.deepEqual(await teinte(), k, 'une couleur invalide change l’article');
await p.mouse.click(x, y); await w(2500); await vue('sac-zoom'); await p.mouse.click(x, y); await w(900);

// retiré puis remis, comme le font les outils de page ; dix d'un coup ; dossier absent : l'image de secours reste
await p.$eval(T, t => { const o = t.parentNode, s = t.nextSibling; t.remove(); o.insertBefore(t, s); }); await p.waitForFunction(() => document.querySelector('tour-couleur').complet, { timeout: 30000 }); await w(300); assert((await teinte())[3] > 250, 'vide après avoir été déplacé');
await p.evaluate(() => { const d = document.createElement('div'); d.id = 'dix'; d.style.cssText = 'position:fixed;inset:0;background:#fff;display:grid;grid-template-columns:repeat(5,1fr);z-index:9'; for (let i = 0; i < 10; i++) d.insertAdjacentHTML('beforeend', `<tour-couleur article="../boutique/media/tours/${['sac', 'baskets'][i % 2]}/" couleur="#${(i + 3).toString(16).repeat(3)}030"></tour-couleur>`); document.body.append(d); });
const t1 = Date.now(); await p.waitForFunction(() => [...document.querySelectorAll('#dix tour-couleur')].every(t => t.vue >= 0 && t.complet), { timeout: 90000 }); console.log('dix articles de plus en', Date.now() - t1, 'ms'); await w(500); await vue('dix'); assert(await p.evaluate(() => [...document.querySelectorAll('#dix tour-couleur')].every(t => t.getBoundingClientRect().right <= innerWidth + 1)), 'le module déborde de sa grille'); await p.evaluate(() => document.querySelector('#dix').remove());
assert.deepEqual(erreurs, []);
await p.evaluate(() => { document.body.insertAdjacentHTML('afterbegin', '<tour-couleur id="absent" article="rien/" style="width:200px"><img src="../media/sols.webp" alt="Secours"></tour-couleur>'); window.rate = new Promise(r => document.querySelector('#absent').addEventListener('error', r)); }); await p.evaluate(() => window.rate.then(() => 1));
assert(await p.$eval('#absent img', i => i.getBoundingClientRect().height > 10), 'l’image de secours a disparu'); await p.evaluate(() => document.querySelector('#absent').remove());

await p.setViewport({ width: 390, height: 844, hasTouch: true, isMobile: !process.argv.includes('--firefox') }); charges.length = 0; await p.goto(s.url + 'module/'); await p.waitForFunction(() => document.querySelector('tour-couleur').vue >= 0, { timeout: 30000 }); await w(1500); await vue('telephone');
assert(!charges.some(u => /baskets\/p?\d+\.webp/.test(u)), 'un article loin de l’écran est déjà chargé'); assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'la page déborde');
console.log('tout passe'); await b.close(); s.fermer();
