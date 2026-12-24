// En direct : chaque image de la vidéo est séparée et recolorée par la carte graphique, sans aucune préparation.
// Le sol : pixel = part de sol x couleur du sol + reste, puis la couleur devient un carrelage posé en perspective.
// La caméra : la même séparation, avec la couleur que l'on touche. Rien ne quitte l'appareil.
import film from './media/piece.mp4';
import vide from './media/vide.jpg';

const $ = s => document.querySelector(s), RVB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const cv = $('#vue'), g = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
if (!g) { document.body.classList.add('sans'); throw Error('WebGL 2 indisponible'); }

const CODE = `#version 300 es
precision highp float;
in vec2 u; out vec4 o; uniform sampler2D t, vide; uniform int mode, motif; uniform vec3 A, B, J, cle; uniform vec2 cadre; uniform float taille, tourne, brillant;
float px=.001;                                                                         // taille d'un pixel sur le sol, en mètres
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}

// un point du sol, en mètres -> couleur du carreau ; a : reflet propre à ce carreau (0 dans un joint)
vec4 carreau(vec2 m){
  float T=taille,joint=.0022; vec2 id,l; vec3 c=A; float d,var=.035;                   // l : place dans le carreau, en mètres ; d : distance au bord
  if(motif==2){                                                                        // bâtons rompus
    float w=T*.32,N=5.; vec2 q=m/w; float r=mod(floor(q.x)-floor(q.y),2.*N); joint=.0009; var=.16;
    if(r<N){l=vec2(mod(q.x-floor(q.y),2.*N),fract(q.y));id=vec2(floor((q.x-floor(q.y))/(2.*N)),floor(q.y));}
    else{l=vec2(mod(q.y-floor(q.x),2.*N)-1.,fract(q.x));id=vec2(floor((q.y-floor(q.x))/(2.*N))+71.,floor(q.x)+37.);}
    d=min(min(l.x,N-l.x),min(l.y,1.-l.y))*w; vec2 s=l*w+h(id)*90.;
    float v=fbm(vec2(s.x*3.,s.y*46.)+fbm(s*vec2(4.,14.))*1.6),f=fbm(vec2(s.x*14.,s.y*420.)); c=mix(A,B,.15+.55*smoothstep(.25,.8,v))*(.9+.2*f);
  } else if(motif==3){                                                                 // hexagones
    vec2 q=m/T,k=vec2(1.,1.7320508),a=mod(q,k)-k*.5,b=mod(q-k*.5,k)-k*.5,z=dot(a,a)<dot(b,b)?a:b; id=q-z; z=abs(z); d=(.5-max(dot(z,k*.5),z.x))*T;
    id=floor(id*2.+.5); c=h(id)<.22?B:A;
  } else {
    vec2 q=m/T; if(motif==5)q.x+=.5*mod(floor(q.y),2.); id=floor(q); l=fract(q); d=min(min(l.x,1.-l.x),min(l.y,1.-l.y))*T;
    if(motif==1)c=mod(id.x+id.y,2.)<1.?A:B;
    if(motif==4){                                                                      // carreau de ciment : arcs, losange, petite croix
      vec2 z=abs(l-.5); float e=.012,arc=length(vec2(.5)-z); var=.05;
      float x=smoothstep(e,-e,abs(arc-.36)-.045); x=max(x,smoothstep(e,-e,arc-.16)); x=max(x,smoothstep(e,-e,abs(z.x+z.y-.27)-.03)); x=max(x,smoothstep(e,-e,max(min(z.x,z.y)-.02,max(z.x,z.y)-.13)));
      c=mix(A,B,x*(.93+.07*fbm(m*60.)));
    }
    if(motif==5){                                                                      // marbre
      vec2 p=m*1.5+h(id)*40.; vec2 w=vec2(fbm(p*1.3),fbm(p*1.3+7.)); float v=abs(fbm(p*1.1+w*2.4)-.5),fin=abs(fbm(p*2.7+w*3.)-.5); joint=.0008; var=.02;
      c=mix(A,B,.62*smoothstep(.055,.0,v)*(.3+w.x)+.3*smoothstep(.02,.0,fin)*w.y+.12*fbm(p*3.));
    }
    if(motif==6){var=.24;joint=.0016;c=mix(A,B,.34*fbm(m*22.+h(id)*30.)*h(id+3.));}     // zellige
  }
  float fin=min(1.,joint/(px*.6)); joint=max(joint,px*.6);                             // un joint plus fin qu'un pixel pâlit au lieu de se couper en pointillés
  float ton=h(id+11.); c*=1.+var*(ton-.5)*2.; c*=.985+.03*n(m*900.);
  float e=1.-fin*(1.-smoothstep(joint*.6,joint*1.5,d)); c*=mix(1.,.9+.1*smoothstep(joint,joint*4.,d),e);
  return vec4(mix(J,c,e),e*(.72+.56*h(id+5.)));
}
vec2 plan(vec2 q){                                                                     // point de l'image -> point du sol, en mètres (deux points de fuite relevés sur les plinthes)
  float y=max((q.y-.2222)*.5625,.02),a=.5603+tourne; vec2 s=vec2(q.x-.5,1.1055)/y*.85; return mat2(cos(a),sin(a),-sin(a),cos(a))*s;
}
vec4 lisse(vec2 m,vec2 dx,vec2 dy){vec4 s=vec4(0);px=min(length(dx),length(dy));for(int i=0;i<4;i++)for(int j=0;j<2;j++)s+=carreau(m+dx*((float(i)+.5)/4.-.5)+dy*((float(j)+.5)/2.-.5));return s/8.;}
vec3 doux(vec3 c){return mix(c,.82+.18*(1.-exp(-(c-.82)/.18)),step(.82,c));}           // une forte lumière s'arrondit vers le blanc au lieu de se couper

void main(){
  if(mode==2){vec2 m=(u-.5)*cadre;o=vec4(lisse(m,dFdx(m),dFdy(m)).rgb,1);return;}      // vignette, vue de dessus
  vec2 q=.5+(u-.5)*cadre; vec3 p=texture(t,mode==0?vec2(q.x,min(q.y,.998)*.5):q).rgb;      // la vidéo de la pièce empile l'image et la silhouette
  if(mode==1){                                                                         // caméra : la couleur touchée
    float lk=max(lum(cle),.05); vec3 F=cle/lk,f=F-1.,c=p-lum(p); if(dot(f,f)<1e-3){o=vec4(p,1);return;}      // rien n'est encore touché
 vec2 e=1.5/vec2(textureSize(t,0)); vec3 c2=vec3(0);
    for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){vec3 x=texture(t,q+vec2(i,j)*e).rgb;c2+=(x-lum(x))/9.;} c=mix(c,c2,.8);
    float s=max(dot(c,f)/dot(f,f),0.),acc=dot(c,f)/max(length(c)*length(f),1e-4),m=smoothstep(.8,.93,acc)*smoothstep(.12,.34,s/max(lum(p),.04)); s=min(s,lum(p)*1.15)*m;
    vec3 r=max(p-s*F,0.); r=mix(r,vec3(min(r.r,min(r.g,r.b))),m*.85); r=max(r-f*max(dot(r-lum(r),f),0.)/dot(f,f)*smoothstep(.35,.6,max(acc,dot(c2,f)/max(length(c2)*length(f),1e-4))),0.);      // dans l'ombre et sur les bords aussi, plus aucune trace de la couleur touchée
    float k=s/lk,L=lum(A); k*=pow(max(k,.3),-.4*smoothstep(.3,.7,L));
    o=vec4(min(r+A*k,1.),1);return;
  }
  vec3 F=vec3(.255,.435,.259);                                                         // couleur du sol, à l'ombre
  float ex=p.g-max(p.r,p.b),X=q.x*2560.,Y=q.y*1440.,sol=smoothstep(-6.,-2.,Y-(930.-.1997*X))*smoothstep(-6.,-2.,Y-(700.+.0866*(X-1152.))),y=lum(p);
  float vitre=smoothstep(.40,.33,q.x)*smoothstep(.645,.67,q.y+.16*(q.x-.25)),soleil=smoothstep(.62,.84,p.g)*(1.-vitre);
  vec3 w0=texture(vide,q).rgb; float y0=lum(w0),e0=max((w0.g-max(w0.r,w0.b))/max(y0,.05),.33*smoothstep(.93,.75,y/y0));      // la pièce vide dit quel vert attendre ici ; une ombre qui tombe sur le soleil redevient verte
  float qui=smoothstep(.82,.55,ex/max(y,.05)/e0)*smoothstep(.12,.2,e0); qui=max(qui,max(smoothstep(.005,.04,p.r-p.g),smoothstep(.07,.12,min(p.r,p.g)-p.b)));      // moins vert que prévu, peau ou tissu beige : quelqu'un passe devant
  qui=max(qui*texture(t,vec2(q.x,.5+clamp(q.y,.002,.998)*.5)).g,smoothstep(.005,.04,w0.r-w0.g)); float m=sol*(1.-qui);      // la silhouette suivie écarte son reflet dans le sol ; les pieds des meubles sont dans la pièce vide
  float jour=mix(y/.362,1.+(y/.362-1.)*.62,soleil); jour=mix(jour,min(1.,y/.362),vitre);      // la clarté d'une vidéo est plus fine que sa couleur : elle seule porte la lumière
  vec3 reste=vec3(max(lum(p-jour*F),0.))*(1.-soleil);                                  // ce que le sol reflète : la fenêtre
  vec3 v=textureLod(t,vec2(q.x,min(q.y,.985)*.5),3.).rgb; p.g=min(p.g-max(v.g-max(v.r,v.b),0.)*smoothstep(1.,.86,y),max(p.r,p.b)+.012); p=mix(p,lum(p)*vec3(1.012,1.,.98),.7*smoothstep(-.035,.01,v.g-v.r));    // le vert renvoyé par le sol sur les murs et les vêtements s'en va aussi, en douceur
  if(m>.002){vec2 w=plan(q); vec4 c=lisse(w,dFdx(w),dFdy(w)); p=mix(p,doux(mix(c.rgb,vec3(1.,.97,.9),.16*soleil)*jour*.9+reste*brillant*mix(.25,1.,c.a)),m);}
  o=vec4(p,1);
}`;
const sh = (T, s) => { const x = g.createShader(T); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(x)); return x; }, P = g.createProgram();
g.attachShader(P, sh(g.VERTEX_SHADER, '#version 300 es\nout vec2 u;void main(){vec2 a=vec2(gl_VertexID==1?3:-1,gl_VertexID==2?3:-1);u=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0,1);}')); g.attachShader(P, sh(g.FRAGMENT_SHADER, CODE));
g.linkProgram(P); if (!g.getProgramParameter(P, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(P)); g.useProgram(P);
const U = new Proxy({}, { get: (o, k) => o[k] ??= g.getUniformLocation(P, k) });
const charger = (u, reste = 5) => fetch(new URL(u, document.baseURI)).then(r => { if (!r.ok) throw Error(r.status); return r.blob(); }).catch(e => { if (!reste) throw e; return new Promise(r => setTimeout(r, 1200)).then(() => charger(u, reste - 1)); });      // une coupure passagère ne laisse pas la page vide
const piece = await charger(vide).then(createImageBitmap); g.uniform1i(U.vide, 1); g.activeTexture(g.TEXTURE1);
g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, piece); g.generateMipmap(g.TEXTURE_2D); g.activeTexture(g.TEXTURE0);
g.bindTexture(g.TEXTURE_2D, g.createTexture()); for (const [a, b] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR]]) g.texParameteri(g.TEXTURE_2D, a, b);

