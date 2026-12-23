# bake.py snap.npz scan_dir size out.npz : skin colour, scan normals and distance for every texel of the rig's own layout.
import sys,glob,numpy as np,cv2,time,os
from PIL import Image
from embreex import rtcore_scene as rs
from embreex.mesh_construction import TriangleMesh
from fit import normals,uvload
Image.MAX_IMAGE_PIXELS=None;T=time.time()
s=np.load(sys.argv[1]);v=s['v'];l=np.load('/home/user/src-body/mhr-a/assets/lod1.npz');F=l['faces'];t=l['texcoords'];tf=l['texcoord_faces'];S=int(sys.argv[3]);d=sys.argv[2];obj=glob.glob(d+'/*.obj')[0];tex=glob.glob(d+'/*diffuse.png')[0]
o=uvload(obj);V,G,U,GU=o['V'].astype(np.float32),o['F'],o['U'],o['FU'];GN=normals(V.astype(float),G);print('loaded',time.time()-T)
def raster(S): # which triangle and where in it, for every texel
    tri=np.full((S,S),-1,np.int32);B=np.zeros((S,S,2),np.float32);p=np.stack([t[:,0]*S-.5,(1-t[:,1])*S-.5],1)
    from numba import njit
    @njit
    def go(p,f,tri,B):
        for k in range(len(f)):
            a,b,c=p[f[k,0]],p[f[k,1]],p[f[k,2]];den=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
            if abs(den)<1e-12: continue
            for y in range(max(0,int(np.floor(min(a[1],b[1],c[1])))),min(tri.shape[0]-1,int(np.ceil(max(a[1],b[1],c[1]))))+1):
                for x in range(max(0,int(np.floor(min(a[0],b[0],c[0])))),min(tri.shape[0]-1,int(np.ceil(max(a[0],b[0],c[0]))))+1):
                    u=((x-a[0])*(c[1]-a[1])-(c[0]-a[0])*(y-a[1]))/den;w=((b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1]))/den
                    if u>=-1e-4 and w>=-1e-4 and u+w<=1.0001: tri[y,x]=k;B[y,x,0]=u;B[y,x,1]=w
    go(p,tf,tri,B);return tri,B
tri,B=raster(S);M=tri>=0;k=tri[M];b=B[M];w=np.c_[1-b.sum(1),b].astype(np.float32);nn=normals(v,F)
mix=lambda A:np.einsum('ij,ijk->ik',w,A[F[k]]);X=mix(v).astype(np.float32);N=mix(nn);N/=np.linalg.norm(N,axis=1,keepdims=True);N=N.astype(np.float32);print('texels',len(X),time.time()-T)
sc=rs.EmbreeScene();TriangleMesh(sc,V[G]);col=np.zeros((len(X),3),np.float32);sn=np.zeros((len(X),3),np.float32);dist=np.full(len(X),9,np.float32)
im=np.asarray(Image.open(tex).convert('RGB'));H,Wd=im.shape[:2];print('texture',im.shape,time.time()-T)
for a in range(0,len(X),2000000):
    x=X[a:a+2000000];n=N[a:a+2000000];best=np.full(len(x),9.,np.float32)
    for h,sg in((1.2,-1),(0,1)):   # from outside inwards; and from the surface outwards
        q=sc.run((x+n*(h if sg<0 else -.02)).astype(np.float32),(n*sg).astype(np.float32),output=1);g=q['primID'];dd=(q['tfar']-h)*(1 if sg<0 else 1);ok=(g>=0)&(np.abs(dd)<1.2)&(np.abs(dd)<best);i=np.where(ok)[0];g=g[i]
        ww=np.c_[1-q['u'][i]-q['v'][i],q['u'][i],q['v'][i]];gn=np.einsum('ij,ijk->ik',ww,GN[G[g]]);gn/=np.maximum(np.linalg.norm(gn,axis=1,keepdims=True),1e-6);good=(gn*n[i]).sum(1)>.2;i,g,ww,gn=i[good],g[good],ww[good],gn[good]
        uv=np.einsum('ij,ijk->ik',ww,U[GU[g]]);px=(uv[:,0]*Wd-.5).astype(np.float32);py=((1-uv[:,1])*H-.5).astype(np.float32)
        x0=np.clip(np.floor(px).astype(int),0,Wd-2);y0=np.clip(np.floor(py).astype(int),0,H-2);fx=(px-x0)[:,None];fy=(py-y0)[:,None];cc=(im[y0,x0]*(1-fx)+im[y0,x0+1]*fx)*(1-fy)+(im[y0+1,x0]*(1-fx)+im[y0+1,x0+1]*fx)*fy
        col[a+i]=cc;sn[a+i]=gn;best[i]=np.abs(dd[i]);dist[a+i]=dd[i]
    print(a,time.time()-T,flush=True)
out=np.zeros((S,S,3),np.uint8);out[M]=np.clip(col,0,255);D=np.full((S,S),9,np.float32);D[M]=dist;NN=np.zeros((S,S,3),np.float16);NN[M]=sn
np.savez(sys.argv[4],rgb=out,dist=D.astype(np.float16),n=NN,tri=tri,b=B.astype(np.float16));cv2.imwrite('/tmp/c/bake.png',cv2.resize(out[:,:,::-1],(1400,1400),interpolation=cv2.INTER_AREA));print('missing',(np.abs(dist)>8).mean(),time.time()-T)
