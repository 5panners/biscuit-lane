// Render pipeline: HDR scene -> ambient occlusion + depth of field + bloom -> filmic grade
import * as THREE from 'three';
export const view={w:innerWidth,h:innerHeight};
export const U = { time:{value:0}, wind:{value:.5}, touch:{value:new THREE.Vector4(0,-9,0,.2)} };
const quadV=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export class Gfx{
  constructor(canvas){
    const r=this.r=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
    r.shadowMap.enabled=true; r.shadowMap.type=THREE.PCFSoftShadowMap; r.toneMapping=THREE.NoToneMapping; r.info.autoReset=false;
    this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2)); this.quad.frustumCulled=false; this.qs=new THREE.Scene(); this.qs.add(this.quad); this.qc=new THREE.Camera();
    this.focus=6; this.dof=1; this.quality=2; this.pr=Math.min(devicePixelRatio||1,1.75); this.scale=1; this.exposure=1; this.flash=0; this.warm=0;
    const hf={type:THREE.HalfFloatType,depthBuffer:false};
    this.main=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:4,depthTexture:new THREE.DepthTexture(4,4,THREE.UnsignedIntType)});
    this.half=new THREE.WebGLRenderTarget(4,4,hf); this.blur=new THREE.WebGLRenderTarget(4,4,hf); this.ao=new THREE.WebGLRenderTarget(4,4,hf); this.ao2=new THREE.WebGLRenderTarget(4,4,hf);
    this.b=[0,1,2,3].map(()=>new THREE.WebGLRenderTarget(4,4,hf));
    const M=(fs,u)=>new THREE.ShaderMaterial({vertexShader:quadV,fragmentShader:fs,uniforms:u,depthTest:false,depthWrite:false});
    const T=()=>({value:null}),lin=`uniform float near,far;float lz(float d){return near*far/(far-d*(far-near));}`;
    this.mHalf=M(`varying vec2 vUv;uniform sampler2D t,d;uniform float focus,amt;${lin}
      void main(){vec3 c=min(texture2D(t,vUv).rgb,vec3(12.));float z=lz(texture2D(d,vUv).x);float k=clamp((abs(z-focus)-focus*.22)/z*amt,0.,1.);gl_FragColor=vec4(c,k);}`,{t:T(),d:T(),focus:{value:5},amt:{value:1},near:{value:.1},far:{value:100}});
    this.mBlur=M(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float rad;
      void main(){vec4 c=texture2D(t,vUv);vec3 s=c.rgb;float w=1.;float a=0.;for(int i=1;i<26;i++){a+=2.39996;float r=sqrt(float(i)/25.)*rad;vec4 q=texture2D(t,vUv+vec2(cos(a),sin(a))*r*px*max(c.a,.35));float k=max(q.a,.0)*smoothstep(0.,.15,q.a+.02);s+=q.rgb*k;w+=k;}gl_FragColor=vec4(s/w,c.a);}`,{t:T(),px:{value:new THREE.Vector2()},rad:{value:9}});
    this.mAO=M(`varying vec2 vUv;uniform sampler2D d;uniform vec2 px;uniform mat4 ip;uniform float near,far,R,ph;
      vec3 P(vec2 u){vec4 q=ip*vec4(vec3(u,texture2D(d,u).x)*2.-1.,1.);return q.xyz/q.w;}
      void main(){vec3 p=P(vUv);if(-p.z>far*.6){gl_FragColor=vec4(1.);return;}
      vec3 dx=P(vUv+vec2(px.x,0.))-p,dx2=p-P(vUv-vec2(px.x,0.)),dy=P(vUv+vec2(0.,px.y))-p,dy2=p-P(vUv-vec2(0.,px.y));
      vec3 n=normalize(cross(abs(dx.z)<abs(dx2.z)?dx:dx2,abs(dy.z)<abs(dy2.z)?dy:dy2));
      float a=6.2831*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));float o=0.;float rs=min(R/-p.z,.12);
      for(int i=0;i<10;i++){a+=2.39996;float r=(float(i)+.6)/10.;vec3 v=P(vUv+vec2(cos(a),sin(a)*1.6)*r*rs)-p;float l=length(v);o+=max(0.,dot(v/l,n)-.12)*smoothstep(R*1.8,0.,l);}
      gl_FragColor=vec4(vec3(clamp(1.-o*.17,0.,1.)),1.);}`,{d:T(),px:{value:new THREE.Vector2()},ip:{value:new THREE.Matrix4()},near:{value:.1},far:{value:100},R:{value:.55},ph:{value:0}});
    this.mAOb=M(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;void main(){float s=0.;for(int x=-2;x<2;x++)for(int y=-2;y<2;y++)s+=texture2D(t,vUv+(vec2(x,y)+.5)*px).r;gl_FragColor=vec4(vec3(s/16.),1.);}`,{t:T(),px:{value:new THREE.Vector2()}});
    this.mBr=M(`varying vec2 vUv;uniform sampler2D t;void main(){vec3 c=texture2D(t,vUv).rgb;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.9,2.2,l),1.);}`,{t:T()});
    this.mG=M(`varying vec2 vUv;uniform sampler2D t;uniform vec2 dir;void main(){vec3 s=texture2D(t,vUv).rgb*.227;s+=(texture2D(t,vUv+dir*1.385).rgb+texture2D(t,vUv-dir*1.385).rgb)*.316;s+=(texture2D(t,vUv+dir*3.231).rgb+texture2D(t,vUv-dir*3.231).rgb)*.0703;gl_FragColor=vec4(s,1.);}`,{t:T(),dir:{value:new THREE.Vector2()}});
    this.mOut=M(`varying vec2 vUv;uniform sampler2D t,bl,b1,b2,ao;uniform float useDof,useAO,ex,flash,warm,time;
      vec3 film(vec3 x){ // gentle shoulder that keeps pastel saturation
        x*=ex;vec3 a=x*(1.+x*.085)/(1.+x*.72);return a*1.22;}
      void main(){vec4 c=texture2D(t,vUv);vec3 col=c.rgb;
      vec4 q=texture2D(bl,vUv);float k=smoothstep(.06,.4,q.a)*useDof;col=mix(col,q.rgb,k);
      float o=mix(1.,texture2D(ao,vUv).r,useAO);col*=mix(vec3(.42,.30,.34),vec3(1.),o);
      col+=texture2D(b1,vUv).rgb*.16+texture2D(b2,vUv).rgb*.2;
      col=film(col);float l=dot(col,vec3(.3,.59,.11));col=mix(vec3(l),col,1.1);
      col=mix(col,col*vec3(1.06,.97,.86),warm);
      vec2 v=(vUv-.5)*vec2(1.05,1.);col*=1.-dot(v,v)*.42;col=mix(col,vec3(1.),flash);
      col=clamp(col,0.,1.);col=mix(col*12.92,1.055*pow(col,vec3(1./2.4))-.055,step(.0031308,col));
      col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;gl_FragColor=vec4(col,1.);}`,
      {t:T(),bl:T(),b1:T(),b2:T(),ao:T(),useDof:{value:1},useAO:{value:1},ex:{value:1},flash:{value:0},warm:{value:0},time:U.time});
    this.resize();
  }
  resize(){ const c=this.r.domElement,w=view.w=c.clientWidth||innerWidth,h=view.h=c.clientHeight||innerHeight,p=this.pr*this.scale,k=w+'/'+h+'/'+p; if(k===this.key)return; this.key=k; this.r.setPixelRatio(p); this.r.setSize(w,h,false); const W=Math.max(2,w*p|0),H=Math.max(2,h*p|0); this.W=W;this.H=H;
    this.main.setSize(W,H); for(const t of[this.half,this.blur,this.ao,this.ao2])t.setSize(W>>1,H>>1); this.b[0].setSize(W>>2,H>>2);this.b[1].setSize(W>>2,H>>2);this.b[2].setSize(W>>4,H>>4);this.b[3].setSize(W>>4,H>>4); }
  pass(m,t){ this.quad.material=m; this.r.setRenderTarget(t); this.r.render(this.qs,this.qc); }
  render(scene,cam){ const r=this.r; r.info.reset(); r.setRenderTarget(this.main); r.render(scene,cam); const D=this.main.depthTexture,w=this.W,h=this.H,q=this.quality;
    let u=this.mHalf.uniforms; u.t.value=this.main.texture;u.d.value=D;u.near.value=cam.near;u.far.value=cam.far;u.focus.value=this.focus;u.amt.value=1.5*this.dof; this.pass(this.mHalf,this.half);
    if(q>0){u=this.mBlur.uniforms;u.t.value=this.half.texture;u.px.value.set(2/w,2/h);u.rad.value=h/110;this.pass(this.mBlur,this.blur);}
    if(q>0){u=this.mAO.uniforms;u.d.value=D;u.px.value.set(2/w,2/h);u.ip.value.copy(cam.projectionMatrixInverse);u.near.value=cam.near;u.far.value=cam.far;this.pass(this.mAO,this.ao);u=this.mAOb.uniforms;u.t.value=this.ao.texture;u.px.value.set(2/w,2/h);this.pass(this.mAOb,this.ao2);}
    this.mBr.uniforms.t.value=this.half.texture;this.pass(this.mBr,this.b[0]); const g=(a,b,x,y)=>{const u=this.mG.uniforms;u.t.value=a.texture;u.dir.value.set(x,y);this.pass(this.mG,b);};
    g(this.b[0],this.b[1],4/w,0);g(this.b[1],this.b[0],0,4/h);g(this.b[0],this.b[2],16/w,0);g(this.b[2],this.b[3],0,16/h);g(this.b[3],this.b[2],24/w,0);g(this.b[2],this.b[3],0,24/h);
    u=this.mOut.uniforms;u.t.value=this.main.texture;u.bl.value=this.blur.texture;u.b1.value=this.b[0].texture;u.b2.value=this.b[3].texture;u.ao.value=this.ao2.texture;u.useDof.value=q>0?Math.min(1,this.dof*3):0;u.useAO.value=q>0?.9:0;u.ex.value=this.exposure;u.flash.value=this.flash;u.warm.value=this.warm;
    this.pass(this.mOut,null); }
}
