// Every sound is synthesised here: barks, pats, water, chimes and an original generative tune per place.
let ac,master,mus,sfx,rev,on={music:.5,sfx:.9};
export function initAudio(){ if(ac){ac.resume();return;} try{ac=new (window.AudioContext||window.webkitAudioContext)();}catch(e){return;} master=ac.createDynamicsCompressor();master.connect(ac.destination);mus=ac.createGain();sfx=ac.createGain();mus.gain.value=on.music*.5;sfx.gain.value=on.sfx;mus.connect(master);sfx.connect(master);
  rev=ac.createConvolver();const L=ac.sampleRate*1.3|0,b=ac.createBuffer(2,L,ac.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<L;i++)d[i]=(Math.random()*2-1)*(1-i/L)**3;}rev.buffer=b;const rg=ac.createGain();rg.gain.value=.22;rev.connect(rg);rg.connect(master);tick(); }
export function hush(b){ if(ac)b?ac.suspend():ac.resume(); }
export function volume(k,v){on[k]=v;if(ac)(k==='music'?mus:sfx).gain.value=v*(k==='music'?.5:1);}
const env=(g,t,a,p,d)=>{g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(p,t+a);g.gain.exponentialRampToValueAtTime(.0001,t+a+d);};
function tone(f,t,d,p,type='sine',out=sfx,a=.004,f2){const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);env(g,t,a,p,d);o.connect(g);g.connect(out);o.start(t);o.stop(t+a+d+.05);return g;}
let nb;function noise(t,d,p,f,q=1,type='bandpass',f2){if(!nb){nb=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);const x=nb.getChannelData(0);for(let i=0;i<x.length;i++)x[i]=Math.random()*2-1;}const s=ac.createBufferSource(),g=ac.createGain(),b=ac.createBiquadFilter();s.buffer=nb;s.loop=true;b.type=type;b.frequency.setValueAtTime(f,t);if(f2)b.frequency.exponentialRampToValueAtTime(f2,t+d);b.Q.value=q;env(g,t,.008,p,d);s.connect(b);b.connect(g);g.connect(sfx);s.start(t,Math.random()*.5);s.stop(t+d+.1);}
function voice(t,f0,f1,f2,d,p,form=1){const o=ac.createOscillator(),o2=ac.createOscillator(),g=ac.createGain();o.type='sawtooth';o2.type='triangle';for(const x of[o,o2]){x.frequency.setValueAtTime(f0,t);x.frequency.exponentialRampToValueAtTime(f1,t+d*.25);x.frequency.exponentialRampToValueAtTime(f2,t+d);}env(g,t,.012,p,d);for(const[ff,q,a]of[[700*form,4,1],[1500*form,6,.6],[2900*form,7,.2]]){const b=ac.createBiquadFilter(),h=ac.createGain();b.type='bandpass';b.frequency.setValueAtTime(ff*.7,t);b.frequency.linearRampToValueAtTime(ff,t+d*.3);b.frequency.linearRampToValueAtTime(ff*.75,t+d);b.Q.value=q;h.gain.value=a;o.connect(b);o2.connect(b);b.connect(h);h.connect(g);}g.connect(sfx);g.connect(rev);o.start(t);o2.start(t);o.stop(t+d+.1);o2.stop(t+d+.1);}
export function play(n,o={}){ if(!ac||ac.state!=='running')return; const t=ac.currentTime+(o.at||0),p=o.pitch||1; switch(n){
  case'bark':voice(t,330*p,560*p,240*p,.15,.75,1.05*Math.sqrt(p));noise(t,.06,.12,1300,1);break;
  case'yip':voice(t,620*p,980*p,560*p,.11,.45,1.3);break;
  case'whine':voice(t,700*p,980*p,620*p,.55,.16,1.2);break;
  case'howl':voice(t,330*p,620*p,480*p,1.5,.4,.9);break;
  case'sigh':noise(t,.6,.05,700,.8,'bandpass',300);break;
  case'pant':noise(t,.13,.035,1500,1.2);noise(t+.2,.13,.025,1000,1.2);break;
  case'sniff':for(let i=0;i<3;i++)noise(t+i*.13,.07,.07,2600,1.5);break;
  case'pat':noise(t,.07,.05,900,.7,'lowpass');break;
  case'munch':noise(t,.06,.16,1700,1.3);noise(t+.07,.05,.08,900,1);break;
  case'lap':tone(520,t,.05,.10,'sine',sfx,.004,880);noise(t,.04,.05,2400,1);break;
  case'step':noise(t,.03,.03*(o.v||1),1800,1.5);break;
  case'click':tone(620,t,.06,.10,'triangle',sfx,.003,880);break;
  case'open':tone(440,t,.08,.08,'triangle');tone(660,t+.05,.1,.08,'triangle');break;
  case'coin':tone(1180,t,.08,.10,'square');tone(1570,t+.07,.22,.10,'square');break;
  case'good':[0,4,7,12].forEach((s,i)=>{const g=tone(523*2**(s/12),t+i*.07,.35,.13,'triangle');g.connect(rev);});break;
  case'fan':[0,4,7,12,7,12,16].forEach((s,i)=>{const g=tone(392*2**(s/12),t+i*.11,.4,.15,'triangle');g.connect(rev);tone(196*2**(s/12),t+i*.11,.3,.07,'square');});break;
  case'bad':tone(330,t,.16,.12,'triangle',sfx,.004,250);tone(247,t+.16,.25,.12,'triangle',sfx,.004,180);break;
  case'spark':for(let i=0;i<4;i++){const g=tone(1400+Math.random()*1600,t+i*.05,.25,.035);g.connect(rev);}break;
  case'throw':noise(t,.22,.12,600,1,'bandpass',2200);break;
  case'bounce':tone(210*p,t,.09,.22,'sine',sfx,.002,110);break;
  case'squeak':tone(1100,t,.09,.12,'square',sfx,.01,1900);tone(1900,t+.1,.08,.07,'square',sfx,.01,1200);break;
  case'whistle':tone(1900,t,.12,.12,'sine',sfx,.02,2500);tone(2300,t+.16,.26,.12,'sine',sfx,.02,3000);break;
  case'water':noise(t,.3,.07,3200,.6,'highpass');break;
  case'scrub':noise(t,.1,.06,2600,.8,'bandpass',1700);break;
  case'splash':noise(t,.4,.22,1200,.7,'bandpass',500);break;
  case'shutter':noise(t,.03,.25,3500,1);noise(t+.07,.04,.2,2200,1);break;
  case'tick':tone(880,t,.05,.08,'square');break; case'go':tone(1175,t,.4,.12,'square');break;
  case'cheer':for(let i=0;i<9;i++)noise(t+Math.random()*.5,.7,.05,900+Math.random()*900,1.3);break; } }
