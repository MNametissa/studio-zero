// node boutique/essai.mjs [adresse | fichier.html] [--firefox] [--lent] [--images=dossier]
// Parcourt la boutique comme un client, sur ordinateur puis téléphone, et échoue si quelque chose casse.
// Sans adresse : sert public/ (à construire avant) et teste public/boutique/. --lent : connexion de 10 Mbit/s.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { servir } from '../serveur.mjs';
import { ouvrir } from '../navigateur.mjs';

const args = process.argv.slice(2), opt = n => args.find(a => a.startsWith('--' + n)), cible = args.find(a => !a.startsWith('--')), dossier = opt('images')?.split('=')[1], w = ms => new Promise(r => setTimeout(r, ms));
const s = cible ? null : await servir('public', 0, opt('lent') ? 1.25e6 : 0), url = !cible ? s.url + 'boutique/' : existsSync(cible) ? pathToFileURL(resolve(cible)).href : cible;
if (dossier) mkdirSync(dossier, { recursive: true });
const b = await ouvrir(opt('firefox') && 'firefox'), p = await b.newPage(), erreurs = [];
p.on('pageerror', e => erreurs.push(String(e))); p.on('console', m => m.type() === 'error' && erreurs.push(m.text())); p.on('requestfailed', r => !/ERR_ABORTED|NS_BINDING_ABORTED/.test(r.failure()?.errorText) && erreurs.push(r.url()));
const va = async h => { await p.evaluate(h => { location.hash = h; }, h); await w(2600); }, vue = x => dossier && p.screenshot({ path: `${dossier}/${x}.png` }), boite = async () => (await p.$('#vue')).boundingBox();
// vues montrées pendant 5 s : cadence et plus grand saut
const cadence = () => p.evaluate(() => new Promise(f => { const c = document.querySelector('#vue'), L = []; let d = '', t = performance.now(); (function g() { if (c.cle !== d) { d = c.cle; L.push(+d.split(',')[0]); } if (performance.now() - t < 5000) return requestAnimationFrame(g); f([L.length / 5, Math.max(0, ...L.slice(1).map((x, i) => Math.abs(x - L[i])).filter(x => x < 60))]); })(); }));

await p.setViewport({ width: 1440, height: 810 });
const t0 = Date.now(); await p.goto(url); await p.waitForFunction('window.pret', { timeout: 60000 }); console.log('prête en', Date.now() - t0, 'ms');
await w(1500); await vue('accueil'); await p.click('.teinte[data-c="1"]'); await w(1500); await vue('accueil-2');
await va('#/boutique'); await vue('boutique'); await p.evaluate(() => scrollTo(0, 620)); await w(1500); await vue('boutique-2');
for (const k of ['sweat', 'baskets', 'sac']) { await va('#/p/' + k); const [ips, saut] = await cadence(); console.log(k.padEnd(8), ips, 'vues/s, plus grand saut', saut); assert(ips > 5 && saut <= 6, k + ' : le tour saccade'); }
await va('#/p/sweat'); await p.click('.produit .teinte[data-c="3"]'); await w(1500); await vue('sweat');
await p.click('[data-m=capuche]'); await w(1800); await vue('capuche'); await p.click('[data-m=hd]'); await w(2500); await vue('sweat-zoom'); await p.click('[data-m=""]');
await va('#/p/baskets'); await p.click('[data-m=pas]'); await w(1800); await vue('marche');
await va('#/p/sweat'); await va('#/p/baskets'); const q = await boite();
await p.mouse.move(q.x + q.width * .7, q.y + q.height / 2); await p.mouse.down(); await p.mouse.move(q.x + q.width * .35, q.y + q.height / 2, { steps: 12 }); await p.mouse.up(); await w(1800); await vue('baskets-tournees');
await p.mouse.click(q.x + q.width * .5, q.y + q.height * .55); await w(1500); await vue('baskets-zoom'); await p.mouse.click(q.x + q.width * .5, q.y + q.height * .55); await w(500);
await p.click('.produit .teinte[data-c="2"]'); await w(900); await p.click('.plus'); await w(1300); await va('#/p/sac'); await vue('sac'); await p.click('.plus'); await w(1300); await p.click('#sac'); await w(900); await vue('panier');
assert.equal((await p.$eval('.somme', e => e.textContent)).replace(/\D/g, ''), '135000', 'total du panier'); await p.evaluate(() => document.querySelector('#panier').close());
await p.setViewport({ width: 390, height: 844 });
for (const [h, x] of [['#/', 'tel-accueil'], ['#/boutique', 'tel-boutique'], ['#/p/baskets', 'tel-baskets'], ['#/p/sweat', 'tel-sweat']]) { await va(h); await vue(x); assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), h + ' déborde'); }
assert.deepEqual(erreurs, []); console.log('tout passe'); await b.close(); s?.fermer();
