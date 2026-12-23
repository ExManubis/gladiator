# Small position-based cloth solver: stretch, shear and bend links, a distance field for the body, and cloth against cloth.
import numpy as np,time
from numba import njit
from scipy.spatial import cKDTree
class Field:
    """Signed distance to a set of surfaces on a regular grid."""
    h=.016
    def __init__(s,lo=(-.95,-.05,-.8),hi=(.95,2.65,.95)):
        s.lo=np.array(lo);s.n=(np.ceil((np.array(hi)-s.lo)/s.h)).astype(int)+1;s.d=np.full(s.n,.5,np.float32)
    def pts(s): return np.stack(np.meshgrid(*[s.lo[k]+s.h*np.arange(s.n[k]) for k in range(3)],indexing='ij'),-1).reshape(-1,3)
    def add_solid(s,v,quads):
        a,n=samples(v,quads);t=cKDTree(a);p=s.pts();bb=((p>a.min(0)-.05)&(p<a.max(0)+.05)).all(1);d=np.full(len(p),.4);i=np.zeros(len(p),int);d[bb],i[bb]=t.query(p[bb],k=1,workers=2,distance_upper_bound=.25,eps=.05);d=np.minimum(d,.4);i[i>=len(a)]=0
        # sign from several neighbours is not needed: samples are dense
        sg=np.sign(((p-a[i])*n[i]).sum(1));sg[sg==0]=1;sg[d>=.4]=1;s.d=np.minimum(s.d,(d*sg).reshape(s.n).astype(np.float32));return s
    def add_sheet(s,v,quads,thick=.008):
        a,n=samples(v,quads);t=cKDTree(a);p=s.pts();m=(s.d.ravel()>.0)&(s.d.ravel()<.35);m&=((p>a.min(0)-.05)&(p<a.max(0)+.05)).all(1);d=np.full(len(p),.4);d[m],_=t.query(p[m],k=1,workers=2,distance_upper_bound=.06,eps=.05);d=np.minimum(d,.4);s.d=np.minimum(s.d,(d-thick).reshape(s.n).astype(np.float32));return s
    def add_shell(s,v,quads,thick=.007):
        # closed tube of cloth: just inside it counts as inside, up to 6 cm deep
        a,n=samples(v,quads);c=v.mean(0);
        t=cKDTree(a);p=s.pts();m=((p>a.min(0)-.05)&(p<a.max(0)+.05)).all(1)&(s.d.ravel()>0);d=np.full(len(p),.4);dd,i=t.query(p[m],k=6,workers=2,distance_upper_bound=.07,eps=.05);ok=np.isfinite(dd[:,0]);i[i>=len(a)]=0
        sg=np.sign((np.where(np.isfinite(dd),((p[m][:,None]-a[i])*n[i]).sum(2),0)/(np.where(np.isfinite(dd),dd,1)+.004)).sum(1));d[m]=np.where(ok,np.minimum(dd[:,0],.4)*np.where(sg<0,-1,1),.4)-thick;s.d=np.minimum(s.d,d.reshape(s.n).astype(np.float32));return s
    def copy(s): f=Field();f.d=s.d.copy();return f
def samples(v,quads,step=.007):
    P=[];N=[]
    q=np.array([list(f)[:4] if len(f)>3 else [f[0],f[1],f[2],f[2]] for f in quads]);a,b,c,d=[v[q[:,k]] for k in range(4)];n=np.cross(c-a,d-b);bad=np.linalg.norm(n,axis=1)<1e-12;n[bad]=np.cross(b-a,c-a)[bad];n/=np.linalg.norm(n,axis=1)[:,None]+1e-12
    L=np.maximum.reduce([np.linalg.norm(b-a,axis=1),np.linalg.norm(c-b,axis=1),np.linalg.norm(d-c,axis=1),np.linalg.norm(a-d,axis=1)]);k=np.clip(np.ceil(L/step).astype(int),1,40)
    for m in np.unique(k):
        w=k==m
        for i in range(m):
            for j in range(m):
                x=(i+.5)/m;y=(j+.5)/m;P.append((1-x)*(1-y)*a[w]+x*(1-y)*b[w]+x*y*c[w]+(1-x)*y*d[w]);N.append(n[w])
    return np.concatenate(P),np.concatenate(N)
