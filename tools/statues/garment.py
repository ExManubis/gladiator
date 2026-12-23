# Lays pleated cloth round a posed body and lets Blender's cloth solver settle it.
import bpy,numpy as np,time
from body import *
b3=lambda a:np.stack([a[...,0],-a[...,2],a[...,1]],-1)     # y-up to Blender
y3=lambda a:np.stack([a[...,0],a[...,2],-a[...,1]],-1)
def obj(name,v,f,mat=None,smooth=True):
    me=bpy.data.meshes.new(name);me.from_pydata(b3(np.asarray(v)).tolist(),[],[list(map(int,q)) for q in f]);me.update();o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o)
    if mat: me.materials.append(mat)
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return o
def sub(v,faces):
    u=np.unique([a for q in faces for a in q]);ix=np.full(len(v),-1);ix[u]=np.arange(len(u));return v[u],[[ix[a] for a in q] for q in faces],u
def side_weight(names,n):
    w=np.zeros(n)
    for b in names:
        for i,x in W.get(b,[]): w[i]+=x
    return w
ARM=lambda s,hand=True:[f'{b}.{s}' for b in ['upperarm01','upperarm02','lowerarm01','lowerarm02']+(['wrist']+[f'metacarpal{i}' for i in range(1,5)]+[f'finger{i}-{j}' for i in range(1,6) for j in (1,2,3)] if hand else [])]
class Hull:
    """Smallest convex outline of the chosen body parts at each height, as radius(theta,y) about a centre line."""
    def __init__(s,pts,cy=None,na=144,dy=.02,top=2.4):
        s.ys=np.arange(0,top,dy);s.na=na;s.th=np.linspace(0,2*np.pi,na,endpoint=False);s.c=np.zeros((len(s.ys),2));s.r=np.zeros((len(s.ys),na));d=np.stack([np.sin(s.th),np.cos(s.th)],1)
        for i,y in enumerate(s.ys):
            q=pts[abs(pts[:,1]-y)<.03][:,[0,2]]
            if len(q)<4: s.r[i]=np.nan;continue
            s.c[i]=(q.max(0)+q.min(0))/2
        ok=~np.isnan(s.r[:,0])
        for k in (0,1): 
            s.c[:,k]=np.interp(s.ys,s.ys[ok],s.c[ok,k]);s.c[:,k]=np.convolve(np.pad(s.c[:,k],8,'edge'),np.ones(17)/17,'valid')
        for i,y in enumerate(s.ys):
            if not ok[i]: continue
            q=pts[abs(pts[:,1]-y)<.03][:,[0,2]]-s.c[i];h=(q@d.T).max(0)
            # radius of the convex set in direction t: min over n of h(n)/cos(n-t)
            co=np.cos(s.th[:,None]-s.th[None]);co[co<.05]=np.nan;s.r[i]=np.nanmin(h[None]/co,1)
        for k in range(na): s.r[:,k]=np.interp(s.ys,s.ys[ok],s.r[ok,k]);s.r[:,k]=np.convolve(np.pad(s.r[:,k],3,'edge'),np.ones(7)/7,'valid')
    def at(s,th,y,off=0):
        i=np.clip(np.asarray(y)/(s.ys[1]-s.ys[0]),0,len(s.ys)-1.001);a=i.astype(int);f=i-a;t=(np.asarray(th)%(2*np.pi))/(2*np.pi)*s.na;b=t.astype(int)%s.na;g=t-np.floor(t);R=lambda A:(1-f)*((1-g)*A[a,b]+g*A[a,(b+1)%s.na])+f*((1-g)*A[a+1,b]+g*A[a+1,(b+1)%s.na])
        r=R(s.r)+off;cx=(1-f)*s.c[a,0]+f*s.c[a+1,0];cz=(1-f)*s.c[a,1]+f*s.c[a+1,1];return np.stack([cx+r*np.sin(th),np.asarray(y)*np.ones_like(r),cz+r*np.cos(th)],-1)
def grid_faces(nu,nv,wrap=False):
    f=[]
    for i in range(nu if wrap else nu-1):
        for j in range(nv-1): a=i*nv+j;b=((i+1)%nu)*nv+j;f.append((a,b,b+1,a+1))
    return f
def smooth_noise(n,k,seed):
    r=np.random.default_rng(seed);x=np.linspace(0,k,n);p=r.uniform(-1,1,int(k)+3);i=x.astype(int);t=x-i;t=t*t*(3-2*t);return p[i]*(1-t)+p[i+1]*t
def settle(o,pins,colliders,frames=70,mass=.35,stiff=18,bend=.35,thick=.006,quality=8,selfc=True,shrink=0,gravity=1,damp=1.5,air=1.5,strength=None):
    t0=time.time();s=bpy.context.scene;s.frame_start=1;s.frame_end=frames;s.gravity=(0,0,-9.81*gravity)
    for c in colliders:
        if not any(m.type=='COLLISION' for m in c.modifiers): c.modifiers.new('col','COLLISION')
        c.collision.thickness_outer=thick;c.collision.cloth_friction=12;c.collision.damping=.4
    vg=o.vertex_groups.new(name='pin')
    for i,w in pins.items(): vg.add([int(i)],float(w),'REPLACE')
    m=o.modifiers.new('cloth','CLOTH');q=m.settings;q.quality=quality;q.mass=mass;q.tension_stiffness=q.compression_stiffness=stiff;q.shear_stiffness=stiff*.35;q.bending_stiffness=bend;q.air_damping=air;q.tension_damping=q.compression_damping=damp;q.shear_damping=damp;q.bending_damping=.5;q.vertex_group_mass='pin';q.pin_stiffness=5;q.shrink_min=shrink
    c=m.collision_settings;c.distance_min=thick;c.use_self_collision=selfc;c.self_distance_min=thick*.8;c.collision_quality=3;c.self_friction=8
    m.point_cache.frame_start=1;m.point_cache.frame_end=frames
    for f in range(1,frames+1): s.frame_set(f)
    dg=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(dg).to_mesh();v=np.empty(len(e.vertices)*3);e.vertices.foreach_get('co',v);v=v.reshape(-1,3).copy();o.modifiers.remove(m);o.data.vertices.foreach_set('co',v.ravel());o.data.update();s.frame_set(1)
    print(o.name,'settled',len(v),'verts',round(time.time()-t0),'s',flush=True);return y3(v)