// nom, motif, taille du carreau (m), couleurs A et B, joint, brillant
const SOLS = [
  ['Damier', 1, .4, '#ece9e2', '#2b2c2f', '#8d8b86', .95], ['Bâtons rompus', 2, .3, '#c08d5a', '#8a5a34', '#3a2616', .55], ['Ciment', 4, .24, '#e9e3d6', '#2f5a78', '#bdb6a8', .5],
  ['Marbre', 5, .8, '#f1efec', '#8a8d92', '#cfcdc9', 1.15], ['Hexagones', 3, .2, '#e8e4dc', '#b5553a', '#a9a59c', .7], ['Zellige', 6, .12, '#1f6f78', '#0f3f52', '#c9c4b8', 1.1], ['Terre cuite', 0, .3, '#b8643f', '#b8643f', '#d3c4ae', .4],
];
const TEINTES = ['#ece9e2', '#c9b08a', '#b8643f', '#7d2b2f', '#2f5a78', '#1f6f78', '#77806a', '#2b2c2f'];
const etat = { sol: 0, taille: 1, tourne: 0, A: null, camera: false, cle: null, teinte: '#7d2b2f' };
const poser = (mode, s = SOLS[etat.sol], A) => {
  g.uniform1i(U.mode, mode); g.uniform1i(U.motif, s[1]); g.uniform1f(U.taille, s[2] * (mode === 2 ? 1 : etat.taille)); g.uniform1f(U.tourne, mode === 2 ? 0 : etat.tourne); g.uniform3fv(U.A, RVB(A || s[3])); g.uniform3fv(U.B, RVB(s[4])); g.uniform3fv(U.J, RVB(s[5])); g.uniform1f(U.brillant, s[6]);
};
const tracer = (w, h) => { g.viewport(0, cv.height - h, w, h); g.drawArrays(g.TRIANGLES, 0, 3); };

