// node boutique/construire.mjs          -> public/boutique/ : version en ligne, chaque image est chargée quand on en a besoin
// node boutique/construire.mjs --seul   -> boutique.html : tout dans un seul fichier (72 Mo), qui s'ouvre sans serveur ni connexion
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/** L'adresse porte l'empreinte du contenu : un fichier modifié change d'adresse, un navigateur ne ressort jamais l'ancien. */
export const signer = (adresse, fichier) => `${adresse}?v=${createHash('sha256').update(readFileSync(fichier)).digest('hex').slice(0, 8)}`;

process.chdir(dirname(fileURLToPath(import.meta.url)));
const seul = process.argv.includes('--seul'), D = process.cwd() + '/media/tours/', S = '../public/boutique';

// module « tours » : toutes les vues de media/tours/<article>, avec leur fiche tour.json. En ligne : des adresses. Seul : les octets.
const tours = { name: 'tours', setup(b) {
  b.onResolve({ filter: /^tours$/ }, () => ({ path: 'tours', namespace: 't' }));
  b.onLoad({ filter: /.*/, namespace: 't' }, () => {
    const noms = readdirSync(D), importe = [];
    const lien = (k, f) => { if (!seul) return JSON.stringify(signer(`media/tours/${k}/${f}`, D + k + '/' + f)); const v = 'v' + importe.length; importe.push(`import ${v} from ${JSON.stringify(D + k + '/' + f)};`); return v; };
    const corps = noms.map(k => { const v = readdirSync(D + k).filter(f => /^\d+\.webp$/.test(f)).sort(); return `${k}:{...${readFileSync(D + k + '/tour.json')},grand:${lien(k, 'hd.webp')},mini:${lien(k, 'mini.webp')},vues:[${v.map(f => lien(k, f))}],petites:[${v.map(f => lien(k, 'p' + f))}]}`; });
    return { resolveDir: process.cwd(), contents: importe.join('') + `export default {${corps}}` };
  });
} };
// en ligne, un film est une adresse et non des octets
const films = { name: 'films', setup(b) { b.onLoad({ filter: /\.(mp4|webp)$/ }, a => ({ contents: `export default ${JSON.stringify(signer('media/' + a.path.split('/').pop(), a.path))}` })); } };

const { outputFiles: [f] } = await build({ absWorkingDir: process.cwd(), entryPoints: ['src/app.js'], bundle: true, minify: true, write: false, format: 'esm', plugins: seul ? [tours] : [tours, films], loader: { '.webp': 'binary', '.mp4': 'binary', '.png': 'dataurl' } });
const css = readFileSync('src/style.css', 'utf8').replace(/url\((media\/[^)]+woff2)\)/g, (_, p) => `url(data:font/woff2;base64,${readFileSync(p).toString('base64')})`);
const page = readFileSync('src/page.html', 'utf8').replace('/*CSS*/', () => css).replace('/*CODE*/', () => f.text.replaceAll('</script', '<\\/script'));
if (seul) writeFileSync('../boutique.html', page);
else { mkdirSync(S, { recursive: true }); cpSync('media', S + '/media', { recursive: true }); writeFileSync(S + '/index.html', page); }
console.log(seul ? 'boutique.html' : 'public/boutique/', (page.length / 1e6).toFixed(1), 'Mo de page');
