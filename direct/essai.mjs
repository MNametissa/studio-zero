// node direct/essai.mjs [--images=dossier] [--vues=sol:seconde,...] : essaie les sols puis la caméra (imitée par exemples/homme.jpg), et échoue si quelque chose casse.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { servir } from '../serveur.mjs';
import { ouvrir } from '../navigateur.mjs';

const opt = n => process.argv.find(a => a.startsWith(`--${n}=`))?.split('=')[1], dossier = opt('images'), w = ms => new Promise(r => setTimeout(r, ms)), tmp = mkdtempSync(tmpdir() + '/studio-zero-');
if (dossier) mkdirSync(dossier, { recursive: true });
execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-loop', '1', '-r', '24', '-t', '2', '-i', 'exemples/homme.jpg', '-vf', 'crop=1248:702:0:380,scale=1280:720', '-pix_fmt', 'yuvj420p', '-c:v', 'mjpeg', '-q:v', '3', tmp + '/camera.mjpeg']);
const s = await servir('public'), b = await ouvrir('chrome', ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${tmp}/camera.mjpeg`]), p = await b.newPage(), erreurs = [];
p.on('pageerror', e => erreurs.push(String(e))); p.on('console', m => m.type() === 'error' && erreurs.push(m.text()));
const vue = x => dossier && p.screenshot({ path: `${dossier}/${x}.png` });
// pixels lus dans l'image affichée, x et y en fraction
const pixel = (x, y) => p.evaluate((x, y) => { const c = document.querySelector('#vue'), k = document.createElement('canvas'), d = k.getContext('2d'); k.width = k.height = 1; d.drawImage(c, c.width * x - 8, c.height * y - 8, 16, 16, 0, 0, 1, 1); return [...d.getImageData(0, 0, 1, 1).data].slice(0, 3); }, x, y);

await p.setViewport({ width: 1440, height: 810 }); await p.goto(s.url + 'direct/'); await p.waitForFunction('window.pret', { timeout: 30000 }); assert.equal(await p.evaluate(() => window.direct.pretes.then(() => window.direct.manque())), 0, 'une matière n’est pas arrivée'); await w(1000);
const ips = await p.evaluate(() => new Promise(r => { let n = 0, t = performance.now(); (function f() { n++; performance.now() - t < 3000 ? requestAnimationFrame(f) : r(n / 3); })(); })); console.log('images/s', ips.toFixed(1)); assert(ips > 15, 'trop lent');
for (const x of (opt('vues') || '0:0,0:1.4,1:0.7,2:2,3:3.2,4:2.6,5:2.6,6:1').split(',')) {
  const [i, t] = x.split(':').map(Number);
  await p.evaluate(async (i, t) => { const d = window.direct; d.video.pause(); if (d.video.currentTime !== t) await new Promise(r => { d.video.onseeked = r; d.video.currentTime = t; }); d.etat.sol = i; d.montrer(); d.image(); }, i, t); await w(300); await vue(`sol-${i}-${t}`);
}
for (const [x, y] of [[.5, .8], [.75, .75], [.3, .72], [.1, .85]]) { const [r, v, bl] = await pixel(x, y); assert(v <= Math.max(r, bl) + 12, `du vert reste au sol en ${x},${y}`); }      // terre cuite : aucun vert attendu
await p.click('#cam'); await p.waitForFunction('window.direct.etat.camera', { timeout: 10000 }); await w(1200); await vue('camera-avant');
const cible = [.45, .6], avant = await pixel(...cible); await p.mouse.click(1440 * cible[0], 810 * cible[1]); await w(700); await vue('camera-apres'); const apres = await pixel(...cible); console.log('caméra : sweat', avant, '->', apres);
assert(avant[1] > avant[0] && apres[0] > apres[1] * 1.5, 'le sweat vert touché ne devient pas rouge');
await p.click('#sol'); await p.setViewport({ width: 390, height: 844 }); await w(800); await vue('telephone'); assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'déborde sur téléphone');
assert.deepEqual(erreurs, []); console.log('tout passe'); await b.close(); s.fermer(); rmSync(tmp, { recursive: true });
