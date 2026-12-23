# Fuses the parts of one figure into a single skin, paints it, thins it to two levels of detail and bakes its fine shape and colour into pictures.
import numpy as np,pickle,sys,time
from numba import njit
from scipy import ndimage
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
import fast_simplification,xatlas
from sim import samples
from fast import tris,view,vnorm
H=.0052;LAB=['skin','hair','gold','bronze','wood','crest','eye','tunic','cloak','base']
@njit(cache=True)
def splat(D,I,A,N,lo,h,r,signed):
    n=D.shape
    for s in range(len(A)):
        c=((A[s]-lo)/h);i0=int(c[0]);j0=int(c[1]);k0=int(c[2])
        for i in range(max(0,i0-r),min(n[0],i0+r+2)):
            for j in range(max(0,j0-r),min(n[1],j0+r+2)):
                for k in range(max(0,k0-r),min(n[2],k0+r+2)):
                    x=lo[0]+i*h-A[s,0];y=lo[1]+j*h-A[s,1];z=lo[2]+k*h-A[s,2];d=(x*x+y*y+z*z)**.5
                    if d<abs(D[i,j,k]):
                        D[i,j,k]=d if (not signed or x*N[s,0]+y*N[s,1]+z*N[s,2]>=0) else -d
@njit(cache=True)
def occl(S,lo,h,P,N,dirs,steps,reach):
    n=S.shape;out=np.empty(len(P))
    for i in range(len(P)):
        a=0.;w=0.
        for q in range(len(dirs)):
            c=dirs[q,0]*N[i,0]+dirs[q,1]*N[i,1]+dirs[q,2]*N[i,2]
            if c<=.05: continue
            w+=c;v=1.
            for s in range(steps):
                t=.018+reach*(s/steps)**1.5;x=int((P[i,0]+N[i,0]*.012+dirs[q,0]*t-lo[0])/h+.5);y=int((P[i,1]+N[i,1]*.012+dirs[q,1]*t-lo[1])/h+.5);z=int((P[i,2]+N[i,2]*.012+dirs[q,2]*t-lo[2])/h+.5)
                if x<0 or y<0 or z<0 or x>=n[0] or y>=n[1] or z>=n[2]: break
                if S[x,y,z]: v=.0+.6*(t/reach)**2;break
            a+=c*v
        out[i]=a/w
    return out
PAL=dict( # linear-ish sRGB values; assumed, after Roman finds of madder, ochre, Egyptian blue and gilding
 marble=(224,214,196),skin=(224,205,183),hair=(116,80,54),gold=(205,158,74),bronze=(176,128,66),wood=(150,112,78),crest=(150,58,46),base=(212,202,184),eye=(228,220,206),iris=(92,62,42),lip=(180,120,104),brow=(150,104,74))
