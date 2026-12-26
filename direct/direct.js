// Le sol : la pièce, sa lumière et la personne sont séparées à l'avance par machine/piece.py ; la carte graphique pose un carrelage dessous, en direct.
// La caméra : aucune préparation, chaque image est séparée au vol, avec la couleur que l'on touche. Rien ne quitte l'appareil.
import marche from './media/marche.mp4';
import marcheAv1 from './media/marche.av1.mp4';
import vide from './media/piece.webp';
import lumiere from './media/sol.webp';
import appuis from './media/appuis.json';
import chene from './media/chene.webp';
import marbre from './media/marbre.webp';
import terre from './media/terre.webp';
import enduit from './media/enduit.webp';

const $ = s => document.querySelector(s), RVB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const cv = $('#vue'), g = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
if (!g) { document.body.classList.add('sans'); throw Error('WebGL 2 indisponible'); }

const CODE = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec2 u; out vec4 o; uniform sampler2D t, vide, sol, pose; uniform sampler2DArray pieces; uniform float couches; uniform bool avec; uniform int mode, motif; uniform vec3 A, B, J, cle; uniform vec2 cadre, appui; uniform float taille, tourne, brillant;
vec2 penche=vec2(0); float px=.001;                                                                       // taille d'un pixel sur le sol, en mètres
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
vec2 gx=vec2(0),gy=vec2(0);                                                               // un pas d'image, en mètres sur le sol
vec3 piece(vec2 p,vec2 e,vec2 id,vec2 a,vec2 b){                                          // une vraie pièce, tirée au hasard dans les photos et posée dans l'un ou l'autre sens ; e : sa taille en mètres ; rend l'écart à la couleur moyenne
  vec2 s=vec2(h(id+61.),h(id+67.)); s=mix(vec2(1),vec2(-1),step(.5,s)); return textureGrad(pieces,vec3((p-.5)*s+.5,floor(h(id+53.)*couches*.9999)),a/e*s,b/e*s).rgb*1.5;
}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}

