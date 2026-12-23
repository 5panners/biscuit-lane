# Biscuit Lane cottage living room: modelled procedurally, lit and baked with Cycles.
# run: blender -b --factory-startup -P room.py -- outdir day|night [samples]
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, noise
A=sys.argv[sys.argv.index('--')+1:]; OUT,MODE=A[0],A[1]; SMP=int(A[2]) if len(A)>2 else 96
random.seed(4); bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
def col(h): h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in(0,2,4)]; return [x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c]+[1]
mats={}
def mat(n,c,rough=.7,emit=0):
    if n in mats: return mats[n]
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=col(c); b.inputs['Roughness'].default_value=rough; m['hex']=c
    if emit: b.inputs['Emission Color'].default_value=col(c); b.inputs['Emission Strength'].default_value=emit
    mats[n]=m; return m
objs=[]
# game axes (x right, y up, z toward camera) -> blender (x,-z,y)
def P(x,y,z): return (x,-z,y)
def add(me,name,m,loc=(0,0,0),rot=(0,0,0),bev=0,sub=0,seg=3,smooth=True):
    o=bpy.data.objects.new(name,me); S.collection.objects.link(o); o.location=P(*loc); o.rotation_euler=(rot[0],-rot[2],rot[1]); me.materials.append(m)
    if bev: q=o.modifiers.new('b','BEVEL'); q.width=bev; q.segments=seg; q.limit_method='ANGLE'
    if sub: q=o.modifiers.new('s','SUBSURF'); q.levels=q.render_levels=sub
    if smooth:
        for f in me.polygons: f.use_smooth=True
    if bev: o.modifiers.new('w','WEIGHTED_NORMAL')
    objs.append(o); return o
def box(name,m,loc,size,rot=(0,0,0),bev=.03,**k):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); 
    for v in bm.verts: v.co=(v.co.x*size[0],v.co.y*size[2],v.co.z*size[1])
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return add(me,name,m,loc,rot,bev=min(bev,min(size)*.45),**k)
def cyl(name,m,loc,r1,r2,h,rot=(0,0,0),bev=.02,n=32):
    bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r1,radius2=r2,depth=h); me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return add(me,name,m,loc,rot,bev=bev)
def ball(name,m,loc,r,sc=(1,1,1),rot=(0,0,0)):
    bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=24,v_segments=16,radius=r)
    for v in bm.verts: v.co=(v.co.x*sc[0],v.co.y*sc[2],v.co.z*sc[1])
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return add(me,name,m,loc,rot)
def lathe(name,m,loc,prof,n=36,rot=(0,0,0)):
    vs=[];fs=[]
    for r,y in prof:
        for i in range(n): a=i/n*math.tau; vs.append((r*math.cos(a),r*math.sin(a),y))
    for j in range(len(prof)-1):
        for i in range(n): k=(i+1)%n; fs.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
    me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); return add(me,name,m,loc,rot)
def pillow(name,m,loc,size,rot=(0,0,0),puff=.5):
    n=14; vs=[];fs=[]
    for s in(1,-1):
        for i in range(n+1):
            for j in range(n+1):
                u,v=i/n*2-1,j/n*2-1; e=max(0,(1-u**4)*(1-v**4))**.5; pin=1-.07*(u*u*v*v)*2+.0; k=1-.06*(1-abs(u))*(abs(v)>.99)-.06*(1-abs(v))*(abs(u)>.99)
                w=noise.noise(Vector((u*2+loc[0]*3,v*2,s)))*.12
                vs.append((u*size[0]/2*k,v*size[1]/2*k,s*size[2]/2*e*(1+w)))
    N=(n+1)**2
    for q in(0,1):
        for i in range(n):
            for j in range(n):
                a=q*N+i*(n+1)+j; f=(a,a+n+1,a+n+2,a+1); fs.append(f if q==0 else f[::-1])
    vs=[(x,-z,y) for x,y,z in vs]; me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.002); bm.to_mesh(me); bm.free(); return add(me,name,m,loc,rot)