@njit(cache=True,fastmath=True)
def sd(D,lo,h,x,y,z):
    a=(x-lo[0])/h;b=(y-lo[1])/h;c=(z-lo[2])/h;n=D.shape
    if a<1 or b<1 or c<1 or a>=n[0]-2 or b>=n[1]-2 or c>=n[2]-2: return .4,0.,1.,0.
    i=int(a);j=int(b);k=int(c);u=a-i;v=b-j;w=c-k
    c00=D[i,j,k]*(1-u)+D[i+1,j,k]*u;c10=D[i,j+1,k]*(1-u)+D[i+1,j+1,k]*u;c01=D[i,j,k+1]*(1-u)+D[i+1,j,k+1]*u;c11=D[i,j+1,k+1]*(1-u)+D[i+1,j+1,k+1]*u
    e0=c00*(1-v)+c10*v;e1=c01*(1-v)+c11*v;d=e0*(1-w)+e1*w
    gz=e1-e0;gy=(c10-c00)*(1-w)+(c11-c01)*w
    gx=((D[i+1,j,k]-D[i,j,k])*(1-v)+(D[i+1,j+1,k]-D[i,j+1,k])*v)*(1-w)+((D[i+1,j,k+1]-D[i,j,k+1])*(1-v)+(D[i+1,j+1,k+1]-D[i,j+1,k+1])*v)*w
    l=(gx*gx+gy*gy+gz*gz)**.5+1e-9;return d,gx/l,gy/l,gz/l
@njit(cache=True,fastmath=True)
def run(P,inv,E,L,K,D,lo,h,steps,iters,dt,g,damp,thick,fric,selfd,floor,ctr,rmax):
    n=len(P);V=np.zeros_like(P);Q=P.copy();ns=65536;head=np.empty(ns,np.int64);nxt=np.empty(n,np.int64);R=P.copy();mv=0.
    for s in range(steps):
        for i in range(n):
            if inv[i]>0:
                for k in range(3): V[i,k]*=damp
                V[i,1]-=g*dt
                for k in range(3):
                    if V[i,k]>1.2: V[i,k]=1.2
                    if V[i,k]<-1.2: V[i,k]=-1.2
            for k in range(3): Q[i,k]=P[i,k];P[i,k]+=V[i,k]*dt if inv[i]>0 else 0.
        for it in range(iters):
            fwd=it%2==0
            for q in range(len(E)):
                e=q if fwd else len(E)-1-q;a=E[e,0];b=E[e,1];w=inv[a]+inv[b]
                if w==0: continue
                dx=P[b,0]-P[a,0];dy=P[b,1]-P[a,1];dz=P[b,2]-P[a,2];l=(dx*dx+dy*dy+dz*dz)**.5+1e-12;c=l-L[e];k=K[e]
                if k<0:                      # bend link: only resists folding tighter than the rest length
                    if c>0: continue
                    k=-k
                c=c/l*k/w;P[a,0]+=inv[a]*c*dx;P[a,1]+=inv[a]*c*dy;P[a,2]+=inv[a]*c*dz;P[b,0]-=inv[b]*c*dx;P[b,1]-=inv[b]*c*dy;P[b,2]-=inv[b]*c*dz
            if it%3==2 or it==iters-1:
                for i in range(n):
                    if inv[i]==0: continue
                    d,x,y,z=sd(D,lo,h,P[i,0],P[i,1],P[i,2])
                    if d<thick:
                        c=min(thick-d,.02);P[i,0]+=c*x;P[i,1]+=c*y;P[i,2]+=c*z
                        mx=P[i,0]-Q[i,0];my=P[i,1]-Q[i,1];mz=P[i,2]-Q[i,2];t=mx*x+my*y+mz*z;f=fric;P[i,0]-=f*(mx-t*x);P[i,1]-=f*(my-t*y);P[i,2]-=f*(mz-t*z)
                    if P[i,1]<floor:
                        P[i,1]=floor;P[i,0]-=.6*(P[i,0]-Q[i,0]);P[i,2]-=.6*(P[i,2]-Q[i,2])
                    if rmax[i]>0:
                        dx=P[i,0]-ctr[i,0];dz=P[i,2]-ctr[i,1];l=(dx*dx+dz*dz)**.5
                        if l>rmax[i]: P[i,0]=ctr[i,0]+dx*rmax[i]/l;P[i,2]=ctr[i,1]+dz*rmax[i]/l
        if selfd>0:
            cs=selfd;head[:]=-1
            for i in range(n):
                a=int(np.floor(P[i,0]/cs));b=int(np.floor(P[i,1]/cs));c=int(np.floor(P[i,2]/cs));q=((a*73856093)^(b*19349663)^(c*83492791))&(ns-1);nxt[i]=head[q];head[q]=i
            for i in range(n):
                a0=int(np.floor(P[i,0]/cs));b0=int(np.floor(P[i,1]/cs));c0=int(np.floor(P[i,2]/cs))
                for a in range(a0-1,a0+2):
                    for b in range(b0-1,b0+2):
                        for c in range(c0-1,c0+2):
                            j=head[((a*73856093)^(b*19349663)^(c*83492791))&(ns-1)]
                            while j>=0:
                                if j>i:
                                    dx=P[j,0]-P[i,0];dy=P[j,1]-P[i,1];dz=P[j,2]-P[i,2];l2=dx*dx+dy*dy+dz*dz
                                    if l2<selfd*selfd and l2>1e-12:
                                        r2=(R[j,0]-R[i,0])**2+(R[j,1]-R[i,1])**2+(R[j,2]-R[i,2])**2
                                        if r2>2.2*selfd*selfd or True:
                                            w=inv[i]+inv[j]
                                            if w>0:
                                                l=l2**.5;c1=.5*(selfd-l)/l/w
                                                P[i,0]-=inv[i]*c1*dx;P[i,1]-=inv[i]*c1*dy;P[i,2]-=inv[i]*c1*dz;P[j,0]+=inv[j]*c1*dx;P[j,1]+=inv[j]*c1*dy;P[j,2]+=inv[j]*c1*dz
                                j=nxt[j]
        mv=0.
        for i in range(n):
            for k in range(3): V[i,k]=(P[i,k]-Q[i,k])/dt
            mv+=abs(V[i,0])+abs(V[i,1])+abs(V[i,2])
    return mv/n