// un point du sol, en mètres -> couleur du carreau ; a : reflet propre à ce carreau (0 dans un joint)
vec4 carreau(vec2 m){
  float T=taille,joint=.0022,biseau=.0035,onde=.25; vec2 id,l,vers=vec2(0); vec3 c=A; float d,var=.035;      // l : place dans le carreau ; d : distance au bord, en mètres ; vers : direction du bord le plus proche ; onde : planéité de la surface
  if(motif==2){                                                                        // bâtons rompus
    float w=T*.32,N=5.; vec2 q=m/w; float r=mod(floor(q.x)-floor(q.y),2.*N); joint=.0009; var=.16;
    if(r<N){l=vec2(mod(q.x-floor(q.y),2.*N),fract(q.y));id=vec2(floor((q.x-floor(q.y))/(2.*N)),floor(q.y));}
    else{l=vec2(mod(q.y-floor(q.x),2.*N)-1.,fract(q.x));id=vec2(floor((q.y-floor(q.x))/(2.*N))+71.,floor(q.x)+37.);}
    d=min(min(l.x,N-l.x),min(l.y,1.-l.y))*w; vers=min(l.x,N-l.x)<min(l.y,1.-l.y)?vec2(sign(l.x-N*.5),0):vec2(0,sign(l.y-.5)); if(r>=N)vers=vers.yx; biseau=.0018; onde=.5; vec2 s=l*w+h(id)*90.;
    float v=fbm(vec2(s.x*3.,s.y*46.)+fbm(s*vec2(4.,14.))*1.6),f=fbm(vec2(s.x*14.,s.y*420.)); c=mix(A,B,.15+.55*smoothstep(.25,.8,v))*(.9+.2*f);
    if(couches>0.){bool t=r>=N; var=.13; c=mix(A,B,.18)*piece(l/vec2(N,1),vec2(N,1)*w,id,t?gx.yx:gx,t?gy.yx:gy);}
  } else if(motif==3){                                                                 // hexagones
    vec2 q=m/T,k=vec2(1.,1.7320508),a=mod(q,k)-k*.5,b=mod(q-k*.5,k)-k*.5,z=dot(a,a)<dot(b,b)?a:b; id=q-z; vers=abs(z.x)>dot(abs(z),k*.5)?vec2(sign(z.x),0):sign(z)*k*.5; z=abs(z); d=(.5-max(dot(z,k*.5),z.x))*T;
    id=floor(id*2.+.5); c=h(id)<.22?B:A; if(couches>0.)c*=piece(.5+(q-floor(q+.5))*.5,vec2(T*2.),id,gx,gy);
  } else {
    vec2 D=vec2(T,motif==5?T*.5:T),q=m/D,bord; if(motif==5)q.x+=.5*mod(floor(q.y),2.); id=floor(q); l=fract(q); bord=min(l,1.-l)*D; d=min(bord.x,bord.y); vers=bord.x<bord.y?vec2(sign(l.x-.5),0):vec2(0,sign(l.y-.5)); vec3 vrai=couches>0.&&motif!=1?piece(l,D,id,gx,gy):vec3(1);
    if(motif==1){bool noir=mod(id.x+id.y,2.)>=1.; c=noir?B:A; if(couches>0.){vrai=piece(vec2(l.x*.5+.5*step(.5,h(id+71.)),l.y),D*vec2(2,1),id,gx,gy); c=noir?B+1.2*max(.985-lum(vrai),0.)*vec3(1,.98,.94):A*vrai;}}      // marbre : veines sombres sur le blanc, claires sur le noir
    if(motif==4){                                                                      // carreau de ciment : arcs, losange, petite croix
      vec2 z=abs(l-.5); float e=.012,arc=length(vec2(.5)-z); var=.05;
      float x=smoothstep(e,-e,abs(arc-.36)-.045); x=max(x,smoothstep(e,-e,arc-.16)); x=max(x,smoothstep(e,-e,abs(z.x+z.y-.27)-.03)); x=max(x,smoothstep(e,-e,max(min(z.x,z.y)-.02,max(z.x,z.y)-.13)));
      c=mix(A,B,x*(.93+.07*fbm(m*60.)))*vrai;
    }
    if(motif==5){                                                                      // marbre
      vec2 p=m*1.5+h(id)*40.; vec2 w=vec2(fbm(p*1.3),fbm(p*1.3+7.)); float v=abs(fbm(p*1.1+w*2.4)-.5),fin=abs(fbm(p*2.7+w*3.)-.5); joint=.0008; var=.02;
      c=mix(A,B,.5*pow(smoothstep(.05,.0,v),1.6)*smoothstep(.3,.7,w.x)+.22*smoothstep(.014,.0,fin)*smoothstep(.4,.7,w.y)+.13*smoothstep(.3,.75,fbm(p*1.7+w))); if(couches>0.)c=A*vrai;
    }
    if(motif==5)biseau=.0015; if(motif==6){float v=fbm(m*26.+h(id)*30.); var=.2;joint=.0016;biseau=.006;onde=.9;c=mix(A,B,.75*h(id+3.)*v+.25*smoothstep(.5,.8,v))*(.92+.22*smoothstep(.0,.012,d)*fbm(m*9.+h(id)*50.)); c+=.05*smoothstep(.004,.001,d);}      // zellige : émail inégal, usé au bord
    if(motif==0&&couches>0.){var=.15;c*=vrai*mix(vec3(1.05,.96,.90),vec3(.95,1.05,1.12),h(id+7.));} else if(motif==0){vec2 p=m+h(id)*20.; var=.1; c*=.80+.34*fbm(p*6.)+.10*fbm(p*40.); c=mix(c,c*vec3(1.08,1.12,1.18),smoothstep(.5,.75,fbm(p*3.+9.))); c*=1.-.14*smoothstep(.72,.85,n(p*260.)); }      // terre cuite : cuisson inégale, grains
  }
  float fin=min(1.,joint/(px*.6)); joint=max(joint,px*.6);                             // un joint plus fin qu'un pixel pâlit au lieu de se couper en pointillés
  float ton=h(id+11.); c*=1.+var*(ton-.5)*2.; c*=.985+.03*n(m*900.);
  float e=1.-fin*(1.-smoothstep(joint*.6,joint*1.5,d)),arrondi=smoothstep(joint+biseau,joint,d)*e*fin; vec2 L=vec2(cos(.35+tourne),sin(.35+tourne));      // L : vers la fenêtre
  c*=1.+dot(vers,L)*arrondi*.45; vec3 creux=J*(.62+.3*smoothstep(-.6,.6,dot(vers,L)));      // le bord du carreau est arrondi : clair côté fenêtre, sombre de l'autre ; le joint est en dessous, à l'ombre
  penche=(vec2(h(id+17.),h(id+29.))-.5)*e+(vec2(n(m*7.),n(m*7.+40.))-.5)*onde+vers*arrondi*6.; return vec4(mix(creux,c,e),e*(.82+.18*h(id+5.))*(.9+.1*n(m*60.)));
}
vec2 plan(vec2 q){                                                                     // point de l'image -> point du sol, en mètres (deux points de fuite relevés sur les plinthes)
  float y=max((q.y-.2222)*.5625,.02),a=.5603+tourne; vec2 s=vec2(q.x-.5,1.1055)/y*.85; return mat2(cos(a),sin(a),-sin(a),cos(a))*s;
}
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec4 lisse(vec2 m,vec2 dx,vec2 dy){vec4 s=vec4(0);vec2 e=vec2(0);px=min(length(dx),length(dy));gx=dx/4.;gy=dy/6.;for(int i=0;i<4;i++)for(int j=0;j<6;j++){vec4 c=carreau(m+dx*((float(i)+.5)/4.-.5)+dy*((float(j)+.5)/6.-.5));s+=vec4(lin(clamp(c.rgb,0.,1.)),c.a);e+=penche;}penche=e/24.;return s/24.;}
vec4 etage(sampler2D s,float n,float i,vec2 q){float b=.6*n/float(textureSize(s,0).y);return texture(s,vec2(q.x,(i+clamp(q.y,b,1.-b))/n));}      // les couches sont empilées dans une seule image
vec3 ecran(vec3 c){return mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));}
float rasant(vec2 q){float y=max((q.y-.2222)*.5625,.01),c=y/sqrt(y*y+1.2222+(q.x-.5)*(q.x-.5));return .04+.96*pow(1.-c,5.);}      // plus on regarde de biais, plus un sol fait miroir (Fresnel)
float miroir(){return .10+.62*smoothstep(.35,1.1,brillant);}
float mur(float x){return max((930.-.1997*x*2560.),(700.+.0866*(x*2560.-1152.)))/1440.;}      // le pied des murs, relevé sur la photo
float meuble(float x){                                                                 // et chaque pied de meuble, relié au suivant
  float P[5]=float[5](.6140,.7580,.8537,.9050,.9521),Y[5]=float[5](.5716,.6074,.5864,.6259,.5963);
  if(x<P[0])return Y[0]; for(int i=0;i<4;i++)if(x<P[i+1])return mix(Y[i],Y[i+1],(x-P[i])/(P[i+1]-P[i])); return Y[4];
}
vec3 reflet(vec2 z,vec2 v,float net){                                                  // miroir : chaque chose retournée autour de son propre appui au sol, d'abord le mur, puis les meubles devant lui
  float y=v.y-mur(z.x),x=clamp(v.x,.002,.56); vec3 r=lin(textureLod(vide,vec2(x,clamp(mur(x)-y,.002,.998)),mix(6.5,1.6+max(y,0.)*9.,net)).rgb); y=v.y-meuble(z.x);
  if(z.x>.57&&y>0.){vec2 w=vec2(min(v.x,.998),clamp(meuble(z.x)-y,.002,.998)),b=smoothstep(vec2(.614,.398),vec2(.622,.408),w)*smoothstep(vec2(.806,.474),vec2(.798,.464),w); vec3 k=textureLod(vide,w,mix(6.5,1.2+y*9.,net)).rgb;r=mix(r,lin(k),max(b.x*b.y,smoothstep(.025,.06,k.r-k.b)));}      // le bois et le tissu sont chauds, le mur est gris ; b : le coussin, blanchi par le soleil
  return r;
}
vec3 doux(vec3 c){return mix(c,.55+.45*(1.-exp(-(c-.55)/.45)),step(.55,c));}          // une forte lumière s'arrondit vers le blanc au lieu de se couper