# palette ---------------------------------------------------------------------------------------
wall=mat('wall','#f6dcc0',.95); wain=mat('wainscot','#fff6e8',.6); trim=mat('trim','#fffaf0',.5); floor=mat('floor','#c98d55',.55)
oak=mat('oak','#c48a52',.55); walnut=mat('walnut','#8a5535',.5); sofa=mat('sofa','#e8796a',.95); cream=mat('cream','#fff1dc',.95); must=mat('mustard','#f2b63f',.95); teal=mat('teal','#4fa79c',.95); blush=mat('blush','#f6b8ad',.95)
pot=mat('pot','#d9734e',.8); white=mat('ceramic','#fdf6ec',.3); leaf=mat('leaf','#5f9a4e',.6); leaf2=mat('leaf2','#86b85a',.6); brass=mat('brass','#d9a441',.35); dark=mat('dark','#4a3530',.6); wick=mat('wicker','#d3a267',.85); sky=mat('skyglow','#bfe6ff',1); shade=mat('shade','#ffe2b0',.9,emit=(5 if MODE=='night' else .15)); rugc=mat('rug','#f7e3cf',1)
W,Dp,H=11,8,5.4; z0=-4.2; zf=z0+Dp+2
# shell: floor, walls with real window openings
bm=bmesh.new(); bmesh.ops.create_grid(bm,x_segments=1,y_segments=1,size=.5); me=bpy.data.meshes.new('floor'); 
for v in bm.verts: v.co=(v.co.x*W,v.co.y*(Dp+2),0)
bm.to_mesh(me); bm.free(); add(me,'floor',floor,(0,0,z0+(Dp+2)/2),smooth=False)
wx,wy,ww,wh=1.9,2.75,3.1,2.5 # back window
T=.25
def wallseg(n,x0,x1,y0,y1,m=wall): box(n,m,((x0+x1)/2,(y0+y1)/2,z0-T/2),(x1-x0,y1-y0,T),bev=0)
wallseg('wl',-W/2,wx-ww/2,0,H);wallseg('wr',wx+ww/2,W/2,0,H);wallseg('wb',wx-ww/2,wx+ww/2,0,wy-wh/2);wallseg('wt',wx-ww/2,wx+ww/2,wy+wh/2,H)
# left wall with big sun window, right wall solid with door
sz,sy,sw,sh=-.6,2.7,3.0,3.0
def sideseg(n,za,zb,y0,y1): box(n,wall,(-W/2-T/2,(y0+y1)/2,(za+zb)/2),(T,y1-y0,zb-za),bev=0)
sideseg('sl',z0,sz-sw/2,0,H);sideseg('sr',sz+sw/2,zf,0,H);sideseg('sb',sz-sw/2,sz+sw/2,0,sy-sh/2);sideseg('st',sz-sw/2,sz+sw/2,sy+sh/2,H)
box('rw',wall,(W/2+T/2,H/2,(z0+zf)/2),(T,H,zf-z0),bev=0)
box('ceil',trim,(0,H+.1,(z0+zf)/2),(W+.5,.2,zf-z0+.5),bev=0)
# wainscot boards, rails, skirting
for i in range(27):
    x=-W/2+.2+i*.408
    if x<W/2: box('wb%d'%i,wain,(x,.68,z0+.03),(.385,1.2,.06),bev=.02,seg=2)
box('rail',trim,(0,1.32,z0+.06),(W,.1,.14),bev=.03); box('skirt',trim,(0,.12,z0+.07),(W,.24,.12),bev=.03)
for i in range(24):
    z=z0+.2+i*.408; box('wr%d'%i,wain,(W/2-.03,.68,z),(.06,1.2,.385),bev=.02,seg=2)
    if sz-sw/2-.2<z<sz+sw/2+.2: pass
    box('wq%d'%i,wain,(-W/2+.03,.58,z),(.06,1.0,.385),bev=.02,seg=2)
