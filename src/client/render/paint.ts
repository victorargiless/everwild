import * as THREE from 'three'
import { N } from '../../shared/terrain'

/** Uniforms de todo el mundo: una hora, un viento, una paleta. */
export const U = {
  uTime: { value: 0 }, uNight: { value: 0 }, uWind: { value: 0.5 }, uFire: { value: 0 }, uFaro: { value: 0 }, uLit: { value: 0 }, uCave: { value: 0 }, uLand: { value: 0 }, uReal: { value: 0 }, uMat: { value: null as THREE.DataArrayTexture | null }, uNor: { value: null as THREE.DataArrayTexture | null }, uHit: { value: new THREE.Vector4(0, 0, -9, 0) },
  uSunDir: { value: new THREE.Vector3(-0.449, 0.8, 0.4) }, uAmbUp: { value: new THREE.Color() }, uAmbL: { value: new THREE.Color() }, uAmbR: { value: new THREE.Color() }, uMistC: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() },
  /** Hacia dónde mira la cámara. */
  uRight: { value: new THREE.Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2) }, uUp: { value: new THREE.Vector3(-0.4108, 0.8139, -0.4108) }, uBack: { value: new THREE.Vector3(0.5755, 0.581, 0.5755) }, uTurn: { value: new THREE.Vector2(1, 0) },
  uCells: { value: null as THREE.DataTexture | null },
  /** Despertar (x, z, radio, fuerza) y Mirada. */
  uWake: { value: new THREE.Vector4() }, uSense: { value: new THREE.Vector4() },
  uFeet: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, -99, 0)) },
}

/** Qué es cada superficie. Lo lee el pincel del sombreador. */
export const K = { suelo: 0, muro: 1, roca: 2, liso: 3, madera: 4, prado: 5, fleco: 6, ventana: 7, paja: 8, agua: 9, toldo: 10, persona: 11, brillo: 12, marca: 13, corteza: 17, pino: 18 } as const