void main(){
#ifdef SOL
  if(mode==2){vec2 m=(u-.5)*cadre;o=vec4(ecran(lisse(m,dFdx(m),dFdy(m)).rgb),1);return;}      // vignette, vue de dessus
#endif
  vec2 q=.5+(u-.5)*cadre;
#ifndef SOL
  vec3 p=texture(t,q).rgb;
  if(mode==1){                                                                         // caméra : la couleur touchée
    float lk=max(lum(cle),.05); vec3 F=cle/lk,f=F-1.,c=p-lum(p); if(dot(f,f)<1e-3){o=vec4(p,1);return;}      // rien n'est encore touché
 vec2 e=1.5/vec2(textureSize(t,0)); vec3 c2=vec3(0);
    for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){vec3 x=texture(t,q+vec2(i,j)*e).rgb;c2+=(x-lum(x))/9.;} c=mix(c,c2,.8);
    float s=max(dot(c,f)/dot(f,f),0.),acc=dot(c,f)/max(length(c)*length(f),1e-4),m=smoothstep(.8,.93,acc)*smoothstep(.12,.34,s/max(lum(p),.04)); s=min(s,lum(p)*1.15)*m;
    vec3 r=max(p-s*F,0.); r=mix(r,vec3(min(r.r,min(r.g,r.b))),m*.85); r=max(r-f*max(dot(r-lum(r),f),0.)/dot(f,f)*smoothstep(.35,.6,max(acc,dot(c2,f)/max(length(c2)*length(f),1e-4))),0.);      // dans l'ombre et sur les bords aussi, plus aucune trace de la couleur touchée
    float k=s/lk,L=lum(A); k*=pow(max(k,.3),-.4*smoothstep(.3,.7,L));
    o=vec4(min(r+A*k,1.),1);return;
  }
