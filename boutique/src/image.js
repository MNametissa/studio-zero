// Un seul peintre pour toutes les images : films portés et tours 360°. Trois étages : le reste (peau, métal, reflets), le contour avec son ombre, la part de tissu.
// La couleur choisie s'ajoute au reste, là où il y a du tissu : la couleur filmée n'est nulle part dans l'image, il ne peut donc pas en rester.
/** Un peintre et sa surface. Avec son propre canvas, il dessine directement dans la page : Firefox perd 30 ms par image à recopier. Rend undefined si la carte graphique refuse. */
export function peintre(cv) {
const g = cv.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true }); if (!g) return;
const sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(x)); return x; };
const p = g.createProgram(), U = {};
g.attachShader(p, sh(g.VERTEX_SHADER, 'attribute vec2 a;varying vec2 u;void main(){u=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}'));
g.attachShader(p, sh(g.FRAGMENT_SHADER, `precision highp float;varying vec2 u;uniform sampler2D t;uniform vec3 c;uniform vec2 e,o;uniform float ref;
vec3 etage(vec2 q,float i){return texture2D(t,vec2(q.x,(i+clamp(q.y,.0015,.9985))/3.)).rgb;}
void main(){vec2 q=.5+(u-.5)*e+o,d=step(vec2(0.),q)*step(q,vec2(1.));   // pas de sortie anticipée : elle fausse le choix du niveau de réduction et dessine des pointillés au bord
 float a=clamp((etage(q,1.).g-.012)/.976,0.,1.)*d.x*d.y;
 float s=etage(q,2.).g/ref,l=dot(c,vec3(.299,.587,.114));s*=pow(max(s,.3),-.4*smoothstep(.3,.7,l));   // un tissu clair a des ombres plus légères qu'un tissu sombre
 gl_FragColor=vec4(min(etage(q,0.)+c*s,1.)*a,a);}`));
g.linkProgram(p); g.useProgram(p); for (const x of ['c', 'e', 'o', 'ref']) U[x] = g.getUniformLocation(p, x);
g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); { const a = g.getAttribLocation(p, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0); }
g.bindTexture(g.TEXTURE_2D, g.createTexture()); for (const q of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, q, g.CLAMP_TO_EDGE);

/** Dessine une image dans un canvas. o : { coul:[r,v,b], ref, zoom, x, y, plein (remplit le cadre), bas (posé au bord bas), miroir } */
const peindre = (dest, src, o) => {
  const r = Math.min(devicePixelRatio, 2), w = Math.round(dest.clientWidth * r), h = Math.round(dest.clientHeight * r), W = src.videoWidth || src.naturalWidth || src.width, H = src.videoHeight || src.naturalHeight || src.height; if (!w || !h || !W) return;
  if (dest.width !== w || dest.height !== h) { dest.width = w; dest.height = h; } if (cv.width < w || cv.height < h) { cv.width = Math.max(w, cv.width); cv.height = Math.max(h, cv.height); }
  const f = (w / h) / (W / (H / 3)), z = o.zoom || 1, m = o.plein ? Math.min : Math.max, ex = m(1, f), ey = m(1, 1 / f), s = o.miroir ? -1 : 1, reduit = H / 3 * ey / z > h * 1.6;
  g.viewport(0, cv.height - h, w, h); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, src);
  if (reduit) g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, reduit ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);      // une grande image réduite reste nette sans scintiller
  g.uniform3fv(U.c, o.coul); g.uniform1f(U.ref, o.ref); g.uniform2f(U.e, s * ex / z, ey / z); g.uniform2f(U.o, s * (o.x || 0), (o.y || 0) + (o.bas ? (1 - ey) / 2 : 0)); g.drawArrays(g.TRIANGLES, 0, 3);
  if (dest === cv) return; const d = dest.getContext('2d'); d.clearRect(0, 0, w, h); d.drawImage(cv, 0, 0, w, h, 0, 0, w, h);
};
return Object.assign(peindre, { max: g.getParameter(g.MAX_TEXTURE_SIZE), rendre: () => g.getExtension('WEBGL_lose_context')?.loseContext() });
}
export const peindre = peintre(document.createElement('canvas')), MAX = peindre.max, RVB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
