// npm run build : tout le site dans public/ (accueil, boutique, démonstration en direct)
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ici = dirname(dirname(fileURLToPath(import.meta.url))); const { signer } = await import('../boutique/construire.mjs'); process.chdir(ici);
const police = (nom, f, poids) => `@font-face{font-family:${nom};src:url(data:font/woff2;base64,${readFileSync(`boutique/media/${f}.woff2`).toString('base64')}) format("woff2");font-weight:${poids};font-display:swap}`, POLICES = police('Titre', 'titre', 700) + police('Texte', 'texte', '100 900');
const page = (de, vers, code = '') => { mkdirSync(dirname(vers), { recursive: true }); writeFileSync(vers, readFileSync(de, 'utf8').replace('/*POLICES*/', () => POLICES).replace('/*CODE*/', () => code.replaceAll('</script', '<\\/script'))); console.log(vers); };

const code = async f => (await build({ absWorkingDir: ici, entryPoints: [f], bundle: true, minify: true, write: false, format: 'esm', target: 'es2022',
  plugins: [{ name: 'films', setup(b) { b.onLoad({ filter: /\.(mp4|webp|task)$/ }, a => ({ contents: `export default ${JSON.stringify(signer('media/' + a.path.split('/').pop(), a.path))}` })); } }] })).outputFiles[0].text;
for (const d of ['direct', 'levres']) { page(`${d}/page.html`, `public/${d}/index.html`, await code(`${d}/${d}.js`)); cpSync(`${d}/media`, `public/${d}/media`, { recursive: true }); }
mkdirSync('public/module', { recursive: true }); writeFileSync('public/module/tour.js', await code('module/tour.js')); page('module/page.html', 'public/module/index.html');
const vision = 'node_modules/@mediapipe/tasks-vision/'; mkdirSync('public/levres/vision', { recursive: true }); cpSync(vision + 'vision_bundle.mjs', 'public/levres/vision/vision.js'); for (const f of ['js', 'wasm']) cpSync(`${vision}wasm/vision_wasm_internal.${f}`, `public/levres/vision/vision_wasm_internal.${f}`);
for (const f of ['LICENSE', 'NOTICE']) cpSync(vision + f, `public/levres/vision/${f}.txt`);
for (const f of ['vision.js', 'vision_wasm_internal.js', 'vision_wasm_internal.wasm']) writeFileSync(`public/levres/vision/${f}.gz`, gzipSync(readFileSync('public/levres/vision/' + f), { level: 9 }));      // 14 Mo -> 4 Mo ; nginx sert le .gz tout prêt
mkdirSync('public/media', { recursive: true }); for (const d of ['docs/img', 'docs/film']) if (existsSync(d)) cpSync(d, 'public/media', { recursive: true });
page('site/accueil.html', 'public/index.html'); writeFileSync('public/index.html', readFileSync('public/index.html', 'utf8').replace(/(?<=(?:src|poster|href)=")media\/[\w.-]+/g, u => signer(u, 'public/' + u)));