@njit(cache=True)
def clear(P,D,lo,h,thick,skip):
    for i in range(len(P)):
        if skip[i]: continue
        for k in range(25):
            d,x,y,z=sd(D,lo,h,P[i,0],P[i,1],P[i,2])
            if d>=thick: break
            c=min(thick-d,.03);P[i,0]+=c*x;P[i,1]+=c*y;P[i,2]+=c*z
    return P
def links(nu,nv,du,dv,wrap,shear=.12,bend=.12,stretch=1.):
    """du[i,j]: cloth length from column i to i+1; dv[i,j]: from row j to j+1."""
    id=np.arange(nu*nv).reshape(nu,nv);E=[];L=[];K=[]
    def add(a,b,l,k): E.append(np.stack([a.ravel(),b.ravel()],1));L.append(np.broadcast_to(l,a.shape).ravel());K.append(np.full(a.size,k))
    r=(lambda k:np.roll(id,-k,0)) if wrap else (lambda k:id[k:]);c=lambda k:id if wrap else id[:nu-k];m=len(du)
    add(c(1),r(1),du,stretch);add(id[:,:-1],id[:,1:],dv,stretch);dg=np.hypot((du[:,1:]+du[:,:-1])/2,dv[:m]);add(c(1)[:,:-1],r(1)[:,1:],dg,shear);add(c(1)[:,1:],r(1)[:,:-1],dg,shear)
    for k,b,o in ((2,bend,.94),(4,bend*.6,.80)):
        add(c(k),r(k),(sum(np.roll(du,-q,0) for q in range(k)) if wrap else sum(du[q:m-(k-1)+q] for q in range(k)))*o,-b);n=dv.shape[1];add(id[:,:-k],id[:,k:],sum(dv[:,q:n-(k-1)+q] for q in range(k))*o,-b)
    return np.concatenate(E).astype(np.int64),np.concatenate(L).astype(float),np.concatenate(K)
def lengths(P,wrap): return np.linalg.norm((np.roll(P,-1,0) if wrap else P[1:])-(P if wrap else P[:-1]),axis=-1),np.linalg.norm(P[:,1:]-P[:,:-1],axis=-1)
def settle(P,nu,nv,field,pins,wrap=False,rest=None,steps=300,iters=18,shear=.12,bend=.12,stretch=1.,damp=.97,thick=.006,fric=.35,selfd=.011,floor=.012,belt=None,name='',g=9.8,keep=False):
    t=time.time();P=P.reshape(-1,3).astype(float).copy();rest=lengths(P.reshape(nu,nv,3),wrap) if rest is None else rest;inv=np.ones(len(P));inv[list(pins)]=0;P=clear(P,field.d,field.lo,field.h,thick,(inv==0)&keep);E,L,K=links(nu,nv,*rest,wrap,shear,bend,stretch)
    ctr=np.zeros((len(P),2));rmax=np.zeros(len(P))
    if belt is not None: ctr,rmax=belt
    o=np.argsort(E[:,0],kind='stable');E=E[o];L=L[o];K=K[o]
    m=run(P,inv,E,L,K,field.d,field.lo,field.h,steps,iters,1/90,g,damp,thick,fric,selfd,floor,ctr,rmax);print(name,len(P),'verts, still moving at',round(m,3),'m/s,',round(time.time()-t,1),'s',flush=True);return P
