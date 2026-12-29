// Fullscreen, plus the iPhone route (Add to Home Screen), and the visible area once browser bars are taken away.
const D=document,R=D.documentElement;
export const phone=/iPhone|iPod/.test(navigator.userAgent), coarse=!!self.matchMedia?.('(pointer:coarse)').matches;
export const installed=()=>navigator.standalone===true||!!self.matchMedia?.('(display-mode:standalone)').matches;
const el=()=>D.fullscreenElement||D.webkitFullscreenElement, req=R.requestFullscreen||R.webkitRequestFullscreen, can=()=>!!req&&(D.fullscreenEnabled??D.webkitFullscreenEnabled??false);
let framed=true;try{framed=self.top!==self;}catch(e){}
export const isFull=()=>!!el(), offer=()=>!installed()&&(can()||(phone&&!framed));
export async function toggle(help){ if(el()){await (D.exitFullscreen||D.webkitExitFullscreen).call(D);return;} if(can()){try{await req.call(R,{navigationUI:'hide'});return;}catch(e){}} if(phone&&!framed)help(); }
export function mark(){ R.classList.toggle('nofs',!offer());R.classList.toggle('isfs',isFull()); }
export function watch(changed){ for(const e of['fullscreenchange','webkitfullscreenchange'])D.addEventListener(e,()=>{mark();changed();});mark();
  // keep the interface inside what is really visible: browser bars and the keyboard both shrink the visual viewport
  const v=self.visualViewport,ui=D.getElementById('ui');const fit=()=>{if(v&&Math.abs(v.scale-1)<.02){const typing=D.activeElement?.tagName==='INPUT',h=typing?v.height:v.height<innerHeight*.75?innerHeight:v.height;ui.style.top=(typing?v.offsetTop:0)+'px';ui.style.height=h+'px';ui.style.bottom='auto';R.style.setProperty('--h',h+'px');}changed();};
  D.addEventListener('focusin',()=>setTimeout(fit,60));D.addEventListener('focusout',()=>setTimeout(fit,60));
  v?.addEventListener('resize',fit);v?.addEventListener('scroll',fit);addEventListener('resize',fit);addEventListener('orientationchange',()=>setTimeout(fit,350));addEventListener('pageshow',fit);if(self.ResizeObserver)new ResizeObserver(fit).observe(D.getElementById('gl'));fit(); }