SCHEME=dict(toga1=dict(tunic=(230,224,212),cloak=(233,227,216),edge=(118,46,70)),toga2=dict(tunic=(229,223,212),cloak=(232,226,215),edge=(124,50,72)),palla=dict(tunic=(222,206,180),cloak=(214,186,176),edge=(150,62,58)),ceres=dict(tunic=(233,226,212),cloak=(222,196,140),edge=(160,92,48)),minerva=dict(tunic=(232,225,212),cloak=(226,214,196),edge=(58,86,124)),apollo=dict(tunic=(230,224,212),cloak=(206,150,136),edge=(196,148,70)),hercules=dict(tunic=(230,224,212),cloak=(208,184,146),edge=(142,84,56)),jupiter=dict(tunic=(230,224,212),cloak=(216,176,170),edge=(132,52,74)))
def thin(v,f,faces):
    import bpy
    me=bpy.data.meshes.new('t');me.vertices.add(len(v));me.vertices.foreach_set('co',v.astype(np.float32).ravel());me.loops.add(len(f)*3);me.loops.foreach_set('vertex_index',f.astype(np.int32).ravel());me.polygons.add(len(f));me.polygons.foreach_set('loop_start',np.arange(len(f),dtype=np.int32)*3);me.update(calc_edges=True);me.validate()
    o=bpy.data.objects.new('t',me);bpy.context.collection.objects.link(o);m=o.modifiers.new('d','DECIMATE');m.ratio=faces/len(me.polygons);m.use_collapse_triangulate=True
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get());q=e.to_mesh();q.calc_loop_triangles();V=np.empty(len(q.vertices)*3,np.float32);q.vertices.foreach_get('co',V);T=np.empty(len(q.loop_triangles)*3,np.int32);q.loop_triangles.foreach_get('vertices',T);e.to_mesh_clear();bpy.data.objects.remove(o);return V.reshape(-1,3),T.reshape(-1,3)
def make(n):
    t0=time.time();F=pickle.load(open(f'fig_{n}.pkl','rb'));lo=np.array([-.75,-.13,-.75]);dim=(np.array([1.5,2.83,1.6])/H).astype(int);D=np.full(dim,.5,np.float32);C=np.full(dim,.5,np.float32);SA=[];SN=[];SL=[];SE=[]
    for l,v,f in F['solids']:
        v=np.asarray(v,float);f=[q for q in f];big=[q for q in f if len(q)>4];a,nn=samples(v,[q for q in f if len(q)<=4],.0032)
        for q in big: # fan the end caps
            c=v[list(q)].mean(0);vv=np.concatenate([v[list(q)],[c]]);m=len(q);b,k=samples(vv,[(i,(i+1)%m,m) for i in range(m)],.0032);a=np.concatenate([a,b]);nn=np.concatenate([nn,k])
        if len(f)>12 and l!='eye':
            c=np.median(v,0);s=np.sign((nn*(a-a.mean(0))).sum(1).mean())
            if l not in('skin',) and s<0: nn=-nn
        if l in('hair','roll'): # open or twisted shells: thin sheet, filled later
            splat(C,C,a,nn,lo,H,3,False)
        else: splat(D,D,a,nn,lo,H,4,True)
        SA.append(a);SN.append(nn);SL.append(np.full(len(a),LAB.index({'roll':'cloak'}.get(l,l))));SE.append(np.full(len(a),1.))
    for l,v,f in F['layers']:
        a,nn=samples(v,f,.0034);splat(C,C,a,nn,lo,H,3,False);nv=f[0][3]-f[0][0] if False else None
        cols=f[0][1]-f[0][0];wrap=l.startswith(('tunic','sleeve'));idx=np.arange(len(v));w=(idx%cols)/(cols-1);row=idx//cols;R=row.max();e=np.minimum(w,1-w)*cols*.022
        if wrap: e=w*cols*.02
        else: e=np.minimum(w*cols*.022,np.where(w<.8,np.minimum(row,R-row)*.02,1))
        tr=cKDTree(v);_,i=tr.query(a,k=1,workers=2);SA.append(a);SN.append(nn);SL.append(np.full(len(a),LAB.index('tunic' if wrap else 'cloak')));SE.append(e[i])
    F_=np.minimum(D,C-.0068)
    # plinth, a slab with worn edges
    g=[lo[k]+H*np.arange(dim[k]) for k in range(3)];q=np.sqrt(np.maximum(abs(g[0])[:,None,None]-.43,0)**2+np.maximum(abs(g[1]+.045)[None,:,None]-.035,0)**2+np.maximum(abs(g[2])[None,None,:]-.41,0)**2)-.012;F_=np.minimum(F_,q.astype(np.float32))
    solid=F_<0;solid=ndimage.binary_closing(solid,iterations=1)|solid;fill=ndimage.binary_fill_holes(solid)
    # close whatever a ball of 9 mm cannot reach from outside: cavities under the cloth
    e=ndimage.distance_transform_edt(~fill);room=e>.009/H;lb,_=ndimage.label(room);out=lb==lb[0,-1,0];fill=fill|~(ndimage.distance_transform_edt(~out)<=.009/H+.8);F_=np.where(fill&(F_>0),-H*.6,F_);F_=np.where(fill&(abs(F_)>H*3),-H*3,F_)
    lab,k=ndimage.label(fill);sz=np.bincount(lab.ravel());sz[0]=0;big=sz.argmax();F_=np.where((lab!=big)&(lab>0),H*2,F_);F_=np.clip(F_,-3*H,3*H);F_=ndimage.gaussian_filter(F_,.62)
    v,f,_,_=marching_cubes(F_,0,spacing=(H,)*3);v=v+lo;f=f.astype(np.int64);N=vnorm(v,f)
    # normals must point out of the stone
    pr=((v+N*H*.8-lo)/H+.5).astype(int).clip(0,dim-1);
    if (F_[tuple(pr.T)]>0).mean()<.5: f=f[:,::-1];N=-N
    SA=np.concatenate(SA);SL=np.concatenate(SL);SE=np.concatenate(SE);tr=cKDTree(SA)
    print(n,'fused',len(v),len(f),round(time.time()-t0),'s',flush=True)
    occ=(F_[::2,::2,::2]<0);rng=np.random.default_rng(0);dr=rng.normal(size=(64,3));dr/=np.linalg.norm(dr,axis=1)[:,None]
    # leave out faces that nobody can see, so that the triangles go where they count
    ex=occl(occ,lo,H*2,v[::1].astype(float),N,dr[:40],14,.5);seen=ex>.045;keep=seen[f].any(1);
    from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
    g=f[keep];_,cl=connected_components(coo_matrix((np.ones(len(g)*2),(np.r_[g[:,0],g[:,1]],np.r_[g[:,1],g[:,2]])),(len(v),)*2),False);sz=np.bincount(cl[g[:,0]]);fv=g[sz[cl[g[:,0]]]>3000];print(n,'visible',len(fv),'of',len(f),flush=True)
    M_=F['marks'];hc=(M_[0]+M_[1])/2+F['Rh']@np.array([0,.0,-.05]);R0,GAIN=.17,2.7
    def warp(p,back=False):
        d=p-hc;r=np.linalg.norm(d,axis=1)+1e-9
        q=np.where(r<R0*GAIN,r/GAIN,r-R0*(GAIN-1)) if back else np.where(r<R0,r*GAIN,r+R0*(GAIN-1));return hc+d*(q/r)[:,None]
    uq=np.unique(fv);mp=np.full(len(v),-1);mp[uq]=np.arange(len(uq));wv=warp(v[uq]);wf=mp[fv]
    hv=cKDTree(v);res={}
    for lod,(faces,size) in enumerate(((12000,1024),(3000,512))):
        a,b=wv.astype(np.float32),wf.astype(np.int32)
        if lod==0: mid=fast_simplification.simplify(a,b,1-110000/len(b),agg=3);print(n,'middle',len(mid[1]),flush=True)
        a,b=thin(*mid,faces);a=warp(a.astype(float),True).astype(np.float32)
        nn=vnorm(a.astype(float),b.astype(np.int64));at=xatlas.Atlas();at.add_mesh(a,b.astype(np.uint32),nn.astype(np.float32));co=xatlas.ChartOptions();co.max_iterations=2;po=xatlas.PackOptions();po.resolution=size;po.padding=3 if lod==0 else 2;po.bilinear=True;po.create_image=False;at.generate(co,po);vm,ix,uv=at[0]
        W_,H_=at.width,at.height;sc=min(1,size/max(W_,H_));uv=uv*[W_,H_]/size*sc if True else uv
        a=a[vm];nn=nn[vm];ix=ix.astype(np.int64);print(n,'lod',lod,len(a),len(ix),'atlas',W_,H_,round(time.time()-t0),'s',flush=True)
        pos,mask=rast(uv*size,ix,a.astype(float),size);p=pos[mask];d,i=hv.query(p,k=4,workers=2);w=1/(d+.0008)**2;w/=w.sum(1)[:,None];nr=(N[i]*w[...,None]).sum(1)
        # stay on the right side of thin parts
        fn,_=rast(uv*size,ix,nn.astype(float),size);bad=(nr*fn[mask]).sum(1)<-.1*np.linalg.norm(fn[mask],axis=1);nr[bad]=fn[mask][bad];nr/=np.linalg.norm(nr,axis=1)[:,None]+1e-9
        ao=occl(occ,lo,H*2,p,nr,dr,16,.55);c=paint(n,F,p,nr,SA,SL,SE,tr,ao);
        IN=np.zeros((size,size,3));IC=np.zeros((size,size,4));IN[mask]=nr*.5+.5;IC[mask,:3]=c[:,:3];IC[mask,3]=ao;im=np.zeros((size,size));im[mask]=c[:,3]
        far=ndimage.distance_transform_edt(~mask,return_distances=False,return_indices=True);IN=IN[far[0],far[1]];IC=IC[far[0],far[1]];im=im[far[0],far[1]]
        res[lod]=dict(v=a,n=nn,uv=uv,f=ix,N=IN,C=IC,M=im)
    pickle.dump(res,open(f'out_{n}.pkl','wb'));print(n,'done',round(time.time()-t0),'s',flush=True)
