// Décodage des images dans des fils à part : une grande vue coûte 60 à 90 ms, elle ne doit jamais bloquer la page.
const code = 'onmessage=async({data:{n,b,o}})=>{try{if(typeof b=="string"){const r=await fetch(b);if(!r.ok)throw 0;b=await r.blob()}const m=await createImageBitmap(b,o);postMessage({n,m},[m])}catch{postMessage({n})}}';
const src = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })), rendre = new Map(); let n = 0;
const fils = Array.from({ length: Math.max(2, Math.min(5, (navigator.hardwareConcurrency || 4) - 2)) }, () => { const f = new Worker(src); f.onmessage = ({ data }) => { rendre.get(data.n)(data.m); rendre.delete(data.n); }; return f; });
// WebKit (Safari) mélange les images venues d'un fil à part : là, le navigateur les décode lui-même, hors du fil principal aussi
const parNavigateur = async b => { const i = new Image(), u = typeof b === 'string' ? b : URL.createObjectURL(b); i.src = u; try { await i.decode(); return i; } catch { /* illisible */ } finally { if (u !== b) URL.revokeObjectURL(u); } };
/** Blob ou adresse -> ImageBitmap (undefined si illisible), réduit si w et h sont donnés. */
export const decoder = navigator.vendor.startsWith('Apple') ? parNavigateur : (b, w, h) => new Promise(r => { rendre.set(++n, r); fils[n % fils.length].postMessage({ n, b, o: w ? { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' } : {} }); });

/** Réserve de vues décodées : prends(j) rend la vue si elle est prête, et la demande sinon. Les plus anciennes sont libérées. */
export function reserve(blobs, max) {
  const M = new Map(); let W = 0, H = 0, attente = 0;
  return {
    taille(w, h) { if (w === W && h === H) return; W = w; H = h; M.forEach(b => b?.close?.()); M.clear(); },
    demande(j) {
      if (M.has(j) || attente >= fils.length * 2) return; M.set(j, null); attente++; const w = W, h = H;
      decoder(blobs[j], w, h).then(b => { attente--; if (b && M.get(j) === null && w === W && h === H) M.set(j, b); else { b?.close?.(); if (M.get(j) === null) M.delete(j); } });
      if (M.size > max) for (const [v, b] of M) if (b) { b.close?.(); M.delete(v); break; }
    },
    proche(j, n) { let r, m = n; for (const [i, b] of M) { const d = Math.min(Math.abs(i - j), n - Math.abs(i - j)); if (b && d < m) { m = d; r = b; } } return r; },
    prends(j) { const b = M.get(j); if (b) { M.delete(j); M.set(j, b); } else this.demande(j); return b; },
  };
}
