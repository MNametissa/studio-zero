// node serveur.mjs [dossier=public] [port=8600] : petit serveur local, avec les demandes par morceaux dont les films ont besoin.
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };

const attendre = ms => new Promise(r => setTimeout(r, ms));

/** debit : octets par seconde, partagés entre toutes les demandes, pour imiter une connexion lente (0 = sans limite). */
export function servir(dossier, port = 0, debit = 0) {
  const racine = resolve(dossier); let libre = 0;
  const s = createServer((q, r) => {
    try {
      let f = join(racine, normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)));
      if (f !== racine && !f.startsWith(racine + sep)) throw 0;
      if (statSync(f).isDirectory()) f = join(f, 'index.html');
      const { size } = statSync(f), m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || ''), a = m ? +m[1] : 0, b = m && m[2] ? Math.min(+m[2], size - 1) : size - 1;
      if (m && a > b) { r.writeHead(416, { 'Content-Range': `bytes */${size}` }); return r.end(); }
      r.writeHead(m ? 206 : 200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream', 'Content-Length': b - a + 1, 'Accept-Ranges': 'bytes', ...(m && { 'Content-Range': `bytes ${a}-${b}/${size}` }), 'Cache-Control': f.includes(sep + 'media' + sep) ? 'max-age=3600' : 'no-cache' });
      const lu = createReadStream(f, { start: a, end: b, highWaterMark: 16384 }).on('error', () => r.destroy());
      if (!debit) return lu.pipe(r);
      (async () => { await attendre(40); for await (const c of lu) { libre = Math.max(libre, Date.now()) + c.length / debit * 1000; await attendre(libre - Date.now()); if (r.destroyed) return; r.write(c); } r.end(); })().catch(() => r.destroy());
    } catch { r.writeHead(404); r.end(); }
  });
  return new Promise(ok => s.listen(port, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}/`, fermer: () => { s.closeAllConnections(); s.close(); } })));
}
if (import.meta.main) console.log((await servir(process.argv[2] || 'public', +process.argv[3] || 8600)).url);
