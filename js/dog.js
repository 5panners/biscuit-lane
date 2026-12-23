// The puppy: loads a Blender-sculpted body, grows shell fur on it, and animates it with IK + springs.
import * as THREE from 'three';
import { U } from './gfx.js';
const V3=THREE.Vector3,Q4=THREE.Quaternion,M4=THREE.Matrix4,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t;
const cache={};
const b64=(s,T)=>{const b=atob(s),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return new T(a.buffer);};
export async function loadBreed(n){ return cache[n]??=fetch(`dogs/${n}.json`).then(r=>{if(!r.ok)throw Error('Could not load '+n);return r.json();}).then(d=>{
  const p=b64(d.pos,Uint16Array),N=d.nv,pos=new Float32Array(N*3);for(let i=0;i<N*3;i++)pos[i]=p[i]/65535*d.ext+d.lo[i%3];
  d.g={pos,nor:b64(d.nor,Int8Array),comb:b64(d.comb,Int8Array),fa:b64(d.fa,Uint8Array),si:b64(d.si,Uint8Array),sw:b64(d.sw,Uint8Array),idx:b64(d.idx,Uint16Array),cols:d.cols.map(c=>b64(c,Uint8Array))};
  for(const k of['pos','nor','comb','fa','si','sw','idx','cols'])delete d[k]; return d;}); }
// tiling 3D strand texture: R = strand height, G = strand tint, B = soft clump noise
let furTex; function strands(){ if(furTex)return furTex; const S=64,C=15,cs=S/C,d=new Uint8Array(S*S*S*4),pt=[];let sd=11;const R=()=>(sd=(sd*16807)%2147483647)/2147483647;
  for(let i=0;i<C*C*C;i++)pt.push([R(),R(),R(),.45+.55*R(),R()]);
  for(let z=0;z<S;z++)for(let y=0;y<S;y++)for(let x=0;x<S;x++){const cx=x/cs|0,cy=y/cs|0,cz=z/cs|0;let best=0,t=0;for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(let c=-1;c<2;c++){const X=cx+a,Y=cy+b,Z=cz+c,q=pt[((X+C)%C)+((Y+C)%C)*C+((Z+C)%C)*C*C];const dd=Math.hypot(x/cs-X-q[0],y/cs-Y-q[1],z/cs-Z-q[2]),h=(1-dd/.86)*(.55+q[3]*.6)*1.35;if(h>best){best=h;t=q[4];}}
    const i=(x+y*S+z*S*S)*4,w=Math.PI*2/S;d[i]=clamp(best)*255;d[i+1]=t*255;d[i+2]=(.5+.17*(Math.sin(x*w*2+Math.sin(y*w*2)*1.4)+Math.sin(y*w*3+Math.sin(z*w*2))+Math.sin(z*w*2+Math.sin(x*w*3))))*255;d[i+3]=255;}
  furTex=new THREE.Data3DTexture(d,S,S,S);furTex.format=THREE.RGBAFormat;furTex.wrapS=furTex.wrapT=furTex.wrapR=THREE.RepeatWrapping;furTex.minFilter=THREE.LinearMipmapLinearFilter;furTex.magFilter=THREE.LinearFilter;furTex.generateMipmaps=true;furTex.needsUpdate=true;return furTex; }