const NOISE = /* glsl */ `
float h1(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return vn(p)*.55+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.15; }
vec3 s(float r,float g,float b){ return pow(vec3(r,g,b)/255.,vec3(2.2)); }
`
const BRUSH = /* glsl */ `
uniform sampler2D uCells; uniform highp sampler2DArray uMat,uNor; uniform float uTime,uNight,uFire,uFaro,uLit,uCave; uniform vec4 uWake,uSense; uniform vec3 uAmbUp,uAmbL,uAmbR,uMistC,uSunCol; uniform vec3 uFeet[4],uBack; uniform vec2 uTurn;
varying vec3 vWP,vWN,vLP; varying vec2 vQ; varying float vK; varying float vTop;
vec4 cell(vec2 p){ return texelFetch(uCells,ivec2(mod(floor(p),${N}.)),0); }
float wakeAt(vec2 p){ return uWake.w*smoothstep(uWake.z,uWake.z-5.,distance(p,uWake.xy)); }
/* Cuánta hierba hay aquí: se mezcla con las celdas vecinas de la misma altura. */
float grassAt(vec2 p,float h){ vec2 q=p-.5,f=fract(q); f=smoothstep(.0,1.,f); float a=0.; for(int j=0;j<2;j++)for(int i=0;i<2;i++){ vec4 c=cell(floor(q)+vec2(i,j)+.5); float g=abs(c.g-h)<.3?(c.r>5.5?0.:c.r>4.5?.6:step(abs(c.r-2.),.1)):.5; a+=g*(i==0?1.-f.x:f.x)*(j==0?1.-f.y:f.y); } return a; }
/* La Cumbre Blanca es nieve; el Bosque Hondo, algo más oscuro. */
vec2 edge(vec2 p){ return p+(vec2(vn(p*.8),vn(p*.8+7.))-.5)*3.; }
float snowAt(vec2 p){ return step(.5,cell(edge(p)).b); }
float landAt(vec2 p,float k){ return step(abs(cell(edge(p)).a-k),.1); }
float fallAt(vec2 p){ return landAt(p,2.); }
float woodAt(vec2 p){ return max(smoothstep(66.,84.,p.x)*step(36.,p.y),step(88.,p.x)); }
/* Sombras de nubes que cruzan el suelo, y ráfagas que peinan la hierba. */
float vCave(vec2 p){ return step(p.x,-300.); }
float cloudAt(vec2 p){ vec2 q=p*.021+vec2(uTime*.011,-uTime*.007); return mix(1.,smoothstep(.36,.52,fb(q)+(vn(p*.9)-.5)*.03)*.36+.64,(1.-uNight)*(1.-uCave)); }
float gust(vec2 p){ return smoothstep(.6,.78,vn(p*vec2(.16,.3)+vec2(uTime*.42,uTime*.2)))*(1.-uCave); }
vec3 meadow0(vec2 p){
  if(snowAt(p)>.5){ float v=fb(p*.7)*.7+vn(p*7.)*.3; vec3 q=mix(s(184.,204.,232.),s(214.,226.,240.),smoothstep(.4,.46,v)); return mix(q,s(232.,238.,244.),smoothstep(.58,.62,v)); }
  float a=fb(p*.55), b=vn(p*3.6), c=vn(p*9.+2.), d=vn(p*vec2(17.,15.));
  float t=a*.55+b*.25+c*.2+d*.16-.08; vec3 k=mix(s(112.,136.,56.),s(146.,164.,62.),smoothstep(.36,.42,t)); k=mix(k,s(170.,182.,72.),smoothstep(.5,.55,t)); k=mix(k,s(198.,204.,98.),smoothstep(.66,.69,t));
  k=mix(k,s(86.,114.,52.),smoothstep(.3,.26,t)); return mix(k,k*vec3(.95,1.05,.88),wakeAt(p))*mix(vec3(1.),vec3(.8,.95,.82),woodAt(p))*mix(vec3(1.),vec3(1.5,.98,.62),fallAt(p)) ; }
vec3 meadow(vec2 p){ float L=floor(cell(edge(p)).a+.5); vec3 k=meadow0(p); if(L<2.5) return k; float a=fb(p*.55),b=vn(p*6.);
  if(L<3.5) return k*vec3(1.22,1.12,.82)+vec3(.02,.02,0.)*step(.66,a); if(L<4.5) return k*vec3(.72,1.02,.86);
  if(L<5.5){ float t=a*.7+b*.3; vec3 q=mix(s(206.,124.,78.),s(226.,150.,98.),smoothstep(.4,.45,t)); q=mix(q,s(238.,174.,118.),smoothstep(.56,.6,t)); return mix(q,s(178.,98.,64.),smoothstep(.31,.27,t)); }
  vec3 q=mix(s(70.,96.,112.),s(86.,116.,126.),smoothstep(.4,.45,a*.7+b*.3)); q=mix(q,s(112.,98.,146.),smoothstep(.54,.58,a)); return mix(q,s(94.,160.,146.),step(.86,b)); }
/* Sillería irregular. e: distancia a la junta; id: piedra; l: posición dentro (0..1). */
void ashlar(vec2 p,float w,float rh,out float e,out vec2 id,out vec2 l){
  float r=floor(p.y/rh), y=p.y/rh-r, x=p.x/w+h1(r*7.3+3.)*5.; float c=floor(x), f=x-c, j0=(h2(vec2(c,r))-.5)*.44, j1=(h2(vec2(c+1.,r))-.5)*.44;
  if(f<j0){ c-=1.; f+=1.; j1=j0; j0=(h2(vec2(c,r))-.5)*.44; } else if(f>1.+j1){ c+=1.; f-=1.; j0=j1; j1=(h2(vec2(c+1.,r))-.5)*.44; }
  float a=(f-j0)*w, b=(1.+j1-f)*w, d=y*rh, u=(1.-y)*rh; id=vec2(c,r); float k=h2(id+11.);
  if(k>.74){ float m=rh*(.4+k*.2-.1); if(d<m){ u=m-d; id.y+=.37; } else d-=m; } else if(k<.16){ float m=(a+b)*(.35+k*1.6); if(a<m){ b=m-a; id.x+=.41; } else a-=m; }
  l=vec2(a/(a+b),d/(d+u)); vec2 q=vec2(min(a,b),min(d,u)); float R=.13; e=q.x<R&&q.y<R? R-length(R-q) : min(q.x,q.y); }
vec3 terracotta(float k){ vec3 c=mix(s(188.,106.,72.),s(206.,122.,82.),smoothstep(.3,.5,k)); c=mix(c,s(172.,92.,63.),smoothstep(.72,.8,k)); return mix(c,s(214.,138.,96.),smoothstep(.9,.93,k)); }
float nick(vec2 p,float n){ vec2 i=floor(p),f=fract(p); float k=h2(i+n); vec2 a=vec2(.2+.6*h2(i+n+1.),.2+.6*h2(i+n+2.)); vec2 d=f-a; bool v=k>.93; return k>.86 ? step(abs(v?d.y:d.x),.2)*step(abs(v?d.x:d.y)+abs(v?d.y:d.x)*.35,.06) : 0.; }
vec3 wallPaint(vec2 p,vec3 wp,float top){
  float e; vec2 id,l; ashlar(p+vec2(0.,vn(p*.8)*.03),1.75,1.,e,id,l); float k=h2(id+5.); vec3 c=terracotta(k)*(.92+.16*h2(id+9.));
  float g=fb(p*1.6+id*3.); c*=mix(.86,1.08,smoothstep(.36,.62,g+l.y*.25)); c*=.965+.07*step(.5,vn(p*13.));
  c=mix(c,s(230.,150.,112.),smoothstep(.115,.075,e)*step(.05,e)*step(.55,l.y)*.6); c*=1.-.24*smoothstep(.13,.05,e)*step(l.y,.45);
  c=mix(c,s(96.,40.,34.),smoothstep(.058,.034,e)*.92); c=mix(c,s(112.,50.,40.),nick(p*vec2(1.7,2.),1.)*.75);
  float dep=top-wp.y; c*=mix(1.,.62,smoothstep(.5,9.,dep)); c=mix(c,c*vec3(.86,.8,.98),smoothstep(1.,10.,dep)*.6);
  float ms=smoothstep(.62,.7,vn(p*.9+4.)+vn(p*6.)*.22-smoothstep(0.,2.2,dep)*.5); return mix(c,s(116.,128.,54.)*(.8+.4*step(.5,vn(p*11.))),ms*.9); }
vec3 pavePaint(vec2 p,float h,out float gr){
  float e; vec2 id,l; ashlar(p+vec2(vn(p*.7),vn(p*.7+5.))*.05,1.5,1.5,e,id,l); float k=h2(id+2.); vec3 c=mix(s(208.,124.,88.),s(220.,140.,102.),smoothstep(.4,.6,k)); c=mix(c,s(196.,110.,78.),smoothstep(.78,.82,k));
  c*=mix(.93,1.05,smoothstep(.38,.6,fb(p*1.9+id))); c*=.975+.05*step(.55,vn(p*12.)); c=mix(c,s(236.,160.,126.),smoothstep(.1,.07,e)*step(.045,e)*step(l.x+l.y,.9)*.5);
  c=mix(c,s(142.,68.,54.),smoothstep(.05,.028,e)*.85); c=mix(c,s(150.,76.,60.),nick(p*vec2(1.3,1.5),4.)*.7);
  float t=vn(p*1.15+9.); float tuft=smoothstep(.71,.74,t+vn(p*8.)*.12-min(e,.3)*.75); gr=tuft; return mix(c,meadow(p),tuft); }

/* ───── Realista: materiales fotografiados. B: inclinación de la superficie que da el relieve. ───── */
vec3 M(float l,vec2 u){ return texture(uMat,vec3(u,l)).rgb; }
vec2 Nr(float l,vec2 u){ return texture(uNor,vec3(u,l)).xy*2.-1.; }
void realGround(vec2 p,out vec3 c,out vec2 B){
  float L=floor(cell(edge(p)).a+.5), sn=snowAt(p), big=fb(p*.055), m=smoothstep(.38,.62,fb(p*.17+3.)), d=smoothstep(.6,.74,fb(p*.33+9.)+(vn(p*5.)-.5)*.12); vec2 q=mat2(.8,.6,-.6,.8)*p;
  vec3 g1=M(0.,p*.29)*.55+M(0.,q*.17)*.45, g2=M(1.,q*.21); B=mix(Nr(0.,p*.29),Nr(1.,q*.21)*mat2(.8,-.6,.6,.8),m); c=mix(g1*vec3(2.5,2.7,2.),g2*vec3(2.1,2.1,1.7),m*.75);
  c=mix(c,M(2.,p*.27)*vec3(1.75,1.6,1.4),d*.75); B=mix(B,Nr(2.,p*.27),d*.75); c*=.72+.62*big;
  if(L>1.5&&L<2.5){ float k=smoothstep(.34,.56,fb(p*.24+1.)+(vn(p*4.)-.5)*.2); c=mix(c*vec3(1.35,1.,.6),M(3.,p*.3)*vec3(2.7,2.1,1.6),.25+k*.7); B=mix(B,Nr(3.,p*.3),.3+k*.6); }
  else if(L>2.5&&L<3.5) c=c*vec3(1.35,1.25,.95);
  else if(L>3.5&&L<4.5){ c=mix(c,g2*vec3(2.1,2.5,1.8),.5); }
  else if(L>4.5&&L<5.5){ float k=smoothstep(.45,.68,fb(p*.4+5.)); c=mix(M(2.,p*.23)*vec3(3.1,1.9,1.15),M(6.,q*.3)*vec3(2.1,1.35,.9),k*.65)*(.75+.5*big); B=mix(Nr(2.,p*.23),Nr(6.,q*.3),k*.65)*1.2; }
  else if(L>5.5){ c=mix(g2*vec3(1.3,1.7,2.3),M(3.,p*.3)*vec3(1.5,1.2,2.2),m*.6); }
  if(sn>.5){ float k=fb(p*.5)*.6+vn(p*7.)*.12; c=mix(vec3(.66,.74,.88),vec3(.86,.89,.95),smoothstep(.25,.5,k)); c=mix(c,M(6.,p*.3)*1.6,smoothstep(.62,.74,fb(p*.42+2.))*.55); B=vec2(vn(p*2.2)-.5,vn(p*2.2+9.)-.5)*.8+Nr(6.,p*.3)*.12; } }
/* Losas y sillares de piedra de verdad, con junta y canto gastado. */
void realStone(vec2 p,float w,float h,vec3 tint,out vec3 c,out vec2 B,out float e){ vec2 id,l; ashlar(p+vec2(vn(p*1.1),vn(p*1.1+5.))*.07,w,h,e,id,l); vec2 o=vec2(h2(id+1.),h2(id+2.))*7.; float k=h2(id+5.); c=mix(M(5.,p*.36+o),M(4.,p*.31+o.yx),step(.5,k))*tint*(1.9+.7*h2(id+9.)); B=mix(Nr(5.,p*.36+o),Nr(4.,p*.31+o.yx),step(.5,k)); float j=smoothstep(.1,.02,e); B+=(l-.5)*smoothstep(.16,.03,e)*2.2; c=mix(c,M(2.,p*.4)*.75,j*.9); c*=1.-.35*smoothstep(.2,.06,e); }
`