box('railr',trim,(W/2-.06,1.32,(z0+zf)/2),(.14,.1,zf-z0),bev=.03); box('skr',trim,(W/2-.07,.12,(z0+zf)/2),(.12,.24,zf-z0),bev=.03); box('skl',trim,(-W/2+.07,.12,(z0+zf)/2),(.12,.24,zf-z0),bev=.03)
# window frames
def win(cx,cy,cz,w,h,side):
    def b(n,x,y,sx,sy_,d=.16,off=0):
        if side: box(n,trim,(cz_+off,cy+y,sz+x),(d,sy_,sx),bev=.025)
        else: box(n,trim,(cx+x,cy+y,cz+off),(sx,sy_,d),bev=.025)
    cz_=cx
    for s in(-1,1): b('fv',s*(w/2+.04),0,.16,h+.24,.3); b('fh',0,s*(h/2+.04),w+.24,.16,.3)
    b('mv',0,0,.09,h,.1); b('mh',0,h*.12,w,.09,.1); b('sill',0,-h/2-.1,w+.6,.09,.62,.12 if not side else .12)
win(wx,wy,z0-T/2,ww,wh,False); win(-W/2-T/2,sy,0,sw,sh,True)
# curtains: rippled cloth
def curtain(n,m,x,y0,y1,w,side,flip):
    nx,ny=48,14; vs=[];fs=[]
    for j in range(ny+1):
        t=j/ny; pinch=1-.42*math.exp(-((t-.42)/.2)**2)
        for i in range(nx+1):
            u=i/nx; X=(u*w*pinch)*flip; d=.07*math.sin(u*math.tau*5.5+t*1.2)+.025*math.sin(u*31+t*3); y=y0+(y1-y0)*t
            vs.append(((-W/2+.22+d),-(x+X),y) if side else (x+X,-(z0+.22+d),y))
    for j in range(ny):
        for i in range(nx): a=j*(nx+1)+i; fs.append((a,a+1,a+nx+2,a+nx+1))
    me=bpy.data.meshes.new(n); me.from_pydata(vs,[],fs); add(me,n,m)
for a,f in((wx-ww/2-.4,1),(wx+ww/2+.4,-1)): curtain('cur',must,a,.75,4.35,.95,False,f)
for a,f in((sz-sw/2-.4,1),(sz+sw/2+.4,-1)): curtain('curs',must,a,.2,4.55,1.0,True,f)
def rod(l,a,rot): cyl('rod',brass,l,.035,.035,a,rot,bev=0,n=12)
rod((wx,4.38,z0+.22),ww+1.3,(0,math.pi/2,0)); rod((-W/2+.22,4.58,sz),sw+1.4,(math.pi/2,0,0))
# sofa against back-left
sx=-2.35; szp=z0+1.0
box('sbase',sofa,(sx,.52,szp),(3.7,.5,1.35),bev=.14,seg=5); box('sback',sofa,(sx,1.22,szp-.52),(3.7,1.35,.42),bev=.19,seg=6,rot=(.08,0,0))
for s in(-1,1): box('sarm',sofa,(sx+s*1.88,.82,szp+.02),(.46,1.02,1.4),bev=.21,seg=6); box('scush',sofa,(sx+s*.83,.9,szp+.12),(1.6,.36,1.12),bev=.15,seg=5); box('sbc',sofa,(sx+s*.83,1.42,szp-.26),(1.55,.8,.34),bev=.15,seg=5,rot=(.14,0,0))
for a in(-1.6,1.6):
    for b in(-.5,.5): cyl('sleg',walnut,(sx+a,.14,szp+b),.05,.08,.28)
pillow('p1',must,(sx-1.35,1.42,szp+.1),(.85,.85,.36),(.25,0,.18)); pillow('p2',teal,(sx-.82,1.36,szp+.18),(.72,.72,.32),(.3,0,-.15)); pillow('p3',cream,(sx+1.35,1.42,szp+.1),(.88,.88,.36),(.25,0,-.14))
# bookshelf on right
bx,bz=4.35,z0+.42; 
for s in(-1,1): box('bss',oak,(bx+s*.88,1.75,bz),(.09,3.5,.62),bev=.02)
for y in(.12,.95,1.8,2.65,3.46): box('bsh',oak,(bx,y,bz),(1.74,.08,.62),bev=.02)
box('bsb',walnut,(bx,1.75,bz-.28),(1.74,3.4,.05),bev=.01)
bc=[mat('bk%d'%i,c,.8) for i,c in enumerate(('#e0604f','#f0a83a','#3f8f8a','#7a5a8e','#f3e2c4','#5b87b8','#c9824e'))]
for y,x0,x1 in((.16,-.75,.35),(.99,-.2,.78),(1.84,-.78,.2),(2.69,-.45,.75)):
    x=x0
    while x<x1:
        w=random.uniform(.06,.13); h=random.uniform(.42,.66); box('book',random.choice(bc),(bx+x+w/2,y+h/2,bz+.02),(w*.94,h,.42),bev=.012,seg=2,rot=(0,0,random.choice((0,0,0,.05)))); x+=w
