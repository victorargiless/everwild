import * as THREE from 'three'
import { LOOK, U } from './paint'

/** Un píxel del juego son varios de la pantalla. Aquí se dibujan el cielo, los contornos y el color final. */
export class Post {
  /** Muestras por píxel para los bordes (0: ninguna). */
  smooth = 0
  target!: THREE.WebGLRenderTarget
  private q: THREE.Mesh<THREE.PlaneGeometry, THREE.Material> = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private small!: THREE.WebGLRenderTarget; private small2!: THREE.WebGLRenderTarget
  /** Lo que brilla se separa, se desenfoca en pequeño y se suma: así las luces tienen halo. */
  private g = { tS: { value: null as THREE.Texture | null }, d: { value: new THREE.Vector2() }, cut: { value: 1 } }
  private bloom = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: this.g, vertexShader: 'out vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'precision highp float; in vec2 v; out vec4 o; uniform sampler2D tS; uniform vec2 d; uniform float cut; void main(){ if(cut>.5){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec3 q=min(texture(tS,v+vec2(i<2?-1.:1.,i%2==0?-1.:1.)*d).rgb,vec3(4.)); float l=max(q.r,max(q.g,q.b)); c+=q*smoothstep(cut,cut*1.75,l); } o=vec4(c*.25,1.); return; } vec3 c=texture(tS,v).rgb*.2; for(int i=1;i<5;i++){ float w=.18-.032*float(i); vec2 q=d*(float(i)*1.6); c+=(texture(tS,v+q).rgb+texture(tS,v-q).rgb)*w; } o=vec4(c,1.); }' })
  readonly u = { tB: { value: null as THREE.Texture | null }, tC: { value: null as THREE.Texture | null }, tN: { value: null as THREE.Texture | null }, tD: { value: null as THREE.Texture | null }, px: { value: new THREE.Vector2() }, pan: { value: new THREE.Vector2() }, span: { value: 100 }, unit: { value: 24 }, bg: { value: 1 }, ...U }

  /** Color final del modo básico: cielo liso, contorno y nada más. */
  private flat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: 'out vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `precision highp float; in vec2 v; out vec4 o; uniform sampler2D tC; uniform highp sampler2D tD; uniform vec2 px; uniform float bg,span,unit,uNight,uCave;
      void main(){ float d=texture(tD,v).r*span, a=max(max(texture(tD,v-vec2(px.x,0.)).r,texture(tD,v+vec2(px.x,0.)).r),max(texture(tD,v+vec2(0.,px.y)).r,texture(tD,v-vec2(0.,px.y)).r))*span; vec3 c=texture(tC,v).rgb;
        if(d>span*.999){ if(bg<.5){ o=vec4(0.); return; } c=mix(mix(vec3(.62,.82,.9),vec3(.12,.42,.72),v.y),mix(vec3(.05,.06,.18),vec3(.01,.015,.06),v.y),uNight); if(uCave>.5) c=vec3(.004,.0035,.008); }
        else { float e=5.7/unit; c*=1.-.45*smoothstep(e+.12,e+.3,a-d); float l=dot(c,vec3(.25,.6,.15)); c=mix(c,l*vec3(.62,.85,1.75),uNight*.4*smoothstep(.22,.03,l)); }
        c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-.85)*.55); o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.); }` })
  constructor() {
    this.q.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, defines: { uReal: '1.' }, depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: 'out vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: /* glsl */ `precision highp float; in vec2 v; out vec4 o; uniform sampler2D tC,tN,tB; uniform highp sampler2D tD; uniform vec2 px,pan; uniform float bg,span,unit,uNight,uTime,uCave; uniform vec4 uSense; uniform vec3 uMistC,uSunCol;
      float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ return vn(p)*.5+vn(p*2.03+7.)*.27+vn(p*4.1+3.)*.15+vn(p*8.3)*.08; }
      vec3 s(float r,float g,float b){ return pow(vec3(r,g,b)/255.,vec3(2.2)); }
      /* Cúmulo: unión de bolas con base plana. Devuelve la distancia al borde. */
      float puff(vec2 p,float id){ float d=9.; for(int i=0;i<13;i++){ float k=float(i), a=h2(vec2(id,k)), b=h2(vec2(k,id+3.)); float x=(k-6.)*.062+(a-.5)*.05, e=1.-abs(k-6.)/7.; vec2 c=vec2(x,e*e*.2*b); d=min(d,length(p-c)-(.026+.058*e*(.45+a*.75))); } return max(d,-(p.y+.035+.012*sin(p.x*37.+id))); }
      void cloud(inout vec3 c,vec2 p,float sc,float sp,float seed,float hz,vec3 lit){ p.x+=uTime*sp; p/=sc; float t=floor(p.x/1.15); for(int i=-1;i<=1;i++){ float id=t+float(i)+seed*31.; vec2 q=p-vec2((t+float(i)+.5)*1.15+(h2(vec2(id,2.))-.5)*.4,(h2(vec2(id,5.))-.5)*.75); if(h2(vec2(id,9.))<.1) continue; vec2 w=(vec2(vn(q*17.+id),vn(q*17.+id+9.))-.5)*.045+(vec2(vn(q*41.+id),vn(q*41.+id+4.))-.5)*.02; float d=puff(q+w,id);
          if(d<0.){ float a=puff(q+w+vec2(-.014,.022),id), b=puff(q+w+vec2(-.032,.05),id); vec3 k=a>0.?s(255.,255.,252.):b>0.?s(228.,243.,250.):s(186.,220.,240.); if(q.y<-.022+vn(q*22.)*.02) k=s(168.,210.,234.); c=mix(k*lit,c,hz); } } }
      vec3 sky(vec2 p){ if(uCave>.5) return vec3(.004,.0035,.008);
        vec3 day=mix(s(158.,222.,244.),s(48.,156.,220.),smoothstep(-.05,.75,floor(p.y*26.+vn(p*40.)*.9)/26.)); vec3 nt=mix(s(52.,58.,112.),s(20.,24.,62.),smoothstep(-.05,.8,floor(p.y*22.+vn(p*40.))/22.)); vec3 lit=mix(mix(vec3(1.),uSunCol/max(uSunCol.r,.01),.7),vec3(.085,.1,.2),uNight); vec3 c=mix(day*mix(vec3(1.),uSunCol/max(uSunCol.r,.01),.45),nt,uNight);
        vec2 g=floor(p*190.); float st=h2(g); if(st>.9945) c+=uNight*(.25+.75*h2(g+3.))*(.7+.3*sin(uTime*2.+st*900.))*vec3(.9,.92,1.);
        cloud(c,p-vec2(.1,.62),.55,.0018,1.,.25,lit); cloud(c,p-vec2(.75,.4),.72,.0026,3.,.08,lit); cloud(c,p-vec2(.4,.2),1.1,.0038,2.,.0,lit);
        /* Sierras lejanas */
        for(int i=0;i<3;i++){ float k=float(i); vec2 q=p*vec2(1.,1.)+vec2(k*7.3,0.); float r=.13-k*.13+(fb(vec2(q.x*(1.6+k*.5),k*9.))-.45)*(.5-k*.07); r=mix(r,floor(r*24.)/24.,.35); if(p.y<r){ float f=fb(vec2(q.x*5.+p.y*2.5,p.y*2.2+k*3.)); vec3 m=mix(s(132.,184.,206.),s(116.,150.,164.),k*.5); m=mix(m,m*1.16,step(.54,f)); m=mix(m,m*.88,step(f,.4)); if(k>1.5) m=mix(m,s(150.,160.,120.),step(.6,fb(q*4.)+.0)*.5); m*=lit; c=mix(m,uMistC,smoothstep(r,r-.5,p.y)*.92); } }
        c=mix(c,uMistC,smoothstep(-.28,-.62,p.y)); cloud(c,p-vec2(.2,-.42),.9,.005,5.,.12,lit); cloud(c,p-vec2(.7,-.8),1.1,.007,8.,.0,lit);
        return c; }
      float D(vec2 u){ return texture(tD,u).r*span; }
      void main(){
        ivec2 ip=ivec2(gl_FragCoord.xy); vec4 n=texelFetch(tN,ip,0); float d=D(v); vec3 c=texelFetch(tC,ip,0).rgb;
        if(uReal>.5){ /* Bordes limpios: se mezcla a lo largo del contorno, no a través */ vec3 W=vec3(.3,.59,.11); vec3 a1=min(texture(tC,v+vec2(-1.,-1.)*px).rgb,2.),a2=min(texture(tC,v+vec2(1.,-1.)*px).rgb,2.),a3=min(texture(tC,v+vec2(-1.,1.)*px).rgb,2.),a4=min(texture(tC,v+vec2(1.,1.)*px).rgb,2.); float l1=dot(sqrt(a1),W),l2=dot(sqrt(a2),W),l3=dot(sqrt(a3),W),l4=dot(sqrt(a4),W),lm=dot(sqrt(max(c,0.)),W),lo=min(lm,min(min(l1,l2),min(l3,l4))),hi=max(lm,max(max(l1,l2),max(l3,l4))); vec2 dr=vec2(-((l1+l2)-(l3+l4)),((l1+l3)-(l2+l4))); float rd=max((l1+l2+l3+l4)*.03,.008); dr=clamp(dr/(min(abs(dr.x),abs(dr.y))+rd),-6.,6.)*px; vec3 ra=.5*(texture(tC,v+dr*(-1./6.)).rgb+texture(tC,v+dr*(1./6.)).rgb), rb=ra*.5+.25*(texture(tC,v-dr*.5).rgb+texture(tC,v+dr*.5).rgb); float lb=dot(sqrt(max(rb,0.)),W); c=lb<lo||lb>hi?ra:rb; }
        if(d>span*.999){ if(bg<.5){ float dl=D(v-vec2(px.x,0.)),dr=D(v+vec2(px.x,0.)),du=D(v+vec2(0.,px.y)),dd=D(v-vec2(0.,px.y)); o=min(min(dl,dr),min(du,dd))<span*.99?vec4(.2,.1,.13,1.):vec4(0.); return; } vec2 p=vec2((v.x-.5)*px.y/px.x,v.y-.5)+pan; c=sky(floor(p/px.y)*px.y); }
        else {
          float dl=D(v-vec2(px.x,0.)),dr=D(v+vec2(px.x,0.)),du=D(v+vec2(0.,px.y)),dd=D(v-vec2(0.,px.y));
          float cls=n.a; float far=max(max(dl,dr),max(du,dd))-d; float step1=2.2/unit; 
          vec3 N=n.xyz*2.-1.; vec4 nu=texelFetch(tN,ip+ivec2(0,1),0),nd=texelFetch(tN,ip-ivec2(0,1),0),nl=texelFetch(tN,ip-ivec2(1,0),0),nr=texelFetch(tN,ip+ivec2(1,0),0);
          float slack=step1*(cls>.7?1.1:2.6); float ed=smoothstep(slack+.12,slack+.3,far)*step(.2,cls); float kk=cls<.4?.34:cls>.7?.62:.5; 
          /* Oclusión: donde dos cosas se juntan, un poco de sombra. Se comparan puntos opuestos, así un plano inclinado no cuenta. */
          { float ao=0.; for(int i=0;i<8;i++){ float a=float(i%4)*.785+.3+float(i/4)*.4, r=(i<4?.22:.62)*unit; vec2 q=vec2(cos(a),sin(a))*max(r,1.5)*px; float k1=D(v+q),k2=D(v-q); float z=d-(k1+k2)*.5; ao+=smoothstep(.03,i<4?.3:.75,z)*(1.-smoothstep(1.6,3.4,max(abs(d-k1),abs(d-k2)))); } ao=ao/8.*(1.+uReal*.25)*(cls<.4?.35:cls>.7?.3:1.); c*=mix(vec3(1.),mix(vec3(.42,.36,.5),vec3(.5,.52,.56),uReal),min(1.,ao*1.5)); }
          c=mix(c,c*vec3(.42,.3,.34),ed*kk*1.2*(1.-uReal));
          if(uReal<.5&&cls>.4&&cls<.7&&ed<.3){ vec3 a=nd.xyz*2.-1.; float ds=abs(dd-d); if(N.y>.8&&a.y<.4&&nd.a>.4&&ds<.35) c*=1.2; vec3 b=nu.xyz*2.-1.; if(N.y>.8&&b.y<.4&&nu.a>.4&&abs(du-d)<.25) c*=.66; vec3 r=nr.xyz*2.-1.; if(N.z>.7&&r.x>.7&&abs(dr-d)<.3) c=mix(c,c*1.35+vec3(.02,.008,.004),.8); if(N.x>.7&&(nl.xyz*2.-1.).z>.7&&abs(dl-d)<.12&&dl>d-.02) c*=1.; }
        }
        c=mix(c,vec3(dot(c,vec3(.3,.55,.15)))*vec3(1.08,.96,.8),uSense.w*.34);
        { float l=dot(c,vec3(.25,.6,.15)); c=mix(c,l*vec3(.62,.85,1.75),uNight*.52*smoothstep(.22,.03,l)); }
        c+=texture(tB,v).rgb*(.55+uNight*.5);
        /* Revelado: luces cálidas, sombras frías y un poco más de contraste y color. */
        { float l=dot(c,vec3(.25,.6,.15)); c=mix(vec3(l),c,1.1); c*=mix(vec3(.93,.97,1.1),vec3(1.05,1.01,.93),smoothstep(.02,.45,l)); }
        if(uReal>.5&&bg>.5){ /* Silueta contra el cielo, sin dientes */ bool a=d>span*.999; vec3 m=vec3(0.); float n=0.; for(int i=0;i<4;i++){ vec2 q=v+(i==0?vec2(px.x,0.):i==1?vec2(-px.x,0.):i==2?vec2(0.,px.y):vec2(0.,-px.y)); if((D(q)>span*.999)!=a){ n+=1.; m+=min(texture(tC,q).rgb,1.); } } if(n>0.) c=mix(c,a?m/n:sky(vec2((v.x-.5)*px.y/px.x,v.y-.5)+pan),n*.2); }
        if(uReal>.5){ c*=1.12; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2)); } else { c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-.85)*.55); c=pow(clamp(c,0.,1.),vec3(1./2.2)); c=mix(c,c*c*(3.-2.*c),.2); } vec2 q=v-.5; c*=1.-dot(q,q)*.3; 
        float b=(mod(gl_FragCoord.x,2.)+mod(gl_FragCoord.y,2.)*2.-1.5)/4.; if(uReal<.5) c=floor(c*56.+.5+b*.6)/56.; else c+=(h2(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.012; o=vec4(c,1.); }` })
  }
  resize(w: number, h: number) {
    this.target?.dispose(); this.small?.dispose(); this.small2?.dispose(); const sw = Math.max(16, w >> 2), sh = Math.max(16, h >> 2), mk = () => new THREE.WebGLRenderTarget(sw, sh, { type: THREE.HalfFloatType, depthBuffer: false }); this.small = mk(); this.small2 = mk(); this.u.tB.value = this.small.texture
    this.target = new THREE.WebGLRenderTarget(w, h, { count: 2, samples: this.smooth, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) })
    this.target.textures[1].type = THREE.UnsignedByteType; this.target.textures[1].minFilter = this.target.textures[1].magFilter = THREE.NearestFilter
    this.u.tC.value = this.target.textures[0]; this.u.tN.value = this.target.textures[1]; this.u.tD.value = this.target.depthTexture; this.u.px.value.set(1 / w, 1 / h)
  }
  style(real: boolean) { const m = this.q.material as THREE.ShaderMaterial; m.defines.uReal = real ? '1.' : '0.'; m.needsUpdate = true }
  /** Prepara sus sombreadores sin parar la página. */
  async warm(r: THREE.WebGLRenderer) { const full = this.q.material; if (LOOK.plain) { this.q.material = this.flat; r.setRenderTarget(null); const p = r.compileAsync(this.q, this.cam); this.q.material = full; await p; return } r.setRenderTarget(null); await r.compileAsync(this.q, this.cam); this.q.material = this.bloom; r.setRenderTarget(this.small); const p = r.compileAsync(this.q, this.cam); this.q.material = full; r.setRenderTarget(null); await p }
  render(r: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget | null = null) {
    if (LOOK.plain) { const m = this.q.material; this.q.material = this.flat; r.setRenderTarget(to); r.render(this.q, this.cam); this.q.material = m; return }
    const full = this.q.material, g = this.g, w = this.small.width, h = this.small.height; this.q.material = this.bloom
    g.cut.value = 1.35 - 0.7 * Math.max(U.uNight.value, U.uCave.value); g.tS.value = this.target.textures[0]; g.d.value.set(this.u.px.value.x, this.u.px.value.y); r.setRenderTarget(this.small); r.render(this.q, this.cam)
    g.cut.value = 0; for (let i = 0; i < 2; i++) { g.tS.value = this.small.texture; g.d.value.set((1 + i) / w, 0); r.setRenderTarget(this.small2); r.render(this.q, this.cam); g.tS.value = this.small2.texture; g.d.value.set(0, (1 + i) / h); r.setRenderTarget(this.small); r.render(this.q, this.cam) }
    this.q.material = full; r.setRenderTarget(to); r.render(this.q, this.cam) }
}
