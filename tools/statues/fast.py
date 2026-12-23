# Quick preview: z-buffer with a sun, sky light and screen-space shading of hollows.
import numpy as np
from numba import njit
from PIL import Image
@njit(cache=True,fastmath=True)
def ras(X,Y,Z,N,C,T,w,h,zb,nb,cb):
    for t in range(len(T)):
        a,b,c=T[t];x0,y0,x1,y1,x2,y2=X[a],Y[a],X[b],Y[b],X[c],Y[c];d=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
        if abs(d)<1e-9: continue
        for y in range(max(0,int(min(y0,y1,y2))),min(h-1,int(max(y0,y1,y2))+1)+1):
            for x in range(max(0,int(min(x0,x1,x2))),min(w-1,int(max(x0,x1,x2))+1)+1):
                u=((x-x0)*(y2-y0)-(x2-x0)*(y-y0))/d;v=((x1-x0)*(y-y0)-(x-x0)*(y1-y0))/d
                if u<-1e-4 or v<-1e-4 or u+v>1.0001: continue
                z=Z[a]*(1-u-v)+Z[b]*u+Z[c]*v
                if z<zb[y,x]:
                    zb[y,x]=z
                    for k in range(3): nb[y,x,k]=N[a,k]*(1-u-v)+N[b,k]*u+N[c,k]*v;cb[y,x,k]=C[a,k]*(1-u-v)+C[b,k]*u+C[c,k]*v
def tris(f): return np.array([(q[0],q[i],q[i+1]) for q in f for i in range(1,len(q)-1)],np.int64)
def vnorm(v,t):
    n=np.zeros_like(v);c=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]);[np.add.at(n,t[:,k],c) for k in range(3)];return n/(np.linalg.norm(n,axis=1)[:,None]+1e-12)
def view(parts,path,az=(0,75,180),res=(560,800),top=2.5,bottom=-.05,sun=(-.5,.75,.6),cx=0):
    """parts: (vertices, triangles, colour or per-vertex colours)"""
    V=np.concatenate([p[0] for p in parts]);o=np.cumsum([0]+[len(p[0]) for p in parts]);T=np.concatenate([p[1]+o[i] for i,p in enumerate(parts)]);N=np.concatenate([vnorm(p[0],p[1]) for p in parts]);C=np.concatenate([np.broadcast_to(np.asarray(p[2],float),(len(p[0]),3)) for p in parts]).copy();out=[];w,h=res[0]*2,res[1]*2;sc=h/(top-bottom)
    for a in az:
        t=np.radians(a);R=np.array([[np.cos(t),0,-np.sin(t)],[0,1,0],[np.sin(t),0,np.cos(t)]]);p=(V-[cx,0,0])@R.T;n=N@R.T;zb=np.full((h,w),1e9);nb=np.zeros((h,w,3));cb=np.zeros((h,w,3));ras(p[:,0]*sc+w/2,(top-p[:,1])*sc,-p[:,2],n,C,T,w,h,zb,nb,cb)
        m=zb<1e8;nb/=np.linalg.norm(nb,axis=2)[...,None]+1e-9;nb[nb[...,2]<0]*=-1;z=np.where(m,zb,1.);ao=np.zeros((h,w));sh=np.zeros((h,w));L=np.array(sun)/np.linalg.norm(sun)
        for r in (6,14,30,60):
            for k in range(8):
                q=k*np.pi/4+r;dx=int(r*np.cos(q));dy=int(r*np.sin(q));dz=(z-np.roll(z,(dy,dx),(0,1)))*sc;ao+=np.clip(np.arctan2(dz,r)/1.57,0,1)*(np.roll(m,(dy,dx),(0,1)))*np.exp(-np.maximum(0,dz-60)/60)
        for k in range(1,60):
            r=k*3;dx=-L[0]*r;dy=L[1]*r;q=np.roll(z,(int(dy),int(dx)),(0,1));lz=z*sc-L[2]*r;sh=np.maximum(sh,((q*sc<lz-3)&(q*sc>lz-120)).astype(float))
        ao=np.clip(1-ao/32*2.2,0,1);l=np.clip(nb@L,0,1)*(1-sh)*1.5+ao*(.42+.22*nb[...,1]);im=np.where(m[...,None],cb*l[...,None]*[1.,.98,.95],[.42,.47,.55]);im=np.clip(im,0,None);im=im/(1+im*.35);im=np.clip(im,0,1)**(1/2.2)
        out.append(im.reshape(h//2,2,w//2,2,3).mean((1,3)))
    Image.fromarray((np.concatenate(out,1)*255).astype(np.uint8)).save(path)
def preview(fig,path,**k):
    P=[(fig.bv,tris(fig.bf),(.72,.69,.64))]
    for i,(n,q,f) in enumerate(fig.layers): P.append((q,tris(f),[(.75,.72,.68),(.70,.71,.74),(.74,.70,.62)][i%3]))
    view(P,path,**k)