/** El mismo mundo con colores lisos: para equipos que no pueden con el dibujo completo. */
export const LOOK = { plain: false }
const FLAT = /* glsl */ `vec3 em=vec3(0.),pn=normalize(vWN); { int k=int(vK+.5); vec3 c=vColor.rgb,n=vWN; vec4 q=cell(vWP.xz); float L=floor(q.a+.5),t=h2(floor(vWP.xz*3.)),dep=vTop-vWP.y; vec2 w=abs(n.x)>abs(n.z)?vec2(-vWP.z,vWP.y):vec2(vWP.x,vWP.y);
        vec3 G=q.b>.5?s(218.,228.,240.):L<1.5?s(150.,166.,66.):L<2.5?s(206.,156.,58.):L<3.5?s(186.,180.,78.):L<4.5?s(108.,158.,62.):L<5.5?s(224.,146.,94.):s(84.,112.,122.); G*=.9+.16*t;
        vec2 f=fract(vWP.xz/1.5); vec3 P=mix(s(212.,130.,92.),s(150.,76.,58.),step(min(f.x,f.y),.05))*(.95+.08*t);
        if(k==0) c=q.r>6.5?s(30.,28.,42.):q.r>5.5?s(110.,110.,128.)*(.92+.14*t):q.r>4.5?mix(P,G,.6):abs(q.r-3.)<.1?s(170.,122.,82.)*(.75+.25*step(.12,fract(vWP.x*3.6))):abs(q.r-2.)<.1?G:P;
        else if(k==1){ float r=floor(w.y); vec2 b=vec2(fract(w.x/1.75+r*.5),fract(w.y)); c*=n.y>.6?P:s(198.,116.,80.)*(1.-.35*step(min(b.x*1.75,b.y),.06))*mix(1.,.62,clamp(dep/9.,0.,1.)); }
        else if(k==2) c*=s(204.,122.,84.)*(.94+.1*h1(floor(vWP.y*2.)))*mix(1.,.66,clamp((dep-3.)/13.,0.,1.));
        else if(k==5) c=G; else if(k==6){ if(dep>.26+.16*h1(floor((vWP.x+vWP.z)*5.))) discard; c=G*.86; }
        else if(k==9) c=s(48.,140.,156.)*(.94+.1*h2(floor(vWP.xz*2.+vec2(uTime*.5,0.))));
        else if(k==7) em=vec3(1.9,.95,.32)*uNight*uLit; else if(k==12) em=c*(.12+uLit*(.23+uNight*1.5)); else if(k==14) em=c*(.4+uNight*1.3); else if(k==15) em=vec3(1.7,1.,.42)*uNight; else if(k==16) em=c*uFaro*(1.1+uNight*2.2);
        else if(k==13){ float a=step(length(vQ-vec2(0.,1.95)),.24); a=max(a,step(abs(vQ.x),.04)*step(vQ.y,1.72)*step(.35,vQ.y)); c=s(170.,104.,78.); em=vec3(2.6,1.1,.2)*a*(uFaro+.05+uNight*.15); }
        diffuseColor.rgb=c; }`