lathe('vase',teal,(bx-.52,.99,bz+.05),[(0,0),(.12,.0),(.2,.12),(.17,.32),(.07,.45),(.09,.52),(.07,.52),(.05,.45)]); ball('globe',bc[5],(bx+.5,2.12,bz+.05),.22); cyl('gst',brass,(bx+.5,1.88,bz+.05),.14,.05,.08); box('ph',oak,(bx+.6,.42,bz+.1),(.4,.5,.05),rot=(-.15,0,0)); box('ph2',cream,(bx+.6,.42,bz+.13),(.3,.4,.03),rot=(-.15,0,0))
# floor lamp
lx,lz=-4.75,z0+.75; cyl('lb',brass,(lx,.05,lz),.32,.28,.08); cyl('lp',brass,(lx,1.6,lz),.03,.03,3.1,bev=0,n=12); lathe('lsh',shade,(lx,2.95,lz),[(.52,0),(.34,.62),(.33,.62),(.51,0)])
# side table with mug + frame, plant by the window
tx,tz=.15,z0+.75; cyl('tt',oak,(tx,1.02,tz),.48,.48,.07,bev=.03); cyl('tl',walnut,(tx,.52,tz),.06,.06,1.0); cyl('tf',walnut,(tx,.04,tz),.32,.26,.07)
lathe('mug',white,(tx+.12,1.06,tz+.12),[(0,0),(.1,0),(.12,.03),(.12,.22),(.105,.22),(.1,.04)]); 
def plant(x,y,z,sc,n,tilt,m1=leaf,m2=leaf2,big=True):
    lathe('pot',pot,(x,y,z),[(0,0),(.24*sc,0),(.33*sc,.5*sc),(.37*sc,.5*sc),(.37*sc,.6*sc),(.31*sc,.6*sc),(.30*sc,.5*sc),(0,.5*sc)]); vs=[];fs=[[],[]]
    for i in range(n):
        a=i*2.4+random.random()*.4; L=sc*random.uniform(.8,1.5); up=random.uniform(.55,1.25); w=sc*random.uniform(.15,.24); k=8; base=len(vs)
        for j in range(k+1):
            t=j/k; r=L*t*math.cos(up)+.0; yy=y+.5*sc+L*t*math.sin(up)*1.35-tilt*L*t*t*.8; ww_=w*max(0,math.sin(max(0,t-.22)/.78*math.pi))**.7+.012*sc; cx,cz=x+math.cos(a)*r,z+math.sin(a)*r; px,pz=-math.sin(a),math.cos(a)
            for s in(-1,0,1): vs.append((cx+px*ww_*s,-(cz+pz*ww_*s),yy+(.35*ww_ if s else 0)))
        for j in range(k):
            for s in(0,1): q=base+j*3+s; fs[i%2].append((q,q+1,q+4,q+3))
    for f,m in zip(fs,(m1,m2)): me=bpy.data.meshes.new('leaves'); me.from_pydata(vs,[],f); me.validate(); add(me,'leaves',m)