const video = Object.assign(document.createElement('video'), { src: new URL(film, document.baseURI).href, muted: true, loop: true, playsInline: true }), camera = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
let essais = 5; video.onerror = () => { if (essais--) setTimeout(() => { video.load(); video.play().catch(() => {}); }, 1200); };
const fixe = Object.assign(document.createElement('canvas'), { width: piece.width, height: piece.height * 2, currentTime: -2 }); fixe.videoWidth = fixe.width; fixe.videoHeight = fixe.height; { const d = fixe.getContext('2d'); d.fillRect(0, 0, fixe.width, fixe.height); d.drawImage(piece, 0, 0); }      // la pièce vide, le temps que la vidéo arrive
let prete = -1, voir = [1, 1];
const image = () => {
  const v = etat.camera ? camera : video.readyState < 2 ? fixe : video;
  const r = Math.min(devicePixelRatio, 2) * Math.min(1, 1600 / innerWidth), w = Math.round(cv.clientWidth * r), h = Math.round(cv.clientHeight * r); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const f = (w / h) / (v.videoWidth / v.videoHeight * (etat.camera ? 1 : 2)); voir = [Math.min(1, f), Math.min(1, 1 / f)];
  if (prete !== v.currentTime) { prete = v.currentTime; g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, v); g.generateMipmap(g.TEXTURE_2D); }
  poser(etat.camera ? 1 : 0, SOLS[etat.sol], etat.camera ? etat.teinte : etat.A); g.uniform2fv(U.cadre, voir); g.uniform3fv(U.cle, etat.cle || [.5, .5, .5]); tracer(w, h);
};
const boucle = () => { image(); requestAnimationFrame(boucle); };