function furMaterial(u){ const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:0,envMapIntensity:.9}); m.alphaToCoverage=true;
  m.onBeforeCompile=s=>{ Object.assign(s.uniforms,u,{uTime:U.time,uWind:U.wind,uTouch:U.touch}); 
    s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
      attribute float aShell;attribute vec3 aComb;attribute vec4 aFA;uniform float uFur,uTime,uWind,uWet;uniform vec3 uPush;uniform vec4 uTouch;varying vec3 vB;varying float vH,vAO,vLen,vSoap;varying vec3 vC;`)
    .replace('#include <begin_vertex>',`float fl=aFA.x*uFur;vH=aShell;vAO=aFA.y;vLen=fl;vB=position;
      vec3 cb=aComb;float bend=.42+uWet*.5;
      vec3 transformed=position+(normal*(1.-.32*aShell-.55*uWet*aShell)+cb*bend*aShell)*fl*aShell;`)
    .replace('#include <skinning_vertex>',`#include <skinning_vertex>
      vC=normalize(mat3(modelMatrix)*(cb+normal*.2));
      vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz;
      float tk=smoothstep(uTouch.w,uTouch.w*.2,distance(wp,uTouch.xyz));
      transformed-=objectNormal*fl*aShell*tk*.75;
      transformed+=(uPush+vec3(sin(uTime*2.1+wp.x*5.+wp.y*3.),-.7,cos(uTime*1.7+wp.z*5.))*.10*uWind)*fl*aShell*aShell;`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      uniform mediump sampler3D uTex;uniform float uDens,uCurl,uWet,uFoam,uDirt;varying vec3 vB;varying float vH,vAO,vLen;varying vec3 vC;`)
    .replace('#include <color_fragment>',`#include <color_fragment>
      vec3 fp=vB*uDens;fp+=uCurl*.10*sin(vB.yzx*70.)*(.4+vH);
      vec4 st=texture(uTex,fp);float cl=texture(uTex,vB*uDens*.13).b;
      float tall=st.r*mix(1.,.62+.6*cl,.7);
      float cu=0.;if(uCurl>.5){vec4 c2=texture(uTex,vB*uDens*.26);cu=c2.r;tall=mix(tall,c2.r*1.25,.6);}
      float keep=vH<.01?1.:clamp((tall-vH)/max(fwidth(tall),.02)+.5,0.,1.);
      if(keep<.04)discard;diffuseColor.a=keep;
      float sh=mix(.58,1.26,pow(vH,.75));sh=mix(1.,sh,clamp(vLen*42.,.25,1.));
      diffuseColor.rgb*=sh*(.86+.28*st.g)*mix(.45,1.,vAO);
      if(uCurl>.5)diffuseColor.rgb*=.7+.5*cu;
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.55,uWet*.8);
      float dn=smoothstep(.62-.3*uDirt,.75,texture(uTex,vB*1.7).b+.25*(1.-vB.y))*uDirt;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.10,.06),dn*.6);
      if(uFoam>.01){vec4 b1=texture(uTex,vB*3.1+.3),b2=texture(uTex,vB*7.+.1);float fm=b1.b*.5+b2.b*.35+b1.r*.35+vB.y*.12;float fo=smoothstep(1.02-.85*uFoam,1.12-.85*uFoam,fm);float cell=.80+.32*b1.r;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.90,.95,1.)*cell,fo*.94);}`)
    .replace('#include <opaque_fragment>',`
      {vec3 vd=normalize(vViewPosition);vec3 tv=normalize((viewMatrix*vec4(vC,0.)).xyz);float nv=clamp(dot(normal,vd),0.,1.);
      float rim=pow(1.-nv,3.)*(.25+.75*vH);outgoingLight+=diffuseColor.rgb*rim*uRim;
      #if NUM_DIR_LIGHTS>0
      vec3 hl=normalize(directionalLights[0].direction+vd);float th=dot(tv,hl);float sp=pow(max(0.,sqrt(max(0.,1.-th*th))),42.-20.*uWet);
      float sd=clamp(dot(normal,directionalLights[0].direction)*.6+.4,0.,1.);outgoingLight+=(diffuseColor.rgb*.8+.04)*sp*sd*vH*directionalLights[0].color*(.10+.35*uWet);
      #endif
      }
      #include <opaque_fragment>`).replace('varying vec3 vC;','varying vec3 vC;uniform float uRim;'); };
  return m; }
// closed-eye line: a tapered arc lying on the lid
const lashGeo=R=>{const pts=[];for(let i=0;i<=20;i++){const x=(i/20*2-1)*.80,y=.20-.42*x*x;pts.push(new THREE.Vector3(x,y,Math.sqrt(Math.max(.02,1-x*x-y*y))).multiplyScalar(R));}
  const c=new THREE.CatmullRomCurve3(pts),g=new THREE.TubeGeometry(c,28,R*.075,8),p=g.attributes.position,v=new THREE.Vector3;
  for(let i=0;i<=28;i++){const o=c.getPointAt(i/28),k=Math.pow(Math.sin(Math.PI*(.06+.88*i/28)),.6);for(let j=0;j<=8;j++){const q=i*9+j;v.fromBufferAttribute(p,q).sub(o).multiplyScalar(k).add(o);p.setXYZ(q,v.x,v.y,v.z);}}
  // the arc is mirrored for sleepy eyes, so light it from both sides
  return g;};
const eyeV=`varying vec3 vL,vN,vP;void main(){vL=normalize(position);vec4 p=modelViewMatrix*vec4(position,1.);vP=p.xyz;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*p;}`;
const eyeF=`varying vec3 vL,vN,vP;uniform vec3 iris;uniform vec2 gaze;uniform float light,pupil;
void main(){vec3 n=normalize(vN),v=normalize(-vP);vec2 q=vL.xy-gaze;if(vL.z<0.)q*=4.;float r=length(q);
 float a=atan(q.y,q.x);float fib=.85+.15*sin(a*38.+sin(a*11.)*3.);
 vec3 ir=mix(iris*2.,iris*.30,smoothstep(-.6,.30,q.y))*fib;ir*=mix(1.,.3,smoothstep(.62,.84,r));
 vec3 c=mix(ir,vec3(.012,.008,.01),smoothstep(pupil+.045,pupil-.03,r));
 c=mix(c,vec3(.30,.22,.20),smoothstep(.88,1.,r));c*=light;
 float f=pow(1.-max(dot(n,v),0.),4.);c+=vec3(.55,.65,.8)*f*.35*light;
 vec2 h=n.xy;float h1=smoothstep(.23,.18,length((h-vec2(-.27,.36))*vec2(1.,.9)));float h2=smoothstep(.10,.06,length(h-vec2(.30,-.24)));float h3=smoothstep(.09,.05,length(h-vec2(.02,.50)));
 c+=vec3(1.)*(h1*1.5+h2*.7+h3*.5)*(.45+.55*light);
 gl_FragColor=vec4(c,1.);}`;