plant(3.0,0,z0+.8,1.15,18,.7); plant(wx-1.0,1.52,z0+.08,.36,14,.9); plant(-W/2+.95,0,2.55,1.0,16,.8); plant(bx-.45,3.5,bz,.5,14,1.4)
for i,(c1) in enumerate((bc[1],bc[0])): lathe('pp%d'%i,c1,(wx+.4+i*.5,1.52,z0+.1),[(0,0),(.09,0),(.13,.2),(.12,.2),(0,.16)]); ball('succ',leaf2,(wx+.4+i*.5,1.76,z0+.1),.11,(1,.8,1))
# pictures
def frame(x,y,w,h,m): box('fr',m,(x,y,z0+.05),(w,h,.07),bev=.02); box('mt',cream,(x,y,z0+.085),(w-.14,h-.14,.03),bev=.005)
frame(-3.35,3.1,1.0,1.25,oak); frame(-2.2,3.3,.85,.85,walnut); frame(-1.2,3.0,.75,1.0,oak)
# toy basket
lathe('bask',wick,(3.55,0,-.9),[(0,.03),(.42,.02),(.52,.25),(.55,.55),(.58,.56),(.57,.6),(.52,.6),(.49,.5),(.45,.08),(0,.08)])
for i,(x,z,c) in enumerate(((-.2,.1,bc[0]),(.18,-.12,bc[1]),(.12,.2,bc[5]),(-.1,-.22,teal))): ball('tb',c,(3.55+x,.5,-.9+z),.17)
# dog bed
lathe('bed',blush,(-3.6,0,-.6),[(0,.08),(.62,.10),(.72,.16),(.80,.34),(.92,.42),(1.06,.38),(1.12,.24),(1.1,.08),(1.02,0)][::-1],48); lathe('bedc',cream,(-3.6,.08,-.6),[(0,.14),(.4,.13),(.66,.08),(.76,.0)][::-1],40)
# garland & rug
for i in range(13):
    t=i/12; x=-5+t*3.6; y=4.55-math.sin(t*math.pi)*.42; 
    bm=bmesh.new(); vv=[bm.verts.new(v) for v in((-.13,0,0),(.13,0,0),(0,0,-.28))]; bm.faces.new(vv); me=bpy.data.meshes.new('flag'); bm.to_mesh(me); bm.free(); add(me,'flag',(bc[0],bc[1],teal,blush)[i%4],(x,y,z0+.06))
cyl('rug',rugc,(.1,.02,.35),2.25,2.25,.04,bev=.015,n=72); 
# ------------------------------------------------------------------ join, unwrap
bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get()
for o in objs:
    me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=me
big=[o for o in objs if o.name.startswith(('floor','wl','wr','wb','wt','sl','sr','sb','st','rw','rug'))and not o.name.startswith(('sbase','sback','sbc'))]
bpy.ops.object.select_all(action='DESELECT')
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active=objs[0]; bpy.ops.object.join(); R=bpy.context.object; R.name='room'; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
uv=R.data.uv_layers.new(name='LM'); R.data.uv_layers.active=uv; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.0012,area_weight=0); bpy.ops.object.mode_set(mode='OBJECT')
# ------------------------------------------------------------------ lights
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; bg=w.node_tree.nodes['Background']
def light(t,loc,rot,e,c,**k): d=bpy.data.lights.new('l',t); d.energy=e; d.color=col(c)[:3]; [setattr(d,a,b) for a,b in k.items()]; o=bpy.data.objects.new('l',d); S.collection.objects.link(o); o.location=P(*loc); o.rotation_euler=rot; return o
if MODE=='day':
    bg.inputs[0].default_value=col('#cfe6ff'); bg.inputs[1].default_value=1.6
    d=Vector((5.2,-3.3,-1.0)); q=Vector(P(*d)).to_track_quat('-Z','Y').to_euler(); light('SUN',(0,9,0),q,7.0,'#ffdfae',angle=.03)
    light('AREA',(0,4.9,3.6),(math.radians(38),0,0),130,'#fff0dc',size=6)
    light('AREA',(-W/2-.4,sy,sz),(0,math.radians(-90),0),160,'#ffeccc',shape='RECTANGLE',size=2.9,size_y=2.9); light('AREA',(wx,wy,z0-.4),(math.radians(90),0,math.pi),0.1,'#d8ecff',size=2.6)