// ---------- commandes ----------
const montrer = () => { document.body.classList.toggle('camera', etat.camera); $('#sols').querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', i === etat.sol)); $('#teintes').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.value === (etat.camera ? etat.teinte : etat.A || SOLS[etat.sol][3]))); $('#aide').textContent = !etat.camera ? '' : etat.cle ? 'Choisis une couleur, ou touche autre chose.' : 'Touche un objet de couleur vive.'; };
SOLS.forEach((s, i) => { const b = document.createElement('button'), c = document.createElement('canvas'); c.width = c.height = 128; cv.width = cv.height = 128; poser(2, s); g.uniform2f(U.cadre, s[2] * 3.2, s[2] * 3.2); tracer(128, 128); c.getContext('2d').drawImage(cv, 0, 0); b.append(c, s[0]); b.onclick = () => { etat.sol = i; etat.A = null; montrer(); }; $('#sols').append(b); });
TEINTES.forEach(t => { const b = document.createElement('button'); b.value = t; b.className = 'teinte'; b.style.setProperty('--c', t); b.setAttribute('aria-label', 'Couleur ' + t); b.onclick = () => { if (etat.camera) etat.teinte = t; else etat.A = t; montrer(); }; $('#teintes').append(b); });
$('#taille').oninput = e => { etat.taille = +e.target.value; }; $('#tourne').oninput = e => { etat.tourne = e.target.value * Math.PI / 180; };
const arreter = () => { camera.srcObject?.getTracks().forEach(t => t.stop()); camera.srcObject = null; };
$('#sol').onclick = () => { arreter(); etat.camera = false; montrer(); };
$('#cam').onclick = async () => {
  try { arreter(); camera.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); await camera.play(); etat.camera = true; etat.cle = null; montrer(); }
  catch { $('#aide').textContent = navigator.mediaDevices ? 'La caméra n’est pas accessible. Autorise-la dans le navigateur, puis réessaie.' : 'La caméra demande une adresse sécurisée (https).'; }
};
cv.onclick = e => {      // la couleur touchée : moyenne d'un petit carré de l'image d'origine
  if (!etat.camera) return; const r = cv.getBoundingClientRect(), k = document.createElement('canvas'), n = 12; k.width = k.height = 1;
  const x = (.5 + ((e.clientX - r.left) / r.width - .5) * voir[0]) * camera.videoWidth, y = (.5 + ((e.clientY - r.top) / r.height - .5) * voir[1]) * camera.videoHeight, d = k.getContext('2d'); d.imageSmoothingQuality = 'high'; d.drawImage(camera, x - n / 2, y - n / 2, n, n, 0, 0, 1, 1);
  const c = [...d.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255); if (Math.max(...c) - Math.min(...c) < .1) { $('#aide').textContent = 'Cet endroit est presque gris. Touche une couleur plus vive.'; return; } etat.cle = c; montrer();
};
document.addEventListener('visibilitychange', () => document.hidden ? video.pause() : video.play().catch(() => {}));
video.play().catch(() => {}); montrer(); boucle(); window.direct = { etat, image, video, montrer, SOLS }; window.pret = true;