// ---- poses -------------------------------------------------------------------------------------
const Z={by:0,bz:0,bx:0,bp:0,br:0,byaw:0,sp:0,sy:0,cp:0,np:0,ny:0,hp:0,hy:0,hr:0,jaw:0,tong:0,lid:0,smile:0,ear:0,tu:0,ta:.25,ts:7,ls:0,
 flx:0,fly:0,flz:0,frx:0,fry:0,frz:0,hlx:0,hly:0,hlz:0,hrx:0,hry:0,hrz:0,ma:0,fp:0,hpw:0};
const KEYS=Object.keys(Z);
export const POSES={
 stand:d=>({}),
 sit:d=>{const r=d.sitR;return{by:-(d.hip-.165),bz:-.05,bp:-.82*r,sp:.10*r,cp:.22*r,np:.34*r,hp:.22*r,flz:(-.09-.05*d.lk)*r,frz:(-.09-.05*d.lk)*r,hlx:.045,hrx:.045,hlz:.10+.06*d.lk,hrz:.10+.06*d.lk,ma:1.32,tu:.75*r};},
 down:d=>({by:-(d.hip-.145),bp:.02,np:-.15,hp:.1,flz:.17,frz:.17,flx:.015,frx:.015,hlx:.07,hrx:.07,hlz:.15,hrz:.15,ma:1.4,tu:.3}),
 sleep:d=>({by:-(d.hip-.135),bp:.04,br:.10,sy:.22,np:.62,hp:-.18,hr:.12,ny:.3,flz:.16,frz:.12,hlx:.07,hrx:.05,hlz:.16,hrz:.14,ma:1.4,lid:1,ta:0,ear:-.5,tu:-.2}),
 belly:d=>({by:-(d.hip-.175),bp:-.10,br:Math.PI,np:.75,hp:.35,ls:1,flz:.05,frz:.03,fly:.13,fry:.10,hly:.14,hry:.12,hlx:.07,hrx:.07,hlz:.05,hrz:.08,ma:-.5,fp:1.1,hpw:.7,jaw:.45,tong:.6,smile:1,lid:.25,ta:.5}),
 beg:d=>({by:-(d.hip-.18),bz:-.02,bp:-1.32,sp:-.05,cp:.18,np:.55,hp:.5,ls:0,flz:-.02,frz:-.02,fly:.36,fry:.36,hlx:.05,hrx:.05,hlz:.11,hrz:.11,ma:1.35,fp:1.2,tu:.9}),
 bow:d=>({by:.02,bp:.46,np:-.45,hp:-.2,flz:.20,frz:.20,ta:.7,ts:15,tu:.4,jaw:.4,tong:.4,smile:1}),
 dead:d=>({by:-(d.hip-.125),br:1.45,np:.05,ls:1,flz:.06,frz:.02,fly:.03,fry:.02,hlz:.05,hrz:.02,ma:-.1,lid:.9,tong:.8,jaw:.25,ta:0}),
 stretch:d=>({by:.01,bp:.40,flz:.24,frz:.24,np:-.62,hp:-.25,lid:.9,jaw:.9,tong:.5}),
};
const tmp=new V3,tmp2=new V3,q1=new Q4,q2=new Q4,q3=new Q4,m1=new M4,EU=new THREE.Euler;
const AX=new V3(1,0,0);
export class Dog{
  constructor(d,coat=0,o={}){ this.d=d; this.g=new THREE.Group; this.shells=o.shells||20; this.scale=o.scale||1; this.g.scale.setScalar(this.scale);
    this.pose={...Z}; this.tgt={...Z}; this.base='stand'; this.overlay=null; this.speed=0; this.phase=0; this.yaw=0; this.t=Math.random()*20; this.rate=7; this.wag=.4; this.happy=.4; this.blink=1+Math.random()*3; this.blinkV=0; this.look=null; this.lookW=0; this.ly=0;this.lp=0;this.jumpY=0;this.vy=0; this.tilt=0; this.tail=[0,0,0,0];this.earS=[0,0,0,0]; this.prev=new V3; this.push=new V3; this.panting=0; this.acts=[];
    this.info=d.info; this.hip=d.bones[0].w[1]; this.lk=this.hip/.43;
    // short legs cannot reach the floor from a steep sit, so long low dogs sit flatter
    { const f=d.bones.find(b=>b.n==='fuL').w[2]-d.bones[0].w[2]; this.sitR=this.lk>.9?1:clamp((Math.asin(clamp((this.hip-.165)/f,0,.9))*1.235+.05)/.82,.25,1); }
    this.build(coat); }
  build(coat){ const d=this.d,B=d.bones; this.b={}; const bones=B.map(x=>{const b=new THREE.Bone;b.name=x.n;b.rotation.order='YXZ';this.b[x.n]=b;return b;}); this.bind={}; 
    B.forEach((x,i)=>{const p=x.p<0?[0,0,0]:B[x.p].w;bones[i].position.set(x.w[0]-p[0],x.w[1]-p[1],x.w[2]-p[2]);this.bind[x.n]=new V3(...x.w);if(x.p>=0)bones[x.p].add(bones[i]);else this.g.add(bones[i]);});
    this.root0=bones[0].position.clone(); this.g.updateMatrixWorld(true); const inv=B.map(x=>new M4().makeTranslation(-x.w[0],-x.w[1],-x.w[2])); this.skel=new THREE.Skeleton(bones,inv);
    const G=d.g,mk=(g)=>{g.setAttribute('position',new THREE.BufferAttribute(G.pos,3));g.setAttribute('normal',new THREE.BufferAttribute(G.nor,3,true));g.setAttribute('aComb',new THREE.BufferAttribute(G.comb,3,true));g.setAttribute('aFA',new THREE.BufferAttribute(G.fa,4,true));g.setAttribute('skinIndex',new THREE.BufferAttribute(G.si,4));g.setAttribute('skinWeight',new THREE.BufferAttribute(G.sw,4,true));g.setAttribute('color',this.colAttr=new THREE.BufferAttribute(this.linCol(coat),3,true));g.setIndex(new THREE.BufferAttribute(G.idx,1));return g;};
    const g=mk(new THREE.InstancedBufferGeometry); g.setAttribute('aShell',new THREE.InstancedBufferAttribute(new Float32Array(32),1)); this.geo=g; 
    this.u={uTex:{value:strands()},uFur:{value:d.furMax},uDens:{value:d.fur<.025?13:d.curl?8:10.5},uCurl:{value:d.curl},uWet:{value:0},uFoam:{value:0},uDirt:{value:0},uPush:{value:new V3},uRim:{value:.55}};
    const m=this.mesh=new THREE.SkinnedMesh(g,furMaterial(this.u)); m.frustumCulled=false; m.receiveShadow=true; m.bind(this.skel,new M4()); this.g.add(m); this.setShells(this.shells);
    const sg=mk(new THREE.BufferGeometry); const sm=new THREE.SkinnedMesh(sg,new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false})); sm.castShadow=true; sm.frustumCulled=false; sm.bind(this.skel,new M4()); this.g.add(sm); this.shadow=sm;
    // face
    const hb=B[8]?.n==='head'?null:null, H=this.b.head,h0=this.bind.head,r=d.eyeR; this.eyes=[]; this.lids=[]; this.lash=[]; const col=G.cols[coat]; 
    d.eyes.forEach((e,i)=>{ const eg=new THREE.Group; eg.position.set(e[0]-h0.x,e[1]-h0.y,e[2]-h0.z); eg.rotation.set(-.03,(i?-1:1)*.30,0); H.add(eg);
      const mat=new THREE.ShaderMaterial({vertexShader:eyeV,fragmentShader:eyeF,uniforms:{iris:{value:new THREE.Color(this.irisColor(coat))},gaze:{value:new THREE.Vector2},light:Dog.light,pupil:{value:.50}}});
      const em=new THREE.Mesh(new THREE.SphereGeometry(r,32,24),mat); eg.add(em); this.eyes.push(mat);
      const c=this.sample(e[0]*1.25,e[1]+r*1.7,e[2]); const lm=new THREE.MeshStandardMaterial({color:c.clone().multiplyScalar(1.08).lerp(new THREE.Color(1,.93,.84),.10),roughness:1,side:THREE.DoubleSide});
      const lg=new THREE.SphereGeometry(r*1.075,28,14,0,Math.PI*2,0,Math.PI/2), up=new THREE.Mesh(lg,lm), lo=new THREE.Mesh(lg,lm); eg.add(up,lo); this.lids.push([up,lo]);
      const lash=new THREE.Mesh(lashGeo(r*1.085),new THREE.MeshStandardMaterial({color:c.clone().lerp(new THREE.Color(0x2a1511),.82),roughness:.7,side:THREE.DoubleSide})); lash.visible=false; eg.add(lash); this.lash.push([lash,eg]); });
    // nose
    const ng=new THREE.SphereGeometry(1,28,20),np=ng.attributes.position; for(let i=0;i<np.count;i++){let x=np.getX(i),y=np.getY(i),z=np.getZ(i);x*=1+.28*y;y*=.82-.12*Math.abs(x);if(z>0){const n=Math.exp(-((Math.abs(x)-.42)**2*26+(y+.02)**2*30));z-=n*.55;z-=Math.exp(-(x*x)*160)*.10*(y<.15?1:0);}np.setXYZ(i,x,y,z);} ng.computeVertexNormals();
    const pugF=d.muz<.5?.86:1,ns=.036*d.hs*(.75+.25*d.muzW)*pugF; const nose=this.nose=new THREE.Mesh(ng,new THREE.MeshPhysicalMaterial({color:this.noseColor(coat),roughness:.38,clearcoat:.8,clearcoatRoughness:.25})); nose.scale.set(ns*1.08,ns,ns*.72); nose.position.set(d.nose[0]-h0.x,d.nose[1]-h0.y+.004,d.nose[2]-h0.z+.001); nose.rotation.x=-.12; H.add(nose);
    // tongue
    const tg=new THREE.CapsuleGeometry(.5,1,8,20);tg.rotateX(Math.PI/2);const tp=tg.attributes.position;for(let i=0;i<tp.count;i++){let x=tp.getX(i),y=tp.getY(i),z=tp.getZ(i)+1;y=y*.26-(Math.exp(-x*x*50)*.05*(y>0?1:0));y-=Math.max(0,z-.9)**2*.36;tp.setXYZ(i,x,y,z/2);}tg.computeVertexNormals();
    const J=this.b.jaw,j0=this.bind.jaw; this.tongue=new THREE.Mesh(tg,new THREE.MeshPhysicalMaterial({color:'#e8707c',roughness:.45,clearcoat:.4})); this.tongue.position.set(0,d.headC[1]-.093*d.hs-j0.y,d.headC[2]+.055*d.hs-j0.z); J.add(this.tongue);
    // soft contact shadow
    this.blob=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:Dog.blobTex(),transparent:true,depthWrite:false,color:'#2a1510',opacity:.42})); this.blob.rotation.x=-Math.PI/2; this.blob.position.y=.006; this.blob.renderOrder=-1; this.g.add(this.blob);
    this.legs=['L','R'].flatMap(s=>[this.leg('fu'+s,'fl'+s,'fp'+s,null,s,'f'),this.leg('hu'+s,'hl'+s,'hm'+s,'hp'+s,s,'h')]); this.apply(0,true); }
  irisColor(c){ const n=this.d.name; return n==='husky'?(c===1?'#8a5a22':'#4f9fd0'):n==='dalmatian'&&c===0?'#5a3418':'#74401c'; }
  noseColor(c){ const n=this.d.name; return (n==='beagle'||n==='dachshund')&&c===2||n==='dalmatian'&&c===1||n==='poodle'&&c===2||n==='husky'&&c===1?'#5c3428':'#1d1518'; }
  linCol(i){const s=this.d.g.cols[i],o=new Uint16Array(s.length);for(let k=0;k<s.length;k++){const c=s[k]/255;o[k]=(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)*65535;}return o;}
  sample(x,y,z){const p=this.d.g.pos,c=this.colAttr.array;let b=9,k=0;for(let i=0;i<p.length;i+=3){const e=(p[i]-x)**2+(p[i+1]-y)**2+(p[i+2]-z)**2;if(e<b){b=e;k=i;}}return new THREE.Color(c[k]/65535*.8,c[k+1]/65535*.8,c[k+2]/65535*.8);}
  setShells(n){ this.shells=n; const a=this.geo.attributes.aShell; for(let i=0;i<n;i++)a.array[i]=n>1?i/(n-1)*.96:0; a.needsUpdate=true; this.geo.instanceCount=n; }
  leg(u,l,f,p,s,k){ const B=this.bind,o={u:this.b[u],l:this.b[l],f:this.b[f],p:p&&this.b[p],s:s==='L'?1:-1,k,key:(k==='f'?'f':'h')+s.toLowerCase()}; o.S=B[u].clone();o.K=B[l].clone();o.A=B[f].clone();o.T=p?B[p].clone():null; o.d1=o.K.clone().sub(o.S);o.l1=o.d1.length();o.d1.normalize();o.d2=o.A.clone().sub(o.K);o.l2=o.d2.length();o.d2.normalize(); if(p)o.meta=o.T.clone().sub(o.A); 
    o.hint=k==='f'?new V3(o.s*.12,-.25,-1).normalize():new V3(o.s*.35,.25,1).normalize(); const par=k==='f'?B.chest:B.hips; o.off=o.S.clone().sub(par); return o; }
  solve(L,cm,cq,P,mb){ // cm,cq: parent matrix/quaternion in dog space
    const k=L.key,ls=P.ls,s=L.s, tx=P[k+'x']*s,ty=P[k+'y'],tz=P[k+'z']; const end=L.T||L.A; 
    const G=tmp.set(end.x+tx,end.y+ty,end.z+tz); if(L.ph)G.add(L.ph);
    // body-space target for belly-up style poses
    if(ls>.001){const Bt=tmp2.copy(G).sub(this.root0).applyMatrix4(this.rootM);G.lerp(Bt,ls);}
    const desired=q3.setFromAxisAngle(AX,L.T?P.ma+(L.pm||0):P.fp+(L.pm||0)); if(ls>.001){const w=q2.copy(this.rootQ).multiply(desired);desired.slerp(w,ls);}
    if(L.T){ G.sub(tmp2.copy(L.meta).applyQuaternion(desired)); }
    const iq=q1.copy(cq).invert(); const T=G.applyMatrix4(m1.copy(cm).invert()).sub(L.off); // vector from joint to ankle in parent space
    let D=T.length();const mx=(L.l1+L.l2)*.999,mn=Math.abs(L.l1-L.l2)+.01;const Dc=clamp(D,mn,mx);T.multiplyScalar(1/D);D=Dc;
    const ca=clamp((L.l1*L.l1+D*D-L.l2*L.l2)/(2*L.l1*D),-1,1),sa=Math.sqrt(1-ca*ca); const H=tmp2.copy(L.hint);H.addScaledVector(T,-H.dot(T)).normalize();
    const kx=(T.x*ca+H.x*sa),ky=(T.y*ca+H.y*sa),kz=(T.z*ca+H.z*sa); const ax=T.x*D-kx*L.l1,ay=T.y*D-ky*L.l1,az=T.z*D-kz*L.l1;
    L.u.quaternion.setFromUnitVectors(L.d1,tmp.set(kx,ky,kz).normalize()); const uq=L._uq||(L._uq=new Q4); uq.copy(L.u.quaternion);
    const inv=q2.copy(uq).invert(); L.l.quaternion.setFromUnitVectors(L.d2,tmp.set(ax,ay,az).normalize().applyQuaternion(inv));
    // foot orientation
    const lower=uq.premultiply(cq).multiply(L.l.quaternion); L.f.quaternion.copy(lower.invert()).multiply(desired);
    if(L.p){ const w=q2.setFromAxisAngle(AX,P.hpw+(L.pp||0)); if(ls>.001){const r=q1.copy(this.rootQ).multiply(w);w.slerp(r,ls);} L.p.quaternion.copy(desired.invert()).multiply(w); } }
  act(fn,dur,o={}){ return new Promise(res=>{ this.overlay?.res?.(false); this.overlay={fn,dur,t:0,res,...o}; }); }
  cancel(){ this.overlay?.res?.(false); this.overlay=null; }
  touchBlink(){ this.blink=0; }
  update(dt,wpos){ dt=Math.min(dt,.05); this.t+=dt; const T=this.tgt; Object.assign(T,Z,POSES[this.base](this)); const t=this.t;
    // life: breathing, wagging, weight shift
    const br=Math.sin(t*(this.base==='sleep'?1.5:2.6+this.panting*9)); this.breath=br; T.cp+=br*.010; T.np+=br*.008; if(this.base!=='sleep'){T.sy+=Math.sin(t*.7)*.03;T.hr+=this.tilt+Math.sin(t*.43)*.03;}
    if(this.base!=='sleep'&&this.base!=='dead'){T.ta=Math.max(T.ta,this.wag*.75);T.ts=7+this.wag*9;T.smile=Math.max(T.smile,this.happy*.7);T.jaw=Math.max(T.jaw,this.panting*(.36+.06*Math.sin(t*14)),this.happy>.75?.28:0);T.tong=Math.max(T.tong,this.panting*.8,this.happy>.75?.35:0);T.ear+=(this.alert||0)*.6;}
    let rate=this.rate;
    // gait
    const v=this.speed; for(const L of this.legs){(L.ph??=new V3).set(0,0,0);L.pm=0;L.pp=0;}
    if(v>.05&&this.base==='stand'){ const run=clamp((v-1.6)/1.4),st=lerp(.16,.36,clamp(v/3))*(.6+.4*this.lk); this.phase+=dt*v/(st*lerp(2.1,3.2,run)); const ph=this.phase%1,k=clamp(v/.5);
      const trot={fl:0,hr:.05,fr:.5,hl:.55},gal={fl:.0,fr:.12,hl:.52,hr:.62};
      for(const L of this.legs){ const o=lerp(trot[L.key],gal[L.key],run),p=(ph+o)%1,sw=lerp(.42,.58,run); let z,y=0,pm=0; if(p<1-sw){z=lerp(st/2,-st/2,p/(1-sw));}else{const s=(p-1+sw)/sw;z=lerp(-st/2,st/2,s*s*(3-2*s));y=Math.sin(s*Math.PI)*lerp(.055,.11,run);pm=Math.sin(s*Math.PI)*(1-s*.6)*.9;} L.ph.set(0,y*k,z*k);L.pm=pm*k*(L.k==='h'?.6:1);L.pp=pm*.7*k; }
      T.by+=Math.sin(ph*Math.PI*4+.6)*.012*k*(1-run)+run*Math.sin(ph*Math.PI*2)*.035; T.bp+=run*Math.sin(ph*Math.PI*2+1.3)*.13; T.sp+=run*Math.sin(ph*Math.PI*2+2.2)*.16; T.br+=Math.sin(ph*Math.PI*2)*.03*(1-run); T.np-=T.bp*.6; T.hp+=Math.sin(ph*Math.PI*4)*.03; T.ta=Math.max(T.ta,.35); T.ear-=run*.7; rate=16; if(run>.5){T.jaw=Math.max(T.jaw,.35);T.tong=Math.max(T.tong,.5);T.smile=1;} }
    const o=this.overlay; if(o){ o.t+=dt; const k=clamp(Math.min(o.t/.18,(o.dur-o.t)/.18)); o.fn(T,o.t,o.dur,this,k); rate=o.rate||14; if(o.t>=o.dur){this.overlay=null;o.res(true);} }
    // hop physics
    if(this.vy||this.jumpY>0){ this.vy-=9.5*dt; this.jumpY=Math.max(0,this.jumpY+this.vy*dt); if(this.jumpY===0)this.vy=0; T.bp-=clamp(this.vy*.16,-.35,.35); }
    // look-at
    let wy=0,wp=0; if(this.look&&this.base!=='sleep'&&this.base!=='dead'){ this.b.neck.getWorldPosition(tmp); const l=tmp2.copy(this.look).sub(tmp); const y=Math.atan2(l.x,l.z)-this.yaw; wy=Math.atan2(Math.sin(y),Math.cos(y)); wp=-Math.atan2(l.y-.12*this.scale,Math.hypot(l.x,l.z)); if(Math.abs(wy)>2.2)wy=0; wy=clamp(wy,-1.15,1.15); wp=clamp(wp,-.85,.7); if(this.base==='belly'){wy=0;wp=0;} }
    this.ly=lerp(this.ly,wy,1-Math.exp(-dt*6)); this.lp=lerp(this.lp,wp,1-Math.exp(-dt*6));
    const nl=o?.noLook?0:1; T.ny+=this.ly*.45*nl; T.hy+=this.ly*.5*nl; T.np+=this.lp*.3*nl; T.hp+=this.lp*.6*nl; T.hr-=this.ly*.10*nl;
    this.blink-=dt; if(this.blink<0){this.blinkV=1;this.blink=1.5+Math.random()*4;} this.blinkV=Math.max(0,this.blinkV-dt*7); 
    const e=1-Math.exp(-dt*rate); for(const k of KEYS)this.pose[k]+=(T[k]-this.pose[k])*e; this.apply(dt); }
  apply(dt,first){ const P=this.pose,b=this.b,t=this.t; const R=b.hips; R.position.set(this.root0.x+P.bx,this.root0.y+P.by+(this.jumpY/this.scale),this.root0.z+P.bz);
    // rolls turn about the body centre rather than the hip joint
    EU.set(P.bp,P.byaw,0,'YXZ'); R.quaternion.setFromEuler(EU); q1.setFromAxisAngle(tmp.set(0,0,1),P.br); R.quaternion.multiply(q1);
    b.spine.rotation.set(P.sp,P.sy,0); b.chest.rotation.set(P.cp,P.sy*.6,0); b.neck.rotation.set(P.np,P.ny,0); b.head.rotation.set(P.hp,P.hy,P.hr); b.jaw.rotation.x=P.jaw*.62; const bs=1+(this.breath||0)*.012; b.chest.scale.set(bs,bs,1);
    R.updateMatrix(); b.spine.updateMatrix(); b.chest.updateMatrix(); this.rootM=(this.rootM||new M4).copy(R.matrix); this.rootQ=(this.rootQ||new Q4).copy(R.quaternion);
    const cm=(this._cm||(this._cm=new M4)).multiplyMatrices(R.matrix,b.spine.matrix).multiply(b.chest.matrix),cq=(this._cq||(this._cq=new Q4)).copy(R.quaternion).multiply(b.spine.quaternion).multiply(b.chest.quaternion);
    const jy=this.jumpY/this.scale; for(const L of this.legs){ if(jy>0){L.ph??=new V3;L.ph.y+=jy*.86;L.ph.z+=(L.k==='f'?1:-1)*Math.min(.1,jy*.3);} if(L.k==='f')this.solve(L,cm,cq,P); else this.solve(L,this.rootM,this.rootQ,P); }
    // tail
    const curl=this.d.tail==='curl'?.45:1,wg=Math.sin(t*P.ts)*P.ta; for(let i=0;i<4;i++){const k=b['tail'+i];const w=Math.sin(t*P.ts-i*.65)*P.ta*(.55+.18*i)*curl;k.rotation.set(P.tu*(i?-.12:-.45)*(this.d.tail==='curl'?.3:1),w,w*.2);} b.hips.rotation.z; 
    // ears: posture + springy inertia
    const v=this.push,up=this.d.ear==='point'||this.d.ear==='bat',lg=this.d.ear==='long'||this.d.ear==='flop'; ['L','R'].forEach((s,i)=>{const g=i?-1:1,a=b['ear1'+s],c=b['ear2'+s];const sp=this.earS;const f=clamp(-(this.vyw||0)*.05,-.8,.8);sp[i]=lerp(sp[i],f+v.z*.0,.2);
      const flick=Math.max(0,Math.sin(t*.9+i*2.3)-.985)*40*Math.sin(t*40)*.2; if(up){a.rotation.set(-.35*Math.max(0,-P.ear)*1.6-this.happy*.12+flick+P.hp*.05,0,-g*(this.happy*.16-Math.min(0,P.ear)*.55));c.rotation.set(sp[i]*.3,0,0);}else{ // hanging ears: gravity keeps them pointing down, a spring lets them swing
        const H=this.hang||(this.hang=[0,1].map(()=>({o:0,ov:0,x:0,xv:0,t:0}))),h=H[i],dd=Math.min(.033,dt||.016),roll=(P.br>2?0:P.br)+P.hr,pitch=clamp(P.bp+P.np+P.hp,-1,1.3);
        if(!i){const y=P.by+this.jumpY/this.scale;this.eVy=lerp(this.eVy||0,clamp((y-(this.eY??y))/dd,-3,3),.5);this.eY=y;}
        const out=P.br>2?.95:clamp(-g*roll*.8,-.10,.8)+Math.max(0,P.ear)*.22+clamp(-this.eVy*.5,-.1,.7)+Math.abs(sp[i])*.5+Math.abs(flick)*.8,swing=clamp(-pitch*.55,-.55,.5)+Math.max(0,-P.ear)*.42*(lg?1:.4);
        for(let n=0;n<2;n++){const q=dd/2;h.ov+=((out-h.o)*150-h.ov*13)*q;h.o+=h.ov*q;h.xv+=((swing-h.x)*130-h.xv*12)*q;h.x+=h.xv*q;} h.o=clamp(h.o,-.12,1.2); h.t=lerp(h.t,h.o,.18);
        const k=lg?1:.45; a.rotation.set(h.x*k,0,g*h.o*k); c.rotation.set(h.x*.3*k,0,g*clamp((h.t-h.o)*1.1,-.12,.5)*k); } });
    // face
    const lid=clamp(Math.max(P.lid,this.blinkV>.0?Math.sin(Math.min(1,this.blinkV)*Math.PI):0)),sq=clamp(P.smile)*.3; this.lids.forEach(([u,l],i)=>{const s=i?-1:1;u.rotation.set(lerp(-1.02,1.42,lid)+sq*.5,0,-s*.10);l.rotation.set(Math.PI-lerp(-1.1,.18,Math.max(sq*1.6,lid*.9)),0,0);u.visible=l.visible=true;}); this.happyLid=P.smile>.35&&this.base!=='sleep'; this.lash.forEach(([m,g])=>{m.visible=lid>.5;m.scale.y=this.happyLid?1:-1;m.position.y=this.happyLid?0:-this.d.eyeR*.12;g.scale.z=lerp(1,.62,clamp((lid-.4)/.5));});
    const gx=clamp(this.ly*.22,-.2,.2),gy=clamp(-this.lp*.2,-.16,.16); this.eyes.forEach((m,i)=>{m.uniforms.gaze.value.set(gx+(i?.06:-.06),gy+.0);}); 
    const h=this.d.hs,tl=P.tong; this.tongue.visible=P.jaw>.06||tl>.1; this.tongue.scale.set(.054*h*this.d.muzW,.05*h,(.06+.05*this.d.muz+.085*tl)*h); this.tongue.rotation.x=.05+tl*.22;
    // blob + fur inertia
    const by=this.jumpY; this.blob.scale.set(.62*(1+by),.62+Math.abs(this.info.zF-this.info.zB)*1.25,1); this.blob.material.opacity=.5/(1+by*2.2); this.blob.position.y=.006/this.scale;
    if(dt>0){ const w=this.g.position; tmp.copy(w).sub(this.prev).divideScalar(dt); this.prev.copy(w); if(tmp.lengthSq()>200)tmp.set(0,0,0); tmp.y+=this.vy*.6; this.vyw=tmp.y; const c=Math.cos(-this.yaw),s=Math.sin(-this.yaw),x=tmp.x*c+tmp.z*s,z=-tmp.x*s+tmp.z*c; this.push.lerp(tmp2.set(-x,-tmp.y,-z).multiplyScalar(.14).clampLength(0,.7),.18); this.u.uPush.value.copy(this.push).y-=.12; }
    this.g.rotation.y=this.yaw; }
  // world-space hit spheres for petting
  zones(){ const o=[],s=this.scale,add=(n,b,r,y=0,z=0)=>{const p=this.b[b].localToWorld(new V3(0,y,z));o.push({n,p,r:r*s});}; add('head','head',.19*this.d.hs,.11,.04);add('muzzle','head',.085,.04,.2);add('back','spine',.17);add('back','chest',.175,0,.05);add('rump','hips',.165);add('earL','ear2L',.075);add('earR','ear2R',.075);add('tail','tail2',.08);add('pawL','fpL',.075,-.03);add('pawR','fpR',.075,-.03);add('leg','hmL',.07);add('leg','hmR',.07);add('chin','neck',.13);return o; }
  dispose(){ this.geo.dispose(); this.shadow.geometry.dispose(); this.mesh.material.dispose(); this.g.removeFromParent(); }
}
Dog.light={value:1}; let bt; Dog.blobTex=()=>{if(bt)return bt;const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,4,64,64,62);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.45,'rgba(255,255,255,.62)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128);return bt=new THREE.CanvasTexture(c);};