#else
  {                                                                         // le carrelage ne bouge pas : dessiné une fois, à chaque changement ; couleur, et reflet dans la transparence
    vec2 dx=dFdx(q),dy=dFdy(q),W=plan(q); px=min(length(dFdx(W)),length(dFdy(W))); gx=dFdx(W)/4.; gy=dFdy(W)/6.; vec3 s=vec3(0); float R=0.;
    for(int i=0;i<4;i++)for(int j=0;j<6;j++){
      vec2 z=q+dx*((float(i)+.5)/4.-.5)+dy*((float(j)+.5)/6.-.5); vec4 c=carreau(plan(z)); vec2 v=z+penche*vec2(.012,.016); s+=lin(clamp(c.rgb,0.,1.));      // chaque carreau est posé un peu de travers : le reflet se casse d'un carreau à l'autre
      float net=smoothstep(.45,1.,brillant); vec3 r=reflet(z,v,net);
      float mat=texture(sol,vec2(.5+clamp(v.x,.002,.998)*.5,(2.+clamp(v.y,.002,.996)*.5)/2.5)).g,f=rasant(z)*miroir(); vec3 fort=r*(1.+2.2*smoothstep(.72,.95,lum(r)));      // la fenêtre est bien plus lumineuse que le blanc de l'écran
      R+=(.12+.88*c.a)*mix(mat*mat*.42*brillant+lum(fort)*f*.5,lum(fort)*f,net);
    }
    o=vec4(ecran(s/24.),sqrt(min(R/48.,1.)));
  }
