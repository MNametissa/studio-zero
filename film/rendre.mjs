// npm run film [-- --prises=48 --de=0 --a=9999 --pas=1 --brut]  -> docs/film/studio-zero.mp4   (après npm run build)
// Rend le film image par image. Une image déjà rendue est gardée : on peut arrêter et reprendre. Pour en refaire, effacer film/images/rendu.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { servir } from '../serveur.mjs';
import { ouvrir } from '../navigateur.mjs';

process.chdir(dirname(dirname(fileURLToPath(import.meta.url))));
const opt = (n, d) => +(process.argv.find(a => a.startsWith(`--${n}=`))?.split('=')[1] ?? d), I = 'film/images', R = `${I}/rendu`, brut = process.argv.includes('--brut'), w = ms => new Promise(r => setTimeout(r, ms)); mkdirSync(R, { recursive: true });
const ff = (...a) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...a]);
// les films en images : une vidéo ne se place pas à l'image près dans un navigateur
for (const [n, f] of [['capuche', 'boutique/media/capuche.mp4'], ['piece', 'direct/media/marche.mp4']]) if (!existsSync(`${I}/${n}`)) { mkdirSync(`${I}/${n}`); ff('-i', f, '-q:v', '1', '-qmin', '1', '-start_number', '0', `${I}/${n}/%04d.jpg`); }
await build({ entryPoints: ['film/film.js'], bundle: true, format: 'esm', outfile: `${I}/film.js` });
writeFileSync(`${I}/index.html`, '<!DOCTYPE html><meta charset="utf-8"><style>@font-face{font-family:Titre;font-weight:700;src:url(/boutique/media/titre.woff2)}@font-face{font-family:Texte;src:url(/boutique/media/texte.woff2)}body{margin:0}iframe{position:fixed;left:0;top:0;width:1280px;height:720px;border:0;opacity:.01}</style><iframe src="/public/direct/"></iframe><script type="module" src="film.js"></script>');

const s = await servir('.'); let b, p;
const neuf = async () => { await b?.close(); b = await ouvrir(); p = await b.newPage(); p.on('pageerror', e => { console.error(e); process.exit(1); }); p.on('console', m => m.type() === 'error' && console.error(m.text())); }; await neuf();
if (!existsSync(`${I}/ecrans`)) {      // les vraies pages du site, photographiées
  mkdirSync(`${I}/ecrans`); const vue = (n, l, h) => p.setViewport({ width: l, height: h, deviceScaleFactor: 2 }).then(() => w(3500)).then(() => p.screenshot({ path: `${I}/ecrans/${n}.jpg`, quality: 95 }));
  const va = async (u, c) => { await p.goto('about:blank'); await p.goto(s.url + 'public/' + u, { waitUntil: 'load' }); await w(2500); if (c) await p.evaluate(c => document.querySelector(c)?.click(), c); };
  await va('boutique/', '.teinte[data-c="4"]'); await vue('accueil', 1440, 810); await va('boutique/#/p/baskets', '.teinte[data-c="2"]'); await vue('baskets', 1440, 810); await va('boutique/#/boutique'); await vue('liste', 1440, 810);
  await va('boutique/#/p/sac', '.teinte[data-c="2"]'); await vue('sac', 390, 800); await va('boutique/', '.teinte[data-c="2"]'); await vue('mobile', 390, 800);
}
const charger = async () => { await p.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 2 }); await p.goto(s.url + `${I}/`); await p.waitForFunction('window.film', { timeout: 60000 }); }; await charger();
const total = await p.evaluate(() => film.total), fin = Math.min(total, opt('a', 9999)), t0 = Date.now(); let n = 0;
for (let i = opt('de', 0); i < fin; i += opt('pas', 1)) {
  const f = `${R}/${String(i).padStart(4, '0')}.jpg`; if (existsSync(f)) continue;
  let d, essais = 6; while (!(d = await p.evaluate((i, N) => film.image(i, N), i, opt('prises', 48)))) { if (!essais--) throw Error(`image ${i} : la carte graphique décroche`); console.log('reprise à', i); await w(3000); await neuf(); await charger();      // Chrome refuse la carte graphique à une page qui l'a fait décrocher
    }
  writeFileSync(f, Buffer.from(d, 'base64')); if (!(++n % 24)) console.log(`${i}/${total}, ${((Date.now() - t0) / n / 1000).toFixed(1)} s par image`);
}
await b.close(); s.fermer(); console.log(n, 'images en', Math.round((Date.now() - t0) / 1000), 's');
if (!brut && readdirSync(R).length >= total) {
  mkdirSync('docs/film', { recursive: true }); ff('-framerate', '24', '-i', `${R}/%04d.jpg`, '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', 'docs/film/studio-zero.mp4'); ff('-framerate', '24', '-i', `${R}/%04d.jpg`, '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libsvtav1', '-preset', '5', '-crf', '32', '-svtav1-params', 'film-grain=6', '-pix_fmt', 'yuv420p10le', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', 'docs/film/studio-zero.av1.mp4');      // trois fois plus léger, pour les connexions lentes
  console.log('docs/film/studio-zero.mp4');
}