@njit(cache=True)
def _r(uv,f,A,s,out,mask):
    for t in range(len(f)):
        a,b,c=f[t];x0,y0=uv[a];x1,y1=uv[b];x2,y2=uv[c];d=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
        if abs(d)<1e-12: continue
        for y in range(max(0,int(min(y0,y1,y2))-1),min(s-1,int(max(y0,y1,y2))+1)+1):
            for x in range(max(0,int(min(x0,x1,x2))-1),min(s-1,int(max(x0,x1,x2))+1)+1):
                u=((x+.5-x0)*(y2-y0)-(x2-x0)*(y+.5-y0))/d;v=((x1-x0)*(y+.5-y0)-(x+.5-x0)*(y1-y0))/d
                if u<-.001 or v<-.001 or u+v>1.001: continue
                mask[y,x]=True
                for k in range(3): out[y,x,k]=A[a,k]*(1-u-v)+A[b,k]*u+A[c,k]*v
def rast(uv,f,A,s): o=np.zeros((s,s,3));m=np.zeros((s,s),np.bool_);_r(uv.astype(float),f,A,s,o,m);return o,m
sm_=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def noise(p,s,seed): # cheap smooth noise for uneven paint
    r=np.random.default_rng(seed);q=np.zeros(len(p))
    for k in range(6): w=r.normal(size=3)*s*(1+.35*k);q+=np.sin(p@w+r.uniform(0,6.28)+1.7*np.sin(p@(r.normal(size=3)*s*.7)))/(1+.3*k)
    return q/4