#endif
#ifndef SOL
  p=texture(vide,q).rgb; p.g=max(p.g,(p.r+p.b)*.4975); p.b=min(p.b,max(p.r,p.g)*1.006); float m=etage(sol,2.5,1.,q).g;
  vec4 qui=vec4(0); float passe=1.,douce=1.;                                           // personne : tout le soleil passe
  if(avec){qui=vec4(etage(t,4.,0.,q).rgb,etage(t,4.,1.,q).g); passe=etage(t,4.,2.,q).g; douce=etage(t,4.,3.,q).g*1.2;
    float pied=0.; if(m>.002)for(int i=1;i<5;i++)pied+=etage(t,4.,1.,q-vec2(.0012*float(i),.0032*float(i))).g*(1.25-.25*float(i)); pied*=smoothstep(.055,.015,abs(appui.x+appui.y*q.x-q.y)); douce*=1.-.32*pied; passe*=1.-.26*pied;}      // juste sous le pied, la lumière n'entre plus
  if(m>.002){
    vec4 c=texelFetch(pose,ivec2(gl_FragCoord.xy),0); float a=etage(sol,2.5,0.,q).g*passe,d=texture(sol,vec2(q.x*.5,(2.+min(q.y,.997)*.5)/2.5)).g;
    float f=rasant(q)*miroir(); vec3 r=c.a*c.a*2.*mix(1.,douce,.5)*vec3(1.,1.,.98);
    if(avec){ vec4 s=vec4(0); float y=appui.x+appui.y*q.x,loin=q.y-y,e=mix(.016,.0015,smoothstep(.45,1.,brillant))+max(loin,0.)*.05;      // la personne se reflète aussi, retournée autour de ses pieds
      for(int i=-2;i<3;i++)for(int j=-1;j<2;j++){vec2 z=vec2(q.x+float(j)*e*.6,y-loin+float(i)*e); if(z.y>.002&&z.y<y+.004){float k=etage(t,4.,1.,z).g; s+=vec4(lin(etage(t,4.,0.,z).rgb)*k,k);}}
      r=r*(1.-s.a/15.)+s.rgb/15.*f*smoothstep(-.004,.004,loin); }
    vec3 l=lin(c.rgb)*(1.-f)*(d*d*.60*douce+a*vec3(1.12,1.05,.92))+r;    // couleur x (lumière douce + soleil) + reflet, en lumière réelle
    p=mix(p,ecran(doux(l)),m);
  }
  if(qui.a>.002){ // le sol vert avait teinté la personne
    qui.g=mix(max(qui.g,(qui.r+qui.b)*.497),qui.g,smoothstep(.06,.14,qui.r-qui.b)); qui.rgb=mix(qui.rgb,lum(qui.rgb)*mix(vec3(1.20,.95,.74),vec3(1.10,.975,.87),smoothstep(.45,.95,lum(qui.rgb))),.85*smoothstep(.055,.035,appui.x+appui.y*q.x-q.y));      // les tissus sans mauve, les pieds couleur de peau, à clarté égale
    vec3 c=lin(textureLod(pose,vec2(u.x,1.-min(u.y+(max(.64-q.y,0.)+.07)/cadre.y,.98)),6.).rgb); qui.rgb=ecran(doux(lin(qui.rgb)*(1.+smoothstep(.12,.62,q.y)*(.95*c-.24))));
  }
  o=vec4(mix(p,qui.rgb,qui.a),1);