else:
    bg.inputs[0].default_value=col('#2b3f78'); bg.inputs[1].default_value=.55
    light('POINT',(lx,3.2,lz),(0,0,0),150,'#ffc070',shadow_soft_size=.25); light('POINT',(bx,4.2,z0+1.6),(0,0,0),55,'#ffc88a',shadow_soft_size=.4); light('AREA',(.4,5.1,2.2),(0,0,0),85,'#ffd9a8',size=3.5)
S.render.engine='CYCLES'; S.cycles.samples=SMP; S.cycles.use_denoising=True; S.cycles.max_bounces=6
try:
    pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='METAL'; pr.get_devices(); [setattr(d,'use',d.type=='METAL') for d in pr.devices]; S.cycles.device='GPU'
except Exception as e: print('gpu',e)
SZ=2048; im=bpy.data.images.new('LM',SZ,SZ,float_buffer=True)
for m in R.data.materials:
    n=m.node_tree.nodes.new('ShaderNodeTexImage'); n.image=im; m.node_tree.nodes.active=n
S.render.bake.use_pass_direct=True; S.render.bake.use_pass_indirect=True; S.render.bake.use_pass_color=False; S.render.bake.margin=6
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},use_clear=True)
import numpy as np
a=np.empty(SZ*SZ*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(SZ,SZ,4)[...,:3]
# light 3x3 median-ish smoothing to hide residual noise, then sqrt-encode with range 4
k=(a+np.roll(a,1,0)+np.roll(a,-1,0)+np.roll(a,1,1)+np.roll(a,-1,1))/5; m=np.abs(a-k).sum(-1,keepdims=True)>.25*k.sum(-1,keepdims=True)+.02; a=np.where(m,k,a)
e=np.sqrt(np.clip(a/4,0,1)); out=bpy.data.images.new('OUT',SZ,SZ); out.colorspace_settings.name='Non-Color'; b=np.ones((SZ,SZ,4),np.float32); b[...,:3]=e; out.pixels.foreach_set(b.ravel()); out.file_format='WEBP'; out.filepath_raw=f'{OUT}/room_{MODE}.webp'; S.render.image_settings.file_format='WEBP'; S.render.image_settings.quality=90; out.save()
print('BAKED',MODE,float(a.mean()),flush=True)
if MODE=='day':
    # compact export: one draw group per material
    import json,base64
    me=R.data; me.calc_loop_triangles(); L=me.uv_layers['LM'].data; pos=[];nor=[];uvs=[];grp={}
    lt=me.loop_triangles; nt=len(lt); li=np.empty(nt*3,np.int32); lt.foreach_get('loops',li); vi=np.empty(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',vi); co=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)
    cn=np.array([c.vector[:] for c in me.corner_normals],np.float32); u=np.empty(len(me.loops)*2,np.float32); L.foreach_get('uv',u); u=u.reshape(-1,2); mi=np.empty(nt,np.int32); lt.foreach_get('material_index',mi)
    order=np.argsort(mi,kind='stable'); lo=li.reshape(-1,3)[order].ravel(); p=co[vi[lo]]; n=cn[lo]; uu=u[lo]; p=np.stack([p[:,0],p[:,2],-p[:,1]],1); n=np.stack([n[:,0],n[:,2],-n[:,1]],1)
    pq=np.round((p+16)/32*65535).astype('<u2'); nq=np.round(n*127).astype('i1'); uq=np.round(np.clip(uu,0,1)*65535).astype('<u2'); key=np.concatenate([pq,uq,nq.astype(np.int32)&255],1).astype(np.int64); _,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel()
    groups=[];ms=mi[order]
    for g in range(len(me.materials)):
        w_=np.where(ms==g)[0]
        if len(w_): m=me.materials[g]; groups.append(dict(n=m.name,c=m.get('hex','#ffffff'),s=int(w_[0]*3),k=int(len(w_)*3)))
    e64=lambda x:base64.b64encode(np.ascontiguousarray(x).tobytes()).decode()
    json.dump(dict(nv=len(ix),groups=groups,pos=e64(pq[ix]),nor=e64(nq[ix]),uv=e64(uq[ix]),idx=e64(inv.astype('<u4'))),open(f'{OUT}/room.json','w')); print('ROOM',len(ix),nt,flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)),'room.blend'))
