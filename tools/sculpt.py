# Biscuit Lane puppy sculptor. Run: blender -b --factory-startup -P sculpt.py -- outdir [breed ...]
# Coordinates while sculpting: x right, y up, z forward (game space).
import sys, json, base64, math, os
import numpy as np, openvdb as vdb
OUT=sys.argv[sys.argv.index('--')+1]; ONLY=sys.argv[sys.argv.index('--')+2:]
V=lambda *a:np.array(a,dtype=np.float32)
def norm(v): return v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-9)
def sst(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def hexc(h): h=h.lstrip('#'); return V(*[int(h[i:i+2],16)/255 for i in (0,2,4)])
rng=np.random.default_rng(7); LAT=rng.random((32,32,32)).astype(np.float32)
def noise(p):
    i=np.floor(p).astype(int); f=p-i; f=f*f*(3-2*f); r=0
    for dx in(0,1):
        for dy in(0,1):
            for dz in(0,1):
                w=(f[...,0] if dx else 1-f[...,0])*(f[...,1] if dy else 1-f[...,1])*(f[...,2] if dz else 1-f[...,2])
                r=r+w*LAT[(i[...,0]+dx)&31,(i[...,1]+dy)&31,(i[...,2]+dz)&31]
    return r
def capsule(p,a,b,r1,r2,flat=1,n=None):
    if n is not None and flat!=1:
        p=p+n*(((p-a)@n)*(flat-1))[...,None]
    ab=b-a; h=np.clip(((p-a)@ab)/(ab@ab+1e-9),0,1)
    return (np.linalg.norm(p-a-h[...,None]*ab,axis=-1)-(r1+(r2-r1)*h))/(flat**.35)
def ellipsoid(p,c,r):
    k0=np.linalg.norm((p-c)/r,axis=-1); k1=np.linalg.norm((p-c)/(r*r),axis=-1)
    return k0*(k0-1)/(k1+1e-6)
def smin(a,b,k):
    h=np.maximum(k-np.abs(a-b),0)/k; return np.minimum(a,b)-h*h*k*.25
def smax(a,b,k): return -smin(-a,-b,k)

BREEDS=json.load(open(os.path.join(os.path.dirname(__file__),'breeds.json')))
D=dict(leg=1,len=1,girth=1,head=1.1,muz=1,muzW=1,muzH=1,ear='flop',earS=1,tail='rise',fur=.04,chest=1,cheek=1,eye=1,neck=1,ruff=1.2,tailF=1.5,legF=.5,headF=.6,earF=.6)

def build(S):
    S={**D,**S}; g=S['girth']; L=S['len']; hs=S['head']; F=S['fur']
    by=.13+.30*S['leg']; zF=.19*L; zB=-.25*L; sx=.098*g
    B=[]; idx={}
    def bone(n,par,p): idx[n]=len(B); B.append(dict(n=n,p=idx[par] if par else -1,w=[float(x) for x in p])); return V(*p)
    H=bone('hips',None,(0,by,zB+.03)); SP=bone('spine','hips',(0,by+.005,zB+.17*L)); C=bone('chest','spine',(0,by+.01,zF-.09*L))
    N=bone('neck','chest',(0,by+.07,zF+.045)); Hd=bone('head','neck',(0,by+.07+.145*S['neck'],zF+.115))
    J=bone('jaw','head',Hd+V(0,.01,.07)*hs)
    HC=Hd+V(0,.085,.045)*hs   # head centre
    h=lambda x,y,z:HC+V(x,y,z)*hs
    P=[]
    def pr(t,bone,part,k,fur,comb,**a): P.append(dict(t=t,bi=idx[bone],part=part,k=k,fur=fur*F,comb=V(*comb),**a))
    back=(0,-.25,-1)
    pr('e','hips','body',.05,1.05,back,c=H+V(0,-.005,.0),r=V(.148*g,.15*g,.17))
    pr('e','spine','body',.07,1,(0,-.4,-1),c=SP+V(0,-.02,.02),r=V(.152*g,.15*g,.17*L))
    pr('e','chest','body',.07,1.1,(0,-.5,-1),c=C+V(0,-.012,.05),r=V(.156*g,.168*g*S['chest'],.165))
    pr('e','chest','chest',.06,S['ruff'],(0,-1,.05),c=C+V(0,-.0,.14),r=V(.112*g,.128*g,.10))
    pr('c','neck','neck',.07,S['ruff'],(0,-.8,-.6),a=N+V(0,-.02,-.015),b=Hd+V(0,.02,0),r1=.118*g,r2=.105*hs)
    # skull
    hf=S['headF']
    pr('e','head','head',.05,hf,(0,.25,-1),c=h(0,.015,0),r=V(.182,.168,.172)*hs)
    for s in(-1,1): pr('e','head','head',.05,hf*1.25*S['cheek'],(s*.7,-.6,-.6),c=h(s*.088*S['cheek'],-.055,.045),r=V(.088,.082,.09)*hs)
    for s in(-1,1): pr('e','head','head',.035,hf*.7,(0,.6,-.8),c=h(s*.088,.072,.095),r=V(.045,.035,.04)*hs)
    m=S['muz']; mw=S['muzW']; mh=S['muzH']; mz=.13+.105*m
    pr('c','head','muzzle',.045,.3,(0,.15,-1),a=h(0,-.056,.10),b=h(0,-.06,mz),r1=.078*mw,r2=.05*mw*mh) 
    for s in(-1,1): pr('e','head','muzzle',.028,.3,(s*.6,-.35,-.7),c=h(s*.036*mw,-.084,.095+.09*m),r=V(.047*mw,.042*mh,.03+.036*m)*hs)
    # ears
    et=S['ear']; es=S['earS']*hs; ears={}
    for s,sd in((1,'L'),(-1,'R')):
        up=et in('point','bat')
        if up:
            E={'point':[(.098,.10,.0),(.128,.205,.0),(.15,.30,.0)],'bat':[(.092,.09,.0),(.135,.21,.0),(.165,.315,.0)]}[et]
            R={'point':(.074,.052,.012),'bat':(.066,.066,.036)}[et]; FL=(2.0,2.0); own=(1,2)
        else:
            # hanging flaps: rooted wide in the side of the skull, folding over at once, then lying beside the cheek
            E={'flop':[(.120,.088,-.012),(.186,.082,-.004),(.222,-.010,.010),(.216,-.122,.036)],
               'long':[(.120,.066,-.014),(.184,.056,-.006),(.220,-.045,.010),(.218,-.165,.034)],
               'button':[(.112,.108,-.006),(.168,.116,.018),(.198,.066,.050),(.204,.022,.072)]}[et]
            R={'flop':(.066,.064,.076,.034),'long':(.060,.060,.074,.050),'button':(.050,.050,.046,.022)}[et]; FL=(1.5,2.3,2.5); own=(1,1,2)
        e=[V(s*x,y,z)*hs for x,y,z in E]; e=[e[0]+(q-e[0])*S['earS'] for q in e]
        a=[HC+q for q in e]; R=[r*es for r in R]
        bone('ear1'+sd,'head',a[0]); bone('ear2'+sd,'ear1'+sd,a[1] if up else a[2])
        for i in range(len(a)-1):
            d=norm(a[i+1]-a[i]); n=norm(np.cross(d,V(1,0,0) if up else V(0,0,1)))
            if not up and i: # turn the flap so its outer face shows from the front and its front edge tucks into the cheek
                n=n*np.sign(n[0]*s); n=norm(n+V(0,0,.62)); n=norm(n-d*(n@d))
            pr('c','ear%d%s'%(own[i],sd),'ear',.03,S['earF'],tuple(d),a=a[i],b=a[i+1],r1=R[i],r2=R[i+1],flat=FL[i],n=n,up=up,s=s,ear=i,side=sd,fold=float(a[1][1]))
        ears[sd]=(a,R)
    # legs
    legs={}
    for s,sd in((1,'L'),(-1,'R')):
        sh=V(s*sx,by-.02,zF+.02); el=V(s*(sx+.012),.075+(by-.095)*.5,zF-.02); wr=V(s*(sx+.012),.075,zF+.022)
        bone('fu'+sd,'chest',sh); bone('fl'+sd,'fu'+sd,el); bone('fp'+sd,'fl'+sd,wr)
        lf=S['legF']; gg=.5+.5*g
        pr('c','fu'+sd,'leg',.05,lf*1.3,(0,-1,-.3),a=sh,b=el,r1=.078*gg,r2=.056*gg)
        pr('c','fl'+sd,'leg',.03,lf,(0,-1,-.15),a=el,b=wr+V(0,-.015,0),r1=.055*gg,r2=.05*gg)
        paw(pr,'fp'+sd,wr,gg,lf)
        hp=V(s*sx,by-.02,zB+.02); kn=V(s*(sx+.022),.135+(by-.155)*.45,zB+.085); hk=V(s*(sx+.016),.125,zB-.07); to=V(s*(sx+.016),.052,zB-.03)
        bone('hu'+sd,'hips',hp); bone('hl'+sd,'hu'+sd,kn); bone('hm'+sd,'hl'+sd,hk); bone('hp'+sd,'hm'+sd,to)
        pr('c','hu'+sd,'leg',.05,lf*1.5,(0,-.8,-.6),a=hp,b=kn,r1=.108*gg,r2=.064*gg)
        pr('c','hl'+sd,'leg',.03,lf*1.1,(0,-1,-.3),a=kn,b=hk,r1=.06*gg,r2=.043*gg)
        pr('c','hm'+sd,'leg',.03,lf,(0,-1,.1),a=hk,b=to,r1=.045*gg,r2=.046*gg)
        paw(pr,'hp'+sd,V(to[0],.075,to[2]),gg,lf)
    # tail
    tb=V(0,by+.075,zB-.105); T={'curl':([(0,0,0),(0,.085,-.055),(0,.18,-.02),(.01,.205,.075),(.03,.14,.13)],(.045,.054,.056,.05,.03)),
      'rise':([(0,0,0),(0,.045,-.075),(0,.12,-.13),(0,.21,-.15),(0,.29,-.13)],(.042,.036,.032,.028,.016)),
      'plume':([(0,0,0),(0,.02,-.09),(0,.055,-.175),(0,.12,-.24),(0,.20,-.27)],(.044,.05,.055,.05,.024)),
      'whip':([(0,0,0),(0,.01,-.09),(0,.035,-.175),(0,.085,-.25),(0,.15,-.30)],(.04,.032,.026,.022,.013)),
      'stub':([(0,0,0),(0,.025,-.03),(0,.045,-.05),(0,.06,-.065),(0,.075,-.075)],(.045,.045,.042,.036,.03)),
      'pom':([(0,0,0),(0,.05,-.03),(0,.10,-.05),(0,.15,-.06),(0,.19,-.06)],(.03,.026,.04,.068,.062))}[S['tail']]
    tp=[tb+V(*q) for q in T[0]]
    for i in range(4):
        bone('tail%d'%i,'hips' if i==0 else 'tail%d'%(i-1),tp[i])
        pr('c','tail%d'%i,'tail',.03,S['tailF'],tuple(norm(tp[i+1]-tp[i])),a=tp[i],b=tp[i+1],r1=T[1][i],r2=T[1][i+1],ti=i)
    return S,B,idx,P,HC,hs,dict(N=N,Hd=Hd,ears=ears,by=by,zF=zF,zB=zB,mz=mz)

def paw(pr,b,w,g,lf):
    c=V(w[0],.043,w[2]+.022)
    pr('e',b,'paw',.022,lf*.7,(0,-.2,1),c=c,r=V(.058*g,.043,.066))
    for i,x in enumerate((-.034,-.0115,.0115,.034)):
        pr('e',b,'paw',.012,lf*.5,(0,-.3,1),c=c+V(x*g,-.008,.05-.35*abs(x)),r=V(.0185*g,.029,.034))

def field(P,p,HC,hs,per=False):
    d=None; ds=[]; flaps={}
    for q in P:
        if q['t']=='e': x=ellipsoid(p,q['c'],q['r'])
        else: x=capsule(p,q['a'],q['b'],q['r1'],q['r2'],q.get('flat',1),q.get('n'))
        if q['part']=='ear' and q['up']:  # hollow the front of upright ears
            off=V(0,0,.034*hs); x=smax(x,-capsule(p,q['a']+off+V(0,.02,0),q['b']+off,q['r1']*.72,q['r2']*.6,1.5,V(0,0,1)),.012)
        ds.append(x)
        if q['part']=='ear' and not q['up']:
            o=flaps.get(q['side']); flaps[q['side']]=(x if o is None else smin(o[0],x,.035),q['fold']); continue
        d=x if d is None else smin(d,x,q['k'])
    for x,fy in flaps.values(): d=smin(d,x,.004+.056*sst(fy-.045*hs,fy+.012*hs,p[...,1]))
    return (d,ds) if per else d

def mesh_from(fn,lo,hi,vox):
    n=[int((hi[i]-lo[i])/vox)+1 for i in range(3)]
    ax=[lo[i]+np.arange(n[i])*vox for i in range(3)]
    G=np.stack(np.meshgrid(*ax,indexing='ij'),-1).astype(np.float32)
    f=fn(G); band=vox*3
    g=vdb.FloatGrid(band); g.copyFromArray(np.clip(f,-band,band).astype(np.float32)); 
    pts,quads=g.convertToQuads(0.0)
    p=np.array(pts)*vox+np.array(lo); q=np.array(quads)
    e=vox*.4
    def grad(p):
        return norm(np.stack([fn((p+o).astype(np.float32))-fn((p-o).astype(np.float32)) for o in np.eye(3)*e],-1))
    # relax then re-project for an even, smooth surface
    for it in range(4):
        acc=np.zeros_like(p); cnt=np.zeros(len(p))
        for a,b in((0,1),(1,2),(2,3),(3,0)):
            np.add.at(acc,q[:,a],p[q[:,b]]); np.add.at(acc,q[:,b],p[q[:,a]]); np.add.at(cnt,q[:,a],1); np.add.at(cnt,q[:,b],1)
        nn=grad(p); dlt=(acc/np.maximum(cnt,1)[:,None]-p)*.6; dlt-=nn*(dlt*nn).sum(-1,keepdims=True)
        p=p+dlt; p=p-grad(p)*np.clip(fn(p.astype(np.float32)),-vox,vox)[:,None]
    return p.astype(np.float32),q,grad(p)

def paint(name,coat,p,n,part,h,X,info):
    """colour per vertex. h = head-local coords, X = blend weight of each part"""
    A,Bc,W=[hexc(c) for c in coat['c'][:3]]; pat=BREEDS[name]['pattern']
    wob=(noise(p*22)-.5)*.05+(noise(p*60)-.5)*.02
    by,zF,zB=info['by'],info['zF'],info['zB']; ax=np.abs(p[:,0])
    c=np.tile(A,(len(p),1)); mix=lambda c,k,t:c+(k-c)*np.clip(t,0,1)[:,None]
    head=X['head']+X['muzzle']; ear=X['ear']; leg=X['leg']+X['paw']; tail=X['tail']; trunk=X['body']+X['chest']+X['neck']
    hx,hy,hz=np.abs(h[:,0]),h[:,1],h[:,2]
    low=sst(by-.02,by-.11,p[:,1]+wob)*trunk; bib=sst(zF+.075,zF+.125,p[:,2]+wob-(p[:,1]-by)*.25)*trunk
    muz=np.maximum(X['muzzle'],sst(.115,.08,np.hypot(hx*.8,(hy+.06))+wob)*(hz>.05)*head)
    c=c*(1+(noise(p*9)-.5)[:,None]*.10)
    if pat=='shiba':
        c=mix(c,Bc,sst(.02,.10,hy+wob)*head*.35); c=mix(c,Bc,sst(by+.08,by+.15,p[:,1]+wob)*trunk*.4)
        c=mix(c,W,np.maximum(low,bib)); c=mix(c,W,muz*sst(.02,-.03,hy+wob)); c=mix(c,W,head*sst(-.015,-.05,hy+wob)*sst(.0,.05,hz))
        c=mix(c,W,head*sst(.032,.02,np.hypot(hx-.062,(hy-.083)*1.2)+wob*.4)*(hz>.05)); c=mix(c,W,leg*sst(.30,.0,p[:,1]+wob)*.85); c=mix(c,W,tail*sst(.25,.6,-n[:,1]+.35+wob)*.8)
    elif pat=='golden':
        c=mix(c,W,np.maximum(low*.8,bib*.55)); c=mix(c,Bc,ear*.75); c=mix(c,W,muz*.5); c=mix(c,W,leg*sst(.2,.05,p[:,1])*.4); c=mix(c,W,tail*sst(0,.8,-n[:,1])*.6)
    elif pat=='corgi':
        c=mix(c,W,np.maximum(low,bib)); c=mix(c,W,X['neck']*sst(zF+.02,zF+.08,p[:,2]+wob)); blaze=sst(.034,.018,hx+wob*.4+np.maximum(hy-.03,0)*.14)*(hz>0); c=mix(c,W,np.maximum(muz,blaze*head)); c=mix(c,W,leg*sst(.24,.17,p[:,1]+wob)); c=mix(c,Bc,ear*.35)
    elif pat=='pug':
        c=mix(c,W,low*.5); c=mix(c,Bc,muz*.96); c=mix(c,Bc,head*sst(.075,.045,np.hypot(hx-.085,hy-.015)+wob*.5)*(hz>.03)*.75); c=mix(c,Bc,ear*.95); c=mix(c,Bc,X['paw']*.25)
    elif pat=='husky':
        c=mix(c,Bc,sst(by+.03,by+.13,p[:,1]+wob)*trunk*.7); c=mix(c,W,np.maximum(low,bib)); peak=.055+.055*sst(.0,.05,np.abs(hx-.058)*-1+.05)-.05*sst(.03,.0,hx)
        mask=sst(peak+.012,peak-.012,hy+wob*.6)*sst(.0,.045,hz+.02-np.maximum(hx-.1,0)*.8)*head; c=mix(c,Bc,head*sst(.03,.12,hy)*.8); c=mix(c,W,np.maximum(mask,muz)); c=mix(c,Bc,ear*.8)
        c=mix(c,Bc,head*sst(.016,.006,hx+wob*.3)*sst(.02,.05,hy)*(hz>0)*.7); c=mix(c,W,leg*sst(.33,.2,p[:,1]+wob)); c=mix(c,W,tail*sst(0,.7,-n[:,1]+wob*3)*.9)
    elif pat=='beagle':
        K=Bc; sad=sst(by-.06,by+.0,p[:,1]+wob*1.4)*sst(zB-.2,zB-.1,p[:,2])*sst(zF+.09,zF+.02,p[:,2]+wob)*trunk; c=mix(c,K,sad); c=mix(c,W,np.maximum(low,bib)); c=mix(c,W,X['neck']*sst(zF+.03,zF+.08,p[:,2]+wob))
        blaze=sst(.028,.014,hx+wob*.35)*(hz>.02); c=mix(c,W,np.maximum(muz*sst(.0,-.03,hy-(.05-hx)*.5),blaze*head)); c=mix(c,W,leg*sst(.31,.2,p[:,1]+wob)); c=mix(c,K,tail*sst(.95,.4,X['tailT'])); c=mix(c,W,tail*sst(.62,.74,X['tailT'])); c=mix(c,A*.82,ear)
    elif pat=='spots':
        cell=.105; q=p/cell; base=np.floor(q); best=np.full(len(p),9.)
        for dx in(-1,0,1):
            for dy in(-1,0,1):
                for dz in(-1,0,1):
                    i=(base+(dx,dy,dz)).astype(int); r=np.stack([LAT[(i[:,0]*3+k*7)&31,(i[:,1]*5+k*3)&31,(i[:,2]*7+k*11)&31] for k in range(4)],-1)
                    best=np.minimum(best,np.linalg.norm(q-(i+.15+.7*r[:,:3]),axis=1)/(.62+.75*r[:,3]))
        sp=sst(.47,.37,best+wob*1.6); sp=sp*(1-X['muzzle']*.9)*(1-.75*head*sst(.05,.12,hz)); c=mix(c,Bc,sp); c=mix(c,Bc,ear*sst(.3,.5,noise(p*16)+.18))
    elif pat=='dachs':
        c=mix(c,Bc,bib*sst(.02,.05,ax+wob)*sst(by+.06,by+.0,p[:,1])); c=mix(c,Bc,muz*sst(.01,-.02,hy-(hx-.03))); c=mix(c,Bc,head*sst(.026,.014,np.hypot(hx-.06,(hy-.08)*1.2)+wob*.3)*(hz>.05)); c=mix(c,Bc,leg*sst(.18,.12,p[:,1]+wob)); c=mix(c,Bc,low*sst(.5,.8,-n[:,1])*.6)
    elif pat=='solid':
        c=mix(c,Bc,ear*.6); c=mix(c,W,np.maximum(low,bib)*.35); c=mix(c,W,muz*.4)
    # inner ears
    if ear.any():
        up=X['earup']; pink=hexc('#e9a79c')
        inner=ear*(sst(.25,.75,n[:,2])*sst(-.6,-1.,-X['earIn']) if up else sst(.55,.95,-np.sign(p[:,0])*n[:,0])); c=mix(c,pink*.55+c.mean()*.45,inner*(.8 if up else .3))
    pads=X['paw']*sst(.012,.004,p[:,1]); c=mix(c,hexc('#5a4040'),pads)
    return np.clip(c,0,1),muz

def make(name):
    br=BREEDS[name]; S,B,idx,P,HC,hs,info=build(br['shape'])
    F0=lambda p:field(P,p,HC,hs)
    # eyes: march to the skull so they always sit in the surface
    def march(o,d):
        t=.45*hs
        for _ in range(60):
            v=float(F0((o+d*t)[None].astype(np.float32))[0]); t-=v*.7
            if abs(v)<1e-4: break
        return o+d*t
    ey=S['eye']; er=.04275*hs*ey; eyes=[]
    for s in(1,-1):
        dr=norm(V(s*.47,.03,1)); hit=march(HC+V(s*.030,.012,0)*hs,dr); eyes.append(hit-dr*er*.56)
    nose=march(HC+V(0,-.04*S['muzH'] if S['muz']>.5 else -.03,.05)*hs,V(0,0,1))
    palY=-.101*hs
    def pal_y(q): return palY+hs*(.05*sst(.21,.07,q[...,2]/hs)+7*np.minimum(np.abs(q[...,0])/hs,.06)**2)
    def F(p):
        d=F0(p)
        for e in eyes: d=smax(d,-(np.linalg.norm(p-e,axis=-1)-er*1.03),.012)
        # flat palate so the jaw can open beneath it
        q=p-HC; box=np.maximum(np.maximum(q[...,1]-pal_y(q),np.abs(q[...,0])-.052*hs*S['muzW']),.075*hs-q[...,2])
        d=smax(d,-box,.012)
        return d
    vox=.0158
    lo=V(-.42,-.03,info['zB']-.5); hi=V(.42,HC[1]+.42*hs,info['zF']+.55)
    p,q,n=mesh_from(F,lo,hi,vox)
    # jaw
    jz=.085+.088*S['muz']; jw=S['muzW']
    jaw=[dict(t='c',a=HC+V(0,-.107,.045)*hs,b=HC+V(0,-.106,jz-.008)*hs,r1=.046*jw*hs,r2=.03*jw*hs)]
    def FJ(p):
        d=capsule(p,jaw[0]['a'],jaw[0]['b'],jaw[0]['r1'],jaw[0]['r2']); return smax(d,(p-HC)[...,1]-(pal_y(p-HC)-.004),.01)
    pj,qj,nj=mesh_from(FJ,HC+V(-.12,-.25,-.06)*hs,HC+V(.12,0,.32)*hs,.011)
    _,ds=field(P,p,HC,hs,True); ds=np.stack(ds,1)
    # skin weights
    soft=np.array([.022 if P[i]['part'] in('body','chest','neck') else .007 if P[i]['part']=='ear' and not P[i]['up'] else .0125 for i in range(len(P))])
    w=np.exp(-np.maximum(ds-ds.min(1,keepdims=True),0)/soft); nb=len(B); W=np.zeros((len(p),nb))
    for i,pp in enumerate(P): W[:,pp['bi']]=np.maximum(W[:,pp['bi']],w[:,i])
    side=p[:,0]
    for nme,i in idx.items():
        if nme[-1]=='L': W[:,i]*=sst(-.01,.012,side)
        if nme[-1]=='R': W[:,i]*=sst(.01,-.012,side)
    # smooth weights over the mesh for clean joints
    for _ in range(5):
        acc=np.zeros_like(W); cnt=np.zeros(len(p))
        for a,b in((0,1),(1,2),(2,3),(3,0)):
            np.add.at(acc,q[:,a],W[q[:,b]]); np.add.at(acc,q[:,b],W[q[:,a]]); np.add.at(cnt,q[:,a],1); np.add.at(cnt,q[:,b],1)
        W=.5*W+.5*acc/cnt[:,None]
    ww=w/w.sum(1,keepdims=True)
    fur=(ww*np.array([a['fur'] for a in P])).sum(1); comb=ww@np.stack([a['comb'] for a in P])
    X={k:ww[:,[i for i,a in enumerate(P) if a['part']==k]].sum(1) for k in('body','chest','neck','head','muzzle','ear','leg','paw','tail')}
    ti=np.array([a.get('ti',0) for a in P]); tw=X['tail']+1e-6; tid=[i for i,a in enumerate(P) if a['part']=='tail']; tt=[]
    for i in tid:
        a,b=P[i]['a'],P[i]['b']; tt.append((P[i]['ti']+np.clip((p-a)@(b-a)/((b-a)@(b-a)),0,1))/4)
    X['tailT']=(ww[:,tid]*np.stack(tt,1)).sum(1)/tw; X['earup']=S['ear'] in('point','bat')
    X['earIn']=np.ones(len(p))
    h=(p-HC)/hs
    cols=[]; 
    for coat in br['coats']: c,muz=paint(name,coat,p,n,None,h,X,info); cols.append(c)
    ed=np.min([np.linalg.norm(p-e,axis=1) for e in eyes],0)/er; nd=np.linalg.norm((p-nose)*V(1,1.2,.8),axis=1)/hs
    pal=sst(-.6,-.85,n[:,1])*(h[:,1]<-.07)*(h[:,2]>.07)*(np.abs(h[:,0])<.05*S['muzW'])*sst(.016,.004,np.abs((p-HC)[:,1]-pal_y(p-HC)))
    fur*=sst(1.1,1.75,ed)*.94+.06; fur*=sst(.028,.06,nd)*.85+.15; fur*=1-pal*.95
    lip=sst(.0,.03,np.abs(h[:,1]*hs-pal_y(p-HC))); lipm=(h[:,2]>.05)*(np.abs(h[:,0])<.085*S['muzW']); fur*=1-lipm*(1-lip)*.93
    fur*=1-.9*X['paw']*sst(.014,.004,p[:,1])
    if X['earup']: fur*=1-.6*X['ear']*sst(.3,.8,n[:,2])
    for i,c in enumerate(cols):
        rim=sst(1.22,1.06,ed)[:,None]; c[:]=c*(1-rim*.9)+hexc('#2a1a18')*rim*.9
        c[:]=c*(1-pal[:,None])+hexc('#7a3038')*pal[:,None]
        nr=sst(.045,.03,nd)[:,None]*.75; c[:]=c*(1-nr)+hexc('#2c1f20')*nr
    ao=np.ones(len(p)); 
    for hh,wt in((.02,.5),(.05,.35),(.1,.25)): ao-=wt*np.clip(1-F((p+n*hh).astype(np.float32))/hh,0,1)*.8
    ao=np.clip(ao,.25,1)
    # jaw attributes
    nj_=len(pj); cj=[]; hj=(pj-HC)/hs
    cand=np.where((h[:,2]>.06)&(h[:,1]<-.05)&(n[:,1]>-.55)&(n[:,1]<.2)&(h[:,2]<.2))[0]; near=cand[np.argmin(((pj[:,None]-p[cand][None])**2).sum(-1),1)]
    for coat in br['coats']:
        pc=dict(corgi=2,shiba=2,husky=2,beagle=2,pug=1,dachs=1,spots=0,solid=0,golden=2)[br['pattern']]
        c=cols[len(cj)][near].copy(); top=(sst(.5,.85,nj[:,1]))[:,None]; c=c*(1-top)+hexc('#8f3a44')*top; cj.append(c)
    Wj=np.zeros((nj_,nb)); Wj[:,idx['jaw']]=1
    fj=.3*S['fur']*sst(-.004,-.03,(pj-HC)[:,1]-pal_y(pj-HC)); 
    P_=np.concatenate([p,pj]); N_=np.concatenate([n,nj]); W=np.concatenate([W,Wj]); fur=np.concatenate([fur,fj]); ao=np.concatenate([ao,np.full(nj_,.8)])
    comb=np.concatenate([comb,np.tile(V(0,0,-1),(nj_,1))]); comb=norm(comb-N_*(comb*N_).sum(1,keepdims=True)*.85)
    Q=np.concatenate([q,qj+len(p)]); cols=[np.concatenate([a,b]) for a,b in zip(cols,cj)]
    part=np.concatenate([X['muzzle']+X['head'],np.ones(nj_)])
    # curls etc. are a shader matter; keep head mask
    top=np.argsort(-W,1)[:,:4]; tw=np.take_along_axis(W,top,1); tw=tw/tw.sum(1,keepdims=True); tq=np.round(tw*255); tq[:,0]+=255-tq.sum(1)
    tri=np.concatenate([Q[:,[0,2,1]],Q[:,[0,3,2]]]); 
    a,b,c_=P_[tri[:,0]],P_[tri[:,1]],P_[tri[:,2]]; fl=(np.cross(b-a,c_-a)*N_[tri[:,0]]).sum(1).mean()<0
    if fl: tri=tri[:,[0,2,1]]
    lo=P_.min(0); ext=(P_.max(0)-lo).max(); fmax=float(fur.max())
    lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
    e=lambda a,t:base64.b64encode(np.ascontiguousarray(a).astype(t).tobytes()).decode()
    out=dict(name=name,nv=len(P_),ni=int(tri.size),lo=lo.tolist(),ext=float(ext),furMax=fmax,bones=B,eyes=[x.tolist() for x in eyes],eyeR=er,nose=nose.tolist(),headC=HC.tolist(),hs=hs,
      muzW=S['muzW'],muz=S['muz'],jawTip=jaw[0]['b'].tolist(),jawR=jaw[0]['r2'],neckR=.112*S['girth'],fur=S['fur'],curl=S.get('curl',0),info={k:float(info[k]) for k in('by','zF','zB')},tail=S['tail'],ear=S['ear'],
      pos=e(np.round((P_-lo)/ext*65535),'<u2'),nor=e(np.round(N_*127),'i1'),comb=e(np.round(comb*127),'i1'),
      fa=e(np.stack([fur/fmax*255,ao*255,part*255,part*0],1).round(),'u1'),si=e(top,'u1'),sw=e(tq,'u1'),idx=e(tri,'<u2' if len(P_)<65536 else '<u4'),cols=[e(np.round(c*255),'u1') for c in cols])
    json.dump(out,open(f'{OUT}/{name}.json','w')); print('PUP',name,len(P_),len(tri),round(fmax,3),flush=True)
for b in BREEDS:
    if not ONLY or b in ONLY: make(b)
