// npm run build : tout le site dans public/ (accueil, boutique, démonstration en direct)
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = dirname(dirname(fileURLToPath(import.meta.url))); const { signer } = await import('../boutique/construire.mjs'); process.chdir(ici);
const police = (nom, f, poids) => `@font-face{font-family:${nom};src:url(data:font/woff2;base64,${readFileSync(`boutique/media/${f}.woff2`).toString('base64')}) format("woff2");font-weight:${poids};font-display:swap}`, POLICES = police('Titre', 'titre', 700) + police('Texte', 'texte', '100 900');
const page = (de, vers, code = '') => { mkdirSync(dirname(vers), { recursive: true }); writeFileSync(vers, readFileSync(de, 'utf8').replace('/*POLICES*/', () => POLICES).replace('/*CODE*/', () => code.replaceAll('</script', '<\\/script'))); console.log(vers); };

const { outputFiles: [f] } = await build({ absWorkingDir: ici, entryPoints: ['direct/direct.js'], bundle: true, minify: true, write: false, format: 'esm', target: 'es2022',
  plugins: [{ name: 'films', setup(b) { b.onLoad({ filter: /\.(mp4|webp)$/ }, a => ({ contents: `export default ${JSON.stringify(signer('media/' + a.path.split('/').pop(), a.path))}` })); } }] });
page('direct/page.html', 'public/direct/index.html', f.text); cpSync('direct/media', 'public/direct/media', { recursive: true });
mkdirSync('public/media', { recursive: true }); for (const d of ['docs/img', 'docs/film']) if (existsSync(d)) cpSync(d, 'public/media', { recursive: true });
page('site/accueil.html', 'public/index.html'); writeFileSync('public/index.html', readFileSync('public/index.html', 'utf8').replace(/(?<=(?:src|poster|href)=")media\/[\w.-]+/g, u => signer(u, 'public/' + u)));