def paint(n,F,p,nr,SA,SL,SE,tr,ao):
    S=SCHEME[n];d,i=tr.query(p,k=10,workers=2);l=SL[i[:,0]];e=SE[i].mean(1);l=np.where((d[:,0]>.03)|(p[:,1]<-.004),LAB.index('base'),l);c=np.array([PAL['marble']]*len(p),float);met=np.zeros(len(p))
    for k in('skin','hair','gold','bronze','wood','crest','base','eye'): c[l==LAB.index(k)]=PAL[k]
    for k in('tunic','cloak'): m=l==LAB.index(k);c[m]=np.array(PAL['marble'])*.72+.28*np.array(S[k]) if k=='cloak' else np.array(PAL['marble'])*.985
    st=(np.isin(SL[i],[LAB.index('cloak')])&(SE[i]<.052)&(SE[i]>.010)).mean(1);st=sm_(.35,.7,st)*np.isin(l,[LAB.index('cloak')])*(1-sm_(.012,.02,d[:,0]));c+=(np.array(S['edge'],float)-c)*(st*.72)[:,None]
    pig=np.isin(l,[LAB.index('hair'),LAB.index('cloak'),LAB.index('crest')]);c[pig]*=(.80+.24*np.clip(ao[pig]*1.5,0,1))[:,None]
    met[l==LAB.index('gold')]=1;met[l==LAB.index('bronze')]=.8
    M=F['marks'];R=F['Rh']
    fl=np.isin(l,[LAB.index('skin'),LAB.index('eye')])
    for q in(0,1):
        z=(p-M[q])@R;r=np.hypot(z[:,0],z[:,1]);near=(abs(z[:,2])<.03)&fl;m=near&(r<.0078);c[m]=PAL['iris'];m=near&(r<.0034);c[m]=(40,28,22)
        b=near&(abs(z[:,1]-.026+.28*np.maximum(0,abs(z[:,0])-.008)**1.05)<.0042)&(abs(z[:,0])<.026);c[b]=.45*c[b]+.55*np.array(PAL['brow'])
    lipc=M[2]*.56+M[3]*.44;z=(p-lipc)@R;m=fl&(abs(z[:,2])<.05)&((z[:,0]/.026)**2+(z[:,1]/.0105)**2<1);c[m]=.4*c[m]+.6*np.array(PAL['lip'])
    # paint thinned by fifteen years of weather: the stone shows on raised and wetted parts
    wear=np.clip(.16+.16*noise(p,9,1)+.10*noise(p,40,2),0,.55)[:,None];c=c*(1-wear)+np.array(PAL['marble'])*wear*(met<.5)[:,None]+c*wear*(met>=.5)[:,None]
    v=1+.035*noise(p,5,3)+.02*noise(p,60,4);c=c*v[:,None]
    return np.concatenate([np.clip(c,0,255)/255,met[:,None]],1)
if __name__=='__main__':
    for n in sys.argv[1:]: make(n)