#endif
}`;
const sh = (T, s) => { const x = g.createShader(T); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(x)); return x; };
// deux programmes : poser le carrelage (lourd, à chaque changement), puis afficher (léger, à chaque image)
const [SOL, VUE] = ['#define SOL\n', ''].map(quoi => {
  const P = g.createProgram(); g.attachShader(P, sh(g.VERTEX_SHADER, '#version 300 es\nout vec2 u;void main(){vec2 a=vec2(gl_VertexID==1?3:-1,gl_VertexID==2?3:-1);u=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0,1);}')); g.attachShader(P, sh(g.FRAGMENT_SHADER, CODE.replace('\n', '\n' + quoi)));
  g.linkProgram(P); if (!g.getProgramParameter(P, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(P)); return { P, U: new Proxy({}, { get: (o, k) => o[k] ??= g.getUniformLocation(P, k) }) };
});
let U; const prendre = p => { g.useProgram(p.P); U = p.U; }; for (const p of [SOL, VUE]) { prendre(p); g.uniform1i(U.vide, 1); g.uniform1i(U.sol, 2); g.uniform1i(U.pose, 3); g.uniform1i(U.pieces, 5); }
const charger = (u, reste = 5) => fetch(new URL(u, document.baseURI)).then(r => { if (!r.ok) throw Error(r.status); return r.blob(); }).catch(e => { if (!reste) throw e; return new Promise(r => setTimeout(r, 1200)).then(() => charger(u, reste - 1)); });      // une coupure passagère ne laisse pas la page vide
const texture = (i, image) => {
  g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, g.createTexture()); for (const [a, b] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, a, b);
  const M = g.getParameter(g.MAX_TEXTURE_SIZE); if (image?.height > M) { const c = document.createElement('canvas'); c.height = M; c.width = Math.round(image.width * M / image.height); c.getContext('2d').drawImage(image, 0, 0, c.width, M); image = c; }
  if (image) g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, image);
  if (i === 1) { g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); }      // un reflet flou lit la pièce en plus petit
};
const images = Promise.all([vide, lumiere].map(u => charger(u).then(createImageBitmap)));
texture(3); const POSE = g.getParameter(g.TEXTURE_BINDING_2D), cible = g.createFramebuffer(); texture(0);

// de vraies photos de matières, découpées en pièces par machine/matieres.py ; en attendant qu'elles arrivent, le sol est calculé
const MATIERES = { marbre: { u: marbre, n: 10 }, chene: { u: chene, n: 48 }, terre: { u: terre, n: 30 }, enduit: { u: enduit, n: 16 } }, RIEN = g.createTexture();
g.activeTexture(g.TEXTURE5); g.bindTexture(g.TEXTURE_2D_ARRAY, RIEN); g.texImage3D(g.TEXTURE_2D_ARRAY, 0, g.RGB8, 1, 1, 1, 0, g.RGB, g.UNSIGNED_BYTE, new Uint8Array(4)); g.activeTexture(g.TEXTURE0);
const matiere = M => M.arrive ??= charger(M.u).then(createImageBitmap).then(b => {
  const w = b.width, h = b.height / M.n, c = document.createElement('canvas'), d = c.getContext('2d', { willReadFrequently: true }), T = g.createTexture(), fin = g.getExtension('EXT_texture_filter_anisotropic'); c.width = w; c.height = h;
  g.activeTexture(g.TEXTURE5); g.bindTexture(g.TEXTURE_2D_ARRAY, T); g.texStorage3D(g.TEXTURE_2D_ARRAY, 1 + Math.floor(Math.log2(Math.max(w, h))), g.RGB8, w, h, M.n);
  for (let i = 0; i < M.n; i++) { d.drawImage(b, 0, -i * h); g.texSubImage3D(g.TEXTURE_2D_ARRAY, 0, 0, 0, i, w, h, 1, g.RGB, g.UNSIGNED_BYTE, c); }
  for (const [a, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR]]) g.texParameteri(g.TEXTURE_2D_ARRAY, a, v); if (fin) g.texParameteri(g.TEXTURE_2D_ARRAY, fin.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  g.generateMipmap(g.TEXTURE_2D_ARRAY); g.activeTexture(g.TEXTURE0); M.T = T; b.close(); SOLS.forEach((s, i) => MATIERES[s[7]] === M && vignette(i));
}).catch(() => { M.arrive = null; });

// nom, motif, taille du carreau (m), couleurs A et B, joint, brillant
const SOLS = [
  ['Damier', 1, .4, '#ece9e2', '#2b2c2f', '#8d8b86', .95, 'marbre'], ['Bâtons rompus', 2, .3, '#c08d5a', '#8a5a34', '#3a2616', .55, 'chene'], ['Ciment', 4, .24, '#e9e3d6', '#2f5a78', '#bdb6a8', .74, 'enduit'],
  ['Marbre', 5, .8, '#f1efec', '#8a8d92', '#cfcdc9', 1.15, 'marbre'], ['Hexagones', 3, .2, '#e8e4dc', '#b5553a', '#a9a59c', .88, 'enduit'], ['Zellige', 6, .12, '#1f6f78', '#0f3f52', '#c9c4b8', 1.1], ['Terre cuite', 0, .3, '#b56a49', '#b56a49', '#cbbba4', .4, 'terre'],
];
const TEINTES = ['#ece9e2', '#c9b08a', '#b8643f', '#7d2b2f', '#2f5a78', '#1f6f78', '#77806a', '#2b2c2f'];
const etat = { sol: 0, taille: 1, tourne: 0, A: null, camera: false, cle: null, teinte: '#7d2b2f' };
const poser = (mode, s = SOLS[etat.sol], A) => {
  g.uniform1i(U.mode, mode); g.uniform1i(U.motif, s[1]); g.uniform1f(U.taille, s[2] * (mode === 2 ? 1 : etat.taille)); g.uniform1f(U.tourne, mode === 2 ? 0 : etat.tourne); g.uniform3fv(U.A, RVB(A || s[3])); g.uniform3fv(U.B, RVB(s[4])); g.uniform3fv(U.J, RVB(s[5])); g.uniform1f(U.brillant, s[6]);
  const M = MATIERES[s[7]]; g.activeTexture(g.TEXTURE5); g.bindTexture(g.TEXTURE_2D_ARRAY, M?.T || RIEN); g.activeTexture(g.TEXTURE0); g.uniform1f(U.couches, M?.T ? M.n : 0);
};
const tracer = (w, h) => { g.viewport(0, cv.height - h, w, h); g.drawArrays(g.TRIANGLES, 0, 3); };

const film = !navigator.userAgent.includes('Firefox') && document.createElement('video').canPlayType('video/mp4; codecs="av01.0.12M.10"') === 'probably' ? marcheAv1 : marche;      // Firefox convertit l'AV1 en 10 bits deux fois plus lentement
const video = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true }), camera = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
const lancer = () => { if (video.paused && !document.hidden) video.play().catch(() => {}); };      // Safari refuse avant que la vidéo soit prête, et un téléphone en économie d'énergie attend un toucher
video.preload = 'auto'; video.addEventListener('canplay', lancer, { once: true }); for (const e of ['touchend', 'click']) addEventListener(e, lancer);
let essais = 5; video.onerror = () => { if (essais--) setTimeout(() => { video.load(); lancer(); }, 1200); };
let prete = -1, voir = [1, 1], posee, dessine, vue = null;      // vue : l'instant de la dernière image arrivée ; l'envoyer une seule fois évite la moitié du travail
const guetter = () => video.requestVideoFrameCallback?.((_, m) => { vue = m.mediaTime; guetter(); }); guetter();
const image = (v = etat.camera ? camera : video) => { const la = v.readyState === undefined || v.readyState > 1;      // la vidéo n'est pas encore là : la pièce est vide, mais le sol se choisit déjà
     // v : le film de présentation donne ses propres images
  const r = Math.min(devicePixelRatio, 2) * Math.min(1, 1600 / innerWidth), w = Math.round(cv.clientWidth * r), h = Math.round(cv.clientHeight * r); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const f = (w / h) / (etat.camera && la ? v.videoWidth / v.videoHeight : 16 / 9); voir = [Math.min(1, f), Math.min(1, 1 / f)];
  const t = v === video && !v.paused && vue !== null ? vue : v.currentTime; if (la && prete !== t) { prete = t; g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, v); } prendre(VUE); g.uniform1i(U.avec, la); if (!etat.camera && la) g.uniform2fv(U.appui, appuis[Math.round(v.image ?? t * 24) % appuis.length]);
  g.uniform2fv(U.cadre, voir); const cle = [w, h, etat.sol, etat.taille, etat.tourne, etat.A, !!MATIERES[SOLS[etat.sol][7]]?.T].join();
  const tout = [cle, etat.camera, etat.cle, etat.teinte, la, t].join(); if (tout === dessine && (v === video || v === camera)) return; dessine = tout;      // rien n'a changé : rien à refaire
  if (!etat.camera && cle !== posee) {
    posee = cle; prendre(SOL); g.uniform2fv(U.cadre, voir); g.activeTexture(g.TEXTURE4); g.bindTexture(g.TEXTURE_2D, POSE); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null); g.bindTexture(g.TEXTURE_2D, null); g.activeTexture(g.TEXTURE3); g.bindTexture(g.TEXTURE_2D, null);
    g.bindFramebuffer(g.FRAMEBUFFER, cible); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, POSE, 0); poser(3, SOLS[etat.sol], etat.A); g.viewport(0, 0, w, h); g.enable(g.SCISSOR_TEST);
    for (let y = 0; y < h; y += 48) { g.scissor(0, y, w, 48); g.drawArrays(g.TRIANGLES, 0, 3); g.flush(); }      // par bandes : un seul grand dessin bloque une carte graphique modeste
    g.disable(g.SCISSOR_TEST); g.bindFramebuffer(g.FRAMEBUFFER, null); g.activeTexture(g.TEXTURE3); g.bindTexture(g.TEXTURE_2D, POSE); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.activeTexture(g.TEXTURE0); prendre(VUE);
  }
  poser(etat.camera ? 1 : 0, SOLS[etat.sol], etat.camera ? etat.teinte : etat.A); g.uniform3fv(U.cle, etat.cle || [.5, .5, .5]); tracer(w, h);
};
const boucle = () => { image(); requestAnimationFrame(boucle); };

// ---------- commandes ----------
const montrer = () => { document.body.classList.toggle('camera', etat.camera); $('#sols').querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', i === etat.sol)); $('#teintes').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.value === (etat.camera ? etat.teinte : etat.A || SOLS[etat.sol][3]))); $('#aide').textContent = !etat.camera ? '' : etat.cle ? 'Choisis une couleur, ou touche autre chose.' : 'Touche un objet de couleur vive.'; };
const vignette = i => { const s = SOLS[i], c = $('#sols').children[i].firstChild, [w, h] = [cv.width, cv.height]; cv.width = cv.height = 128; dessine = null; prendre(SOL); poser(2, s); g.uniform2f(U.cadre, s[2] * 3.2, s[2] * 3.2); tracer(128, 128); c.getContext('2d').drawImage(cv, 0, 0); cv.width = w; cv.height = h; };
SOLS.forEach((s, i) => { const b = document.createElement('button'), c = document.createElement('canvas'); c.width = c.height = 128; b.append(c, s[0]); b.onclick = () => { etat.sol = i; etat.A = null; if (s[7]) matiere(MATIERES[s[7]]); montrer(); }; $('#sols').append(b); vignette(i); });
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
document.addEventListener('visibilitychange', () => document.hidden ? video.pause() : lancer());
montrer();      // les boutons d'abord, puis la pièce, puis la vidéo : chacun a toute la connexion pour lui
for (const [i, b] of (await images).entries()) texture(i + 1, b); g.activeTexture(g.TEXTURE0); video.src = new URL(film, document.baseURI).href;
lancer(); boucle(); const pretes = (async () => { for (const M of Object.values(MATIERES)) await matiere(M); })();      // l'une après l'autre, sans gêner la vidéo
window.direct = { etat, image, video, montrer, SOLS, pretes, manque: () => Object.values(MATIERES).filter(M => !M.T).length }; window.pret = true;
