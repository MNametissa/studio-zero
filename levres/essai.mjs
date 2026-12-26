// node levres/essai.mjs [--points] [--images=dossier] : essaie l'exemple, une photo et la caméra (imitée), et échoue si quelque chose casse.
// --points relève d'abord les lèvres de media/exemple.webp dans media/exemple.json ; reconstruire le site ensuite.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { servir } from '../serveur.mjs';
import { ouvrir } from '../navigateur.mjs';

const dossier = process.argv.find(a => a.startsWith('--images='))?.split('=')[1], w = ms => new Promise(r => setTimeout(r, ms)), tmp = mkdtempSync(tmpdir() + '/studio-zero-');
if (dossier) mkdirSync(dossier, { recursive: true });
// le visage avance, recule et glisse, comme devant une vraie caméra
execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-loop', '1', '-r', '24', '-t', '4', '-i', 'levres/media/exemple.webp', '-vf', "zoompan=z='1.15+0.1*sin(on*0.1309)':x='iw/2-iw/zoom/2+60*sin(on*0.0654)':y='ih/2-ih/zoom/2':d=1:s=1280x720:fps=24", '-pix_fmt', 'yuvj420p', '-c:v', 'mjpeg', '-q:v', '3', tmp + '/camera.mjpeg']);
const s = await servir('public'), b = await ouvrir('chrome', ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${tmp}/camera.mjpeg`]), p = await b.newPage(), erreurs = [], ailleurs = [], charges = [];
p.on('pageerror', e => erreurs.push(String(e))); p.on('console', m => m.type() === 'error' && !/^(INFO|W\d{4}|I\d{4})/.test(m.text()) && erreurs.push(m.text()));
p.on('request', q => { charges.push(q.url()); if (!q.url().startsWith(s.url) && !/^(data|blob):/.test(q.url())) ailleurs.push(q.url()); });
const vue = x => dossier && p.screenshot({ path: `${dossier}/${x}.png` });
// couleur moyenne de la lèvre du bas, du menton et des dents, lue dans l'image affichée
const lire = () => p.evaluate(() => {
  const c = document.querySelector('#vue'), { etat, taille } = window.levres, [L, H] = taille(), f = c.width / c.height / (L / H), k = document.createElement('canvas'), d = k.getContext('2d'); k.width = k.height = 1;
  const A = etat.levres.dehors, B = etat.levres.dedans, ici = (x, y) => { x = .5 + (x - etat.milieu[0]) / Math.min(1, f); y = .5 + (y - etat.milieu[1]) / Math.min(1, 1 / f); if (etat.mode === 'camera') x = 1 - x; d.drawImage(c, c.width * x - 4, c.height * y - 4, 8, 8, 0, 0, 1, 1); return [...d.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const m = (P, Q) => [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2], h = A[5][1] - A[15][1]; return { levre: ici(...m(A[5], B[5])), menton: ici(A[5][0], A[5][1] + h * .6), dents: ici(...m(B[5], B[15])) };
});
const pres = (a, z, n, m) => assert(a.every((v, i) => Math.abs(v - z[i]) <= n), `${m} : ${a} / ${z}`);

await p.setViewport({ width: 1440, height: 810 }); await p.goto(s.url + 'levres/'); await p.waitForFunction('window.pret', { timeout: 30000 });
if (process.argv.includes('--points')) {
  const N = await p.evaluate(async () => { const { reperer, trouver, source } = window.levres, R = await reperer(); let n; for (let i = 0; i < 8; i++) n = trouver(R, source()); return n; }); assert(N, 'aucun visage dans l’exemple');
  const r = L => L.map(q => q.map(v => +v.toFixed(5))); writeFileSync('levres/media/exemple.json', JSON.stringify({ dehors: r(N.dehors), dedans: r(N.dedans) }) + '\n'); console.log('points relevés'); await b.close(); s.fermer(); rmSync(tmp, { recursive: true }); process.exit();
}
assert(!charges.some(u => /wasm|\.task/.test(u)), 'le modèle est chargé avant qu’on en ait besoin');
await p.click('#avant'); const nu = await lire(); await vue('nu'); await p.click('#avant');
for (const t of await p.$$eval('.teinte', B => B.map(x => x.title))) { await p.click(`.teinte[title="${t}"]`); await vue('exemple-' + t); }
await p.click('.teinte[title="Rouge"]'); const rouge = await lire(); console.log('nu', nu, '\nrouge', rouge);
assert(rouge.levre[0] > rouge.levre[1] * 2.2, 'la lèvre ne devient pas rouge'); pres(rouge.menton, nu.menton, 2, 'la peau a changé'); pres(rouge.dents, nu.dents, 14, 'les dents sont teintées');

await (await p.$('#fichier')).uploadFile('exemples/homme.jpg'); await p.waitForFunction("window.levres.etat.mode === 'photo'", { timeout: 60000 }); await w(300); assert(await p.evaluate(() => window.levres.etat.visage), 'visage non trouvé sur la photo'); await vue('photo');
await p.click('#camera'); await p.waitForFunction("window.levres.etat.mode === 'camera' && window.levres.etat.visage", { timeout: 60000 }); await w(1500);
const ips = await p.evaluate(() => new Promise(r => { const a = window.levres.images(), t = performance.now(); setTimeout(() => r((window.levres.images() - a) / (performance.now() - t) * 1000), 4000); })); console.log('caméra, images/s', ips.toFixed(1)); for (let i = 0; i < 4; i++) { await vue('camera-' + i); await w(350); }
// le rouge doit rester collé à la bouche : écart entre les points peints et ceux relevés à neuf sur l'image affichée, en part de la largeur de la bouche
const ecarts = await p.evaluate(async () => { const { etat, reperer, trouver, source } = window.levres, R = await reperer(), E = []; for (let n = 0; n < 40; n++) { await new Promise(r => setTimeout(r, 90)); const A = etat.levres.dehors, B = trouver(R, source())?.dehors; if (B) E.push(Math.max(...A.map((a, i) => Math.hypot(a[0] - B[i][0], (a[1] - B[i][1]) * .5625))) / Math.hypot(A[0][0] - A[10][0], (A[0][1] - A[10][1]) * .5625)); } return E; });
console.log('écart moyen', (ecarts.reduce((a, x) => a + x) / ecarts.length).toFixed(3), 'pire', Math.max(...ecarts).toFixed(3)); assert(ecarts.length > 30 && Math.max(...ecarts) < .06, 'le rouge glisse');
const cam = await lire(); await p.click('#camera'); await w(2500); const double = await p.evaluate(() => new Promise(r => { const f = window.requestAnimationFrame; let n = 0, k = 0; window.requestAnimationFrame = g => (n++, f.call(window, g)); (function t() { k++ < 30 ? f.call(window, t) : (window.requestAnimationFrame = f, r(n / 30)); })(); })); assert(double < 1.4, 'la boucle de la caméra tourne en double : ' + double); assert(cam.levre[0] > cam.levre[1] * 1.8, 'la lèvre filmée n’est pas rouge : ' + cam.levre); assert(ips > 8, 'trop lent');
await p.click('#exemple'); await p.waitForFunction("window.levres.etat.mode === 'exemple'"); await p.setViewport({ width: 390, height: 844 }); await w(600); await vue('telephone'); assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'déborde sur téléphone');
assert.deepEqual(ailleurs, [], 'une demande sort de l’appareil'); assert.deepEqual(erreurs, []); console.log('tout passe'); await b.close(); s.fermer(); rmSync(tmp, { recursive: true });