// ---- music: a small band following chord charts written for this game
const N=m=>440*2**((m-69)/12);
const SONG={ home:{bpm:92,ch:[[60,64,67,71],[57,60,64,67],[53,57,60,64],[55,59,62,65],[60,64,67,71],[52,55,59,62],[53,57,60,64],[55,60,62,67]],mel:[7,-1,4,2,-1,0,2,-1, 4,-1,2,0,-1,-1,-3,-1, 0,2,4,-1,5,-1,4,2, 2,-1,-1,4,-1,-1,-1,-1],sc:[0,2,4,5,7,9,11],k:72,sw:.16},
 park:{bpm:116,ch:[[55,59,62,66],[60,64,67,71],[55,59,62,66],[50,57,60,66],[52,55,59,62],[60,64,67,71],[57,60,64,67],[50,57,62,66]],mel:[0,-1,2,4,-1,2,4,6, -1,5,4,-1,2,-1,0,-1, 4,-1,4,5,-1,4,2,-1, 1,-1,2,1,-1,-1,-1,-1],sc:[0,2,4,5,7,9,11],k:67,sw:.1},
 show:{bpm:132,ch:[[57,62,66,69],[55,59,62,67],[57,62,66,69],[57,61,64,69]],mel:[4,4,-1,4,5,-1,4,2, 1,-1,2,-1,4,-1,-1,-1, 5,5,-1,5,6,-1,5,4, 2,-1,1,-1,0,-1,-1,-1],sc:[0,2,4,5,7,9,11],k:74,sw:0},
 night:{bpm:66,ch:[[53,57,60,64],[52,55,59,62],[50,53,57,60],[48,52,55,59]],mel:[4,-1,-1,2,-1,-1,0,-1, -1,-1,2,-1,-1,-1,-1,-1, 0,-1,-1,1,-1,2,-1,-1, -1,-1,-1,-1,0,-1,-1,-1],sc:[0,2,4,5,7,9,11],k:77,sw:0}};
let song=null,step=0,next=0,seed=1; export function music(n){ if(song!==n){song=n;step=0;next=0;} }
function pl(f,t,d,p,type='triangle'){const g=tone(f,t,d,p,type,mus,.006);g.connect(rev);}
function tick(){ setTimeout(tick,60); if(!ac||!song||ac.state!=='running'||document.hidden)return; const S=SONG[song],e=30/S.bpm; if(next<ac.currentTime)next=ac.currentTime+.05;
  while(next<ac.currentTime+.25){ const i=step%8,bar=(step/8|0),c=S.ch[bar%S.ch.length],t=next+(i%2?S.sw*e:0); const sec=(bar/8|0)%3;
    if(i===0)pl(N(c[0]-12),t,e*3,.22,'sine'); if(i===4)pl(N(c[2]-24+(c[2]-24<36?12:0)),t,e*2,.15,'sine');
    const arp=[0,2,1,3,2,3,1,2][i]; pl(N(c[arp]),t,.5,.055+.02*(i%4===0)); if(song!=='night'&&(i===2||i===6))c.slice(1).forEach((m,k)=>pl(N(m),t+k*.012,.16,.035,'triangle'));
    const m=S.mel[step%S.mel.length]; if(m>=0&&sec!==2||m>=0&&bar%2){const d=(m+(sec===1&&i%3===0?2:0)),o=(d/7|0)*12;const f=N(S.k+S.sc[(d%7+7)%7]+o);pl(f,t,.55,.085,'sine');pl(f*2.001,t,.25,.022,'sine');}
    if(song!=='night'){const s=ac.createBufferSource();if(nb&&(i%2===1||song==='show')){const g=ac.createGain(),b=ac.createBiquadFilter();s.buffer=nb;b.type='highpass';b.frequency.value=7000;env(g,t,.002,.018,.035);s.connect(b);b.connect(g);g.connect(mus);s.start(t,Math.random()*.4);s.stop(t+.08);}}
    step++;next+=e; } }