/** Todos los materiales del juego, para volver a compilarlos al cambiar de aspecto. */
const MATS = new Set<THREE.Material>()
export const restyle = () => { for (const m of MATS) m.needsUpdate = true }
export interface PaintOpts { sprite?: THREE.Texture; skin?: boolean; side?: THREE.Side }
/** El único material opaco del juego. Guarda además normal y clase para dibujar el contorno. */
export function paint(o: PaintOpts = {}): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: o.side ?? THREE.FrontSide, ...(o.sprite ? { map: o.sprite, alphaTest: 0.5 } : {}) })
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U); const style = `#define uReal ${U.uReal.value > 0.5 ? '1.' : '0.'}\n`
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute float aK,aT; uniform vec4 uHit; varying vec3 vWP,vWN,vLP; varying vec2 vQ; varying float vK,vTop; uniform float uTime,uWind; uniform vec3 uFeet[4]; ${o.sprite ? 'attribute vec2 aS; uniform vec3 uRight,uUp;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vLP=position; vK=aK; vQ=uv; ${o.sprite ? 'if(position.y>-90.) transformed+=(uRight*aS.x+uUp*aS.y)*mat3(modelMatrix)-vec3(.70711,0.,-.70711)*aS.x-vec3(-.41086,.81388,-.41086)*aS.y;' : ''} { vec3 q=(modelMatrix*vec4(position,1.)).xyz; float h=uTime-uHit.z; if(h<.5&&distance(q.xz,uHit.xy)<uHit.w){ float k=sin(h*42.)*exp(-h*8.)*.07; transformed.xz+=vec2(k,-k)*clamp(position.y,0.,3.)*.5; } } ${o.sprite ? `{ float w=aT; vec3 q=position; float g=sin(uTime*1.3+q.x*.35+q.z*.3)*.6+sin(uTime*2.7+q.x*1.1)*.25; transformed.xz+=vec2(.09,-.06)*w*g*(.5+uWind); if(aK>.5) for(int i=0;i<4;i++){ vec2 d=q.xz-uFeet[i].xz; float r=length(d); transformed.xz+=normalize(d+.001)*w*.35*smoothstep(.75,.1,r)*step(abs(q.y-uFeet[i].y),1.2); } }` : ''}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n vWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=normalize(mat3(modelMatrix)*objectNormal); vTop=aT;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      layout(location=1) out highp vec4 gInfo; ${NOISE}${BRUSH}`)
      .replace('#include <map_fragment>', o.sprite ? `{ vec4 t=texture2D(map,vMapUv); float al=1.; if(uReal>.5){ al=clamp((t.a-.4)/max(fwidth(t.a),.001)+.5,0.,1.); if(al<.05) discard; } else if(t.a<.5) discard; diffuseColor=vec4(pow(t.rgb,vec3(2.2)),al); }` : '')
      .replace('#include <color_fragment>', LOOK.plain ? (o.sprite ? 'vec3 pn=normalize(vWN); diffuseColor.rgb*=vColor.rgb;' : FLAT) : o.sprite ? `vec3 pn=normalize(vWN); if(uReal>.5&&vK<1.5){ vec3 vc=vColor.rgb/max(max(vColor.r,vColor.g),max(vColor.b,.001)); float gl=dot(diffuseColor.rgb,vec3(.3,.59,.11)); diffuseColor.rgb=mix(vec3(gl),diffuseColor.rgb,.86)*mix(vec3(1.),vc,.3)*(1.22+.7*(fb(vWP.xz*.3)-.5)); if(vK>.5) diffuseColor.rgb*=mix(.5,1.12,smoothstep(0.,.75,fract(vMapUv.y*6.))); } else diffuseColor.rgb*=vColor.rgb*mix(1.,1.25,uReal); if(vK<1.5) diffuseColor.rgb*=1.+.16*gust(vWP.xz); diffuseColor.rgb*=mix(vec3(1.),vec3(.95,1.05,.88),wakeAt(vWP.xz)*step(vK,1.5)); if(vK>1.5&&vK<2.5){ vec2 id=floor(vWP.xz*1.4); float tw=pow(max(0.,sin(uTime*1.15+h2(id)*6.283)),40.); diffuseColor.rgb*=mix(1.16,.8,uReal); diffuseColor.rgb+=vec3(.5,.4,.2)*tw*smoothstep(.1,.5,diffuseColor.g+diffuseColor.r); } if(vK<1.5){ float sn=snowAt(vWP.xz); diffuseColor.rgb*=mix(vec3(1.),vec3(.82,.96,.84),woodAt(vWP.xz)); if(vWP.y-cell(vWP.xz).g<.9) diffuseColor.rgb*=mix(vec3(1.),vec3(1.4,.95,.6),fallAt(vWP.xz)); { float L=floor(cell(edge(vWP.xz)).a+.5); if(vWP.y-cell(vWP.xz).g<.9){ if(abs(L-5.)<.1) diffuseColor.rgb*=vec3(1.7,1.05,.62); if(abs(L-6.)<.1) diffuseColor.rgb*=vec3(.7,.85,1.75); if(abs(L-3.)<.1) diffuseColor.rgb*=vec3(1.12,1.05,.8); } } diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.84,.94)*(.35+1.3*dot(diffuseColor.rgb,vec3(.4,.5,.1))),sn*(.35+.4*step(.45,vn(vWP.xz*3.+vWP.y*4.)))); }` : `
      vec3 em=vec3(0.); float wat=0.; vec3 pn=normalize(vWN); { int k=int(vK+.5); vec3 c=vColor.rgb; vec3 n=vWN; vec2 w=abs(n.x)>abs(n.z)?vec2(-vWP.z,vWP.y):vec2(vWP.x,vWP.y);
        if(uReal>.5&&(k<3||k==4||k==5||k==6||k==9||k==17||k==18)){ vec3 G=normalize(vWN); vec2 B=vec2(0.); float dep=vTop-vWP.y;
          if(k==0||k==5||(k==6)){ vec2 p=vWP.xz; vec4 q=cell(p); if(k==6){ float a=dot(p,vec2(1.))+vWN.x*3.; float len=.12+.55*vn(vec2(a*1.4,3.))*vn(vec2(a*3.1,3.))*1.5+.25*vn(vec2(a*19.,1.)); if(dep>len) discard; }
            if(k==0&&abs(q.r-3.)<.1){ float a=floor(p.x*3.2); c=M(7.,vec2(p.x*1.6+a*.37,p.y*.33+h1(a)*3.))*vec3(2.9,2.1,1.5)*(.8+.35*h1(a+floor(p.y)*7.)); B=Nr(7.,vec2(p.x*1.6+a*.37,p.y*.33))*.7; c*=1.-.6*smoothstep(.1,.03,abs(fract(p.x*3.2)-.02)); }
            else if(k==0&&q.r>5.5){ c=mix(M(5.,p*.3),M(4.,p*.26),smoothstep(.4,.6,fb(p*.3)))*vec3(1.5,1.55,1.8); B=Nr(5.,p*.3)*1.2; float w=smoothstep(.6,.75,fb(p*.5+4.)); c=mix(c,M(1.,p*.3)*1.2,w*.4); if(q.r>6.5) c=vec3(.012,.011,.02); }
            else { realGround(p,c,B); if(k==0&&(abs(q.r-1.)<.1||(q.r>4.5&&q.r<5.5))){ vec3 s0; vec2 b0; float e; realStone(p,1.5,1.5,vec3(1.18,.98,.8),s0,b0,e); float g=grassAt(p,q.g)*(q.r>4.5?1.:.8)+(fb(p*1.9)-.5)*.9; if(q.r>4.5) g+=.1; float gr=smoothstep(.42,.6,g+smoothstep(.12,.02,e)*.35); if(snowAt(p)>.5) gr=max(gr,smoothstep(.4,.55,fb(p*.7))); c=mix(s0,c,gr); B=mix(b0,B,gr); } }
            if(k==0){ float ao=0.; for(int i=1;i<5;i++){ float d=float(i)*.2; if(cell(p-vec2(d,0.)).g>q.g+.7) ao=max(ao,1.-d*1.1); if(cell(p-vec2(0.,d)).g>q.g+.7) ao=max(ao,1.-d*1.1); } c*=1.-ao*.45; }
            c*=1.+.1*gust(p); pn=normalize(G+vec3(B.x,0.,-B.y)*.75); }
          else if(k==1){ if(n.y>.6){ float e; realStone(vWP.xz,1.5,1.5,vec3(1.18,.98,.8),c,B,e); pn=normalize(G+vec3(B.x,0.,-B.y)*.7); } else { float e; realStone(w,1.7,1.,vec3(1.2,.96,.76),c,B,e); float ms=smoothstep(.55,.75,fb(w*.8+4.)-smoothstep(0.,3.,dep)*.35+.12); c=mix(c,M(1.,w*.4)*1.7,ms*.8); c*=mix(1.,.6,smoothstep(.5,9.,dep)); vec3 T=normalize(vec3(-G.z,0.,G.x)); pn=normalize(G+(-T*B.x+vec3(0.,B.y,0.))*.8); } c*=vColor.rgb; }
          else if(k==2){ vec3 bw=pow(abs(G),vec3(3.)); bw/=bw.x+bw.y+bw.z; vec2 ux=vWP.zy*vec2(.24,.2),uz=vWP.xy*vec2(.24,.2),uy=vWP.xz*.3; c=M(4.,ux)*bw.x+M(4.,uz)*bw.z+M(5.,uy)*bw.y; vec2 nx=Nr(4.,ux),nz=Nr(4.,uz),ny=Nr(5.,uy); float b=fb(vec2(vWP.x-vWP.z,vWP.y*2.4)*.35); c*=mix(vec3(2.5,1.75,1.25),vec3(2.1,1.75,1.45),smoothstep(.35,.65,b))*(vCave(vWP.xz)>.5?vec3(.62,.72,1.):vec3(1.)); c*=.8+.4*fb(vWP.xz*.4+vWP.y*.3); float ms=smoothstep(.45,.8,G.y+fb(vWP.xz*.9)*.7-.35)*(1.-vCave(vWP.xz)); c=mix(c,M(1.,uy)*1.9,ms*.75); c*=mix(1.,.62,smoothstep(3.,16.,dep)); c*=vColor.rgb; pn=normalize(G+(vec3(0.,nx.y,nx.x)*bw.x+vec3(nz.x,nz.y,0.)*bw.z+vec3(ny.x,0.,-ny.y)*bw.y)*.9); if(snowAt(vWP.xz)>.5) c=mix(c,vec3(.8,.85,.93),smoothstep(.35,.7,G.y+(fb(vWP.xz*2.)-.5)*.4)); }
          else if(k==4){ vec2 u=vec2((vLP.x+vLP.z)*.9,vLP.y*.35); if(abs(G.y)>.6) u=vec2(vLP.x*.9,vLP.z*.35); vec3 t=M(7.,u); c=vColor.rgb*(.35+t*vec3(5.4,6.,7.)); vec2 nb=Nr(7.,u); pn=normalize(G+vec3(nb.x,nb.y,nb.x)*.35); }
          else if(k==17||k==18){ float l=k==17?7.:8.; vec2 u=vec2(atan(G.x,G.z)*.55+vWP.x*.4,vWP.y*.42); c=M(l,u)*(k==17?vec3(1.9,1.7,1.5):vec3(1.8,1.7,1.7)); vec2 nb=Nr(l,u); vec3 T=normalize(vec3(-G.z,0.001,G.x)); pn=normalize(G+(-T*nb.x+vec3(0.,nb.y,0.))*.8); c=mix(c,M(1.,u)*1.7,smoothstep(.5,-.1,vTop-vWP.y<-90.?1.:fract(0.)+vWP.y-cell(vWP.xz).g)*.5); }
          else if(k==9){ vec2 p=vWP.xz; float sh=clamp(vTop+(fb(p*.9)-.5)*.35*step(.01,vTop),0.,1.);
            vec2 f1=p*1.7+vec2(uTime*.35,uTime*.2), f2=p*3.4-vec2(uTime*.3,-uTime*.42), f3=p*.6+vec2(-uTime*.1,uTime*.16); float h=.05; vec2 gd=vec2(vn(f1+vec2(h,0.))-vn(f1-vec2(h,0.)),vn(f1+vec2(0.,h))-vn(f1-vec2(0.,h)))*2.2+vec2(vn(f2+vec2(h,0.))-vn(f2-vec2(h,0.)),vn(f2+vec2(0.,h))-vn(f2-vec2(0.,h)))*1.3+vec2(vn(f3+vec2(h,0.))-vn(f3-vec2(h,0.)),vn(f3+vec2(0.,h))-vn(f3-vec2(0.,h)))*3.; pn=normalize(vec3(-gd.x,2.4,-gd.y));
            vec3 V=uBack, R=reflect(-V,pn); float F=.05+.75*pow(1.-max(dot(V,pn),0.),3.); vec3 bed=M(2.,p*.3+gd*.12)*vec3(1.5,1.6,1.3); vec3 deep=mix(vec3(.012,.06,.07),vec3(.02,.1,.1),fb(p*.2)); c=mix(deep,bed*vec3(.55,.9,.8),smoothstep(.35,.95,sh)*.85); vec3 sky=mix(vec3(.42,.6,.78),vec3(.05,.08,.2),uNight)*(1.-uCave*.9); c=mix(c,vec3(0.),F*.6); em+=sky*F*(.75+.5*R.y)*(.7+.6*cloudAt(p)); vec3 Hh=normalize(V+normalize(vec3(-.5,.62,.42))); em+=uSunCol*pow(max(dot(pn,Hh),0.),220.)*2.2*(1.-uCave); em+=vec3(.9)*smoothstep(.93,1.,sh+.05*sin(uTime*1.3+vn(p*1.2)*9.))*smoothstep(.45,.7,vn(p*5.+uTime*.3))*.1*(1.-uNight*.7); }
        } else if(k==0){ vec2 p=vWP.xz; vec4 q=cell(p); float g=grassAt(p,q.g)+(fb(p*2.6)-.5)*.62+(vn(p*9.)-.5)*.16; float gr; vec3 a=pavePaint(p,q.g,gr); float in1=smoothstep(.5,.52,g); a*=1.-.34*smoothstep(.36,.5,g)*(1.-in1)*(1.-gr); vec3 m=meadow(p)*mix(.8,1.,smoothstep(.52,.62,g)); c=mix(a,m*(1.+.12*gust(p)),in1);
          if(abs(q.r-3.)<.1){ float a=floor(p.x*3.6); c=mix(s(150.,104.,70.),s(186.,136.,94.),h1(a+floor(p.y)*7.)); c*=.86+.22*vn(vec2(p.x*9.,p.y*2.)); c*=1.-.45*step(fract(p.x*3.6),.12); }
          if(q.r>5.5){ float a=fb(p*.9), b=vn(p*4.); c=mix(s(92.,94.,112.),s(120.,120.,136.),smoothstep(.4,.46,a)); c=mix(c,s(76.,76.,96.),smoothstep(.36,.32,a)); c=mix(c,s(140.,136.,148.),step(.78,b)); c=mix(c,s(52.,50.,68.),smoothstep(.03,.012,abs(vn(p*.8+4.)-.5))); c=mix(c,s(82.,122.,104.),smoothstep(.68,.72,vn(p*.55+11.)+b*.08)*.7); if(q.r>6.5) c=s(30.,28.,42.)*(.9+.3*step(.6,b)); }
          float ao=0.; for(int i=1;i<4;i++){ float d=float(i)*.17; if(cell(p-vec2(d,0.)).g>q.g+.2) ao=max(ao,1.-d*1.7); if(cell(p-vec2(0.,d)).g>q.g+.2) ao=max(ao,1.-d*1.7); } c*=1.-ao*.42; }
        else if(k==1){ c=n.y>.6? pavePaint(vWP.xz,0.,wat)*1.02 : wallPaint(w,vWP,vTop); wat=0.; c*=vColor.rgb; }
        else if(k==2){ float a=(vWP.x-vWP.z)*.75; vec2 p=vec2(a,vWP.y); float b=fb(vec2(a*.8,vWP.y*.3)+3.); c=mix(s(194.,112.,76.),s(212.,130.,90.),smoothstep(.38,.44,b)); c=mix(c,s(222.,146.,104.),smoothstep(.57,.61,b)); c=mix(c,s(174.,94.,66.),smoothstep(.34,.3,b)); c=mix(c,s(236.,166.,120.),smoothstep(.5,.2,vTop-vWP.y)*step(vTop-vWP.y,.6)*.7);
          float cr=abs(vn(vec2(a*1.1,vWP.y*.17)+2.)-.5); c=mix(c,s(92.,40.,34.),smoothstep(.032,.012,cr)*.8); float hz=abs(vn(vec2(a*.4,vWP.y*.7)+9.)-.5); c=mix(c,s(104.,46.,38.),smoothstep(.026,.01,hz)*.6); c*=.965+.07*step(.5,vn(p*9.)); c*=mix(1.,.66,smoothstep(3.,16.,vTop-vWP.y)); c*=vColor.rgb; }
        else if(k==4){ float a=vWP.x*.7+vWP.z*.7; float r=vn(vec2(vLP.y*9.+vLP.x*2.,(vLP.x+vLP.z)*9.))*.6+vn(vLP.xz*vec2(5.,21.)+vLP.y*3.)*.4; c*=.8+.38*r; c*=1.-.3*step(.8,vn(vLP.xy*4.+vLP.z*13.)); }
        else if(k==5){ c=meadow(vWP.xz); }
        else if(k==6){ float a=dot(vWP.xz,vec2(1.,1.))+vWN.x*3.; float d=vTop-vWP.y; float len=.16+.5*vn(vec2(a*1.1,3.))*vn(vec2(a*1.1,3.))*1.7+.2*vn(vec2(a*4.5,8.))+.13*vn(vec2(a*13.,1.)); if(d>len) discard; c=mix(snowAt(vWP.xz)>.5?s(236.,242.,250.):meadow(vWP.xz+vec2(0.,d))*1.02,mix(landAt(vWP.xz,5.)+landAt(vWP.xz,6.)>.5?meadow(vWP.xz)*.5:s(66.,96.,46.),s(150.,176.,212.),snowAt(vWP.xz)),smoothstep(len*.45,len,d)); }
        else if(k==7){ em=vec3(1.9,.95,.32)*uNight*uLit*(.86+.14*sin(uTime*3.+vWP.x*5.)); c*=.85+.3*step(.5,vn(w*3.+2.)); }
        else if(k==8){ float r=h1(floor((vLP.x+vLP.z)*9.)); c*=.72+.5*r; }
        else if(k==9){ vec2 p=vWP.xz; float sh=0.; for(int i=0;i<12;i++){ float g=float(i), a=g*2.4, r=.35+g*.24; if(abs(cell(p+vec2(cos(a),sin(a))*r).r-4.)>.1) sh=max(sh,1.-r/3.4); }
          vec2 w=p+vec2(vn(p*1.3+uTime*.22),vn(p*1.3-uTime*.19+7.))*.9; c=mix(s(30.,96.,128.),s(44.,132.,150.),smoothstep(.36,.6,fb(p*.22+3.))); c=mix(c,s(92.,196.,184.),smoothstep(.25,.82,sh)); c=mix(c,s(170.,226.,196.),smoothstep(.78,.93,sh)*.55);
          float n1=abs(vn(w*1.25)-.5), n2=abs(vn(w*2.1+11.)-.5); c+=vec3(.05,.11,.1)*smoothstep(.05,.0,n1)*(.5+sh); c+=vec3(.05,.09,.08)*smoothstep(.035,.0,n2)*(.3+sh); 
          vec2 g=floor(p*5.); float tw=pow(max(0.,sin(uTime*(1.2+h2(g)*1.6)+h2(g+3.)*6.28)),18.)*step(.93,h2(g+9.)); em+=vec3(.95,.92,.75)*tw*(1.-uNight*.75)*(1.-uCave); em+=vec3(.02,.05,.09)*uNight*smoothstep(.05,.0,n1);
          float ed=0.; for(int i=0;i<4;i++){ vec2 o=i==0?vec2(1.,0.):i==1?vec2(-1.,0.):i==2?vec2(0.,1.):vec2(0.,-1.); float r=.13+.09*sin(uTime*1.1+vn(p*.8)*7.); if(abs(cell(p+o*r).r-4.)>.1) ed=1.; else if(abs(cell(p+o*(r+.2)).r-4.)>.1) ed=max(ed,.38*step(.45,vn(p*5.+uTime*.4))); } c=mix(c,s(232.,246.,236.),ed); }
        else if(k==10){ c=mix(c,s(238.,232.,214.),step(.5,fract(vQ.x*1.55+.25))); c*=.94+.1*vn(vLP.xz*14.); }
        else if(k==12){ em=c*(.12+uLit*(.23+uNight*1.5))*(.86+.14*sin(uTime*7.+vWP.x*9.)); }
        else if(k==14){ em=c*(.4+uNight*1.3)*(.9+.1*sin(uTime*6.+vWP.x*9.)); }
        else if(k==15){ em=vec3(1.7,1.,.42)*uNight; }
        else if(k==16){ em=c*uFaro*(1.1+uNight*2.2)*(.85+.15*sin(uTime*2.)); }
        else if(k==13){ vec2 g=vQ; float r=length(g-vec2(0.,1.95)); float a=max(smoothstep(.04,.02,abs(r-.24)),smoothstep(.09,.06,r)); a=max(a,step(abs(g.x),.032)*step(g.y,1.72)*step(.35,g.y)); for(int i=0;i<4;i++){ float y=1.5-float(i)*.34, d=g.y-(y-abs(g.x)*.9); a=max(a,step(abs(d),.036)*step(abs(g.x),.34-float(i)*.04)); } a*=step(.4,vWN.z+vWN.x); em=vec3(2.6,1.1,.2)*a*(uFaro*(.85+.15*sin(uTime*1.6))+.05+uNight*.15); c=wallPaint(w,vWP,vTop)*vec3(.86,.9,.98); c*=1.-a*.45; }
        else if(k==3){ c*=.95+.1*step(.5,vn((vLP.xy+vLP.z)*11.)); }
        if(uReal<.5&&k>=0&&k<3&&(k>0||cell(vWP.xz).r<.5||cell(vWP.xz).r>4.5||abs(cell(vWP.xz).r-1.)<.1)) c=mix(c,c*vec3(.74,.9,1.16)+.02,snowAt(vWP.xz)*(k==2&&n.y>.8?0.:1.)); if(uReal<.5&&(k==1||k==2)&&n.y>.75) c=mix(c,s(238.,244.,250.),snowAt(vWP.xz)); if(uReal<.5&&(k==1||k==2)) c=mix(c,c*vec3(.84,.9,.86),woodAt(vWP.xz)); if(uReal<.5&&k>16){ float r=vn(vec2(vLP.y*9.+vLP.x*2.,(vLP.x+vLP.z)*9.)); c=vColor.rgb*(.8+.38*r); }
        diffuseColor.rgb=c; }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if(uReal>.5) normal=normalize((viewMatrix*vec4(pn,0.)).xyz);')
      .replace('#include <opaque_fragment>', `
      { vec3 al=max(diffuseColor.rgb,.0005); vec3 li=reflectedLight.directDiffuse/al; float l=max(li.r,max(li.g,li.b));
        ${o.sprite ? 'float q=floor(l*3.6+.35)/3.6;' : 'float q=(floor(l*7.+.5)/7.);'} li*=l>.001?mix(q,l,uReal)/l:0.; if(uNight>.4) li=mix(li,reflectedLight.directDiffuse/al,.6);
        ${LOOK.plain ? '' : 'li*=cloudAt(vWP.xz);'} vec3 n=vec3(pn.x*uTurn.x-pn.z*uTurn.y,pn.y,pn.x*uTurn.y+pn.z*uTurn.x); vec3 amb=uAmbUp*max(n.y,0.)+uAmbL*max(n.z,0.)+uAmbR*max(n.x,0.)+(uAmbL+uAmbR)*.42*max(max(-n.y,-n.x),max(-n.z,0.)); 
        outgoingLight=al*(amb/max(abs(n.x)+abs(n.y)+abs(n.z),1.)+li) ${o.sprite ? '' : '+em'}; }
      { float q=distance(vWP.xz,uSense.xy)-uSense.z; outgoingLight+=uSense.w*vec3(1.3,.55,.1)*exp(-abs(q)*2.4)*.7; float r=distance(vWP.xz,uWake.xy)-uWake.z; outgoingLight+=uWake.w*vec3(1.4,.7,.15)*exp(-abs(r)*1.3)*smoothstep(90.,40.,uWake.z); }
      outgoingLight=mix(outgoingLight,uMistC,smoothstep(1.,-13.,vWP.y)*.96);
      gInfo=vec4(normalize(vWN)*.5+.5, ${o.sprite ? '(vWP.y<-4.5?.1:.3)' : o.skin ? '.8' : 'vWP.y<-4.5?.1:vK>5.5&&vK<6.5?.3:vK>10.5&&vK<11.5?.8:.55'});
      #include <opaque_fragment>`)
      .replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '')
    sh.fragmentShader = style + sh.fragmentShader
  }
  MATS.add(m); m.addEventListener('dispose', () => MATS.delete(m)); m.customProgramCacheKey = () => `paint${!!o.sprite}${!!o.skin}${U.uReal.value}${LOOK.plain}`
  return m
}

/** Brillos y chispas: suman luz y no tocan el contorno. */
export function glowMat(vert: string, frag: string, uniforms: Record<string, THREE.IUniform> = {}, blending: THREE.Blending = THREE.AdditiveBlending) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending, uniforms: { ...U, ...uniforms }, vertexShader: vert, fragmentShader: `layout(location=0) out highp vec4 o0; layout(location=1) out highp vec4 o1; ${NOISE} ${frag}` })
}
