# Re-light and bake the saved room (same mesh + UVs as the day bake). run: blender -b room.blend -P room_night.py -- outdir samples
import bpy,sys,math,numpy as np
A=sys.argv[sys.argv.index('--')+1:]; OUT=A[0]; SMP=int(A[1]); S=bpy.context.scene; R=bpy.data.objects['room']
def col(h): h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in(0,2,4)]; return [x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c]+[1]
for o in [o for o in bpy.data.objects if o.type=='LIGHT']: bpy.data.objects.remove(o)
def light(t,x,y,z,e,c,**k):
    d=bpy.data.lights.new('n',t); d.energy=e; d.color=col(c)[:3]
    for a,b in k.items(): setattr(d,a,b)
    o=bpy.data.objects.new('n',d); S.collection.objects.link(o); o.location=(x,-z,y)
bg=S.world.node_tree.nodes['Background']; bg.inputs[0].default_value=col('#2b3f78'); bg.inputs[1].default_value=.55
z0=-4.2; light('POINT',-4.75,3.2,z0+.75,150,'#ffc070',shadow_soft_size=.25); light('POINT',4.35,4.2,z0+1.6,55,'#ffc88a',shadow_soft_size=.4); light('AREA',.4,5.1,2.2,120,'#ffd9a8',size=3.5)
bpy.data.materials['shade'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=5
S.cycles.samples=SMP; S.cycles.sample_clamp_indirect=1.5; S.cycles.blur_glossy=1
try:
    pr=bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type='METAL'; pr.get_devices(); [setattr(d,'use',d.type=='METAL') for d in pr.devices]; S.cycles.device='GPU'
except Exception as e: print('gpu',e)
SZ=2048; im=bpy.data.images.new('LMN',SZ,SZ,float_buffer=True)
for m in R.data.materials:
    n=m.node_tree.nodes.new('ShaderNodeTexImage'); n.image=im; m.node_tree.nodes.active=n
bpy.ops.object.select_all(action='DESELECT'); R.select_set(True); bpy.context.view_layer.objects.active=R; R.data.uv_layers.active=R.data.uv_layers['LM']
bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},use_clear=True)
a=np.empty(SZ*SZ*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(SZ,SZ,4)[...,:3]
k=(a+np.roll(a,1,0)+np.roll(a,-1,0)+np.roll(a,1,1)+np.roll(a,-1,1))/5; m=np.abs(a-k).sum(-1,keepdims=True)>.25*k.sum(-1,keepdims=True)+.02; a=np.where(m,k,a)
for _ in range(3):  # edge-aware smoothing of leftover grain
    acc=a.copy(); wt=np.ones(a.shape[:2]+(1,),np.float32); l=a.sum(-1,keepdims=True)
    for dy,dx in((0,1),(0,-1),(1,0),(-1,0),(1,1),(-1,-1),(1,-1),(-1,1)):
        q=np.roll(np.roll(a,dy,0),dx,1); ql=q.sum(-1,keepdims=True); w=np.exp(-((ql-l)/(.22*l+.02))**2); acc+=q*w; wt+=w
    a=acc/wt
out=bpy.data.images.new('OUTN',SZ,SZ); out.colorspace_settings.name='Non-Color'; b=np.ones((SZ,SZ,4),np.float32); b[...,:3]=np.sqrt(np.clip(a/4,0,1)); out.pixels.foreach_set(b.ravel()); out.file_format='WEBP'; out.filepath_raw=OUT+'/room_night.webp'; S.render.image_settings.file_format='WEBP'; S.render.image_settings.quality=90; out.save(); print('BAKED night',float(a.mean()))
