# Face landmarks: lid edges and the line of the mouth, picked by eye on the straight views of front.py. Pixels there -> cm.
import numpy as np,scipy.sparse as sp,json,os
from scipy.spatial import cKDTree
def rings(l):
    F=l['faces'];n=len(l['base_shape']);t=l['texcoords'];tf=l['texcoord_faces'];e=np.r_[F[:,:2],F[:,1:],F[:,[2,0]]];A=sp.csr_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(n,n));u=t[tf];LU=np.stack([np.linalg.norm(u[:,i]-u[:,(i+1)%3],axis=1) for i in range(3)],1);m=u.mean(1);a=LU.max(1)/np.maximum(LU.min(1),1e-9);o={}
    for k,cx,cy,r in(('r',.193,.825,.022),('l',.307,.825,.022),('m',.25,.69,.04)):
        c=np.where((np.hypot(m[:,0]-cx,1-m[:,1]-cy)<r)&(a>3.3)&(LU.max(1)>.009))[0];d=np.full(n,99);f=np.unique(F[c]);d[f]=0
        for s in range(1,9): nb=np.unique(A[f].indices);f=nb[d[nb]==99];d[f]=s
        o[k]=(c,d)
    return o
MARK={ # his right eye: outer corner, upper lid, inner corner / outer corner, lower lid, inner corner; the left one from the inner corner outwards; mouth from right to left
 'HSR0042-Body-045':dict(at=(-4.4,164),ru=[(185,360),(235,330),(285,318),(340,337),(385,392)],rl=[(185,360),(235,383),(285,397),(340,392),(385,392)],lu=[(625,385),(668,345),(725,322),(780,332),(822,357)],ll=[(625,385),(670,395),(725,400),(780,383),(822,357)],m=[(335,853),(385,842),(440,831),(515,848),(590,831),(645,840),(695,850)]),
 'HSR0040-Body-074':dict(at=(-3.7,168),ru=[(205,340),(240,318),(290,307),(345,315),(400,350)],rl=[(205,340),(240,363),(290,374),(345,366),(400,350)],lu=[(600,350),(650,315),(705,303),(760,314),(800,335)],ll=[(600,350),(650,362),(705,370),(760,360),(800,335)],m=[(318,818),(370,826),(430,829),(500,832),(570,834),(630,833),(680,828)]),
}
def targets(name,l,V):
    M=MARK[name];cx,cy=M['at'];R=rings(l);b=l['base_shape'];I=[];X=[]
    P=lambda k:np.array([(cx+(x-500)*.016,cy-(y-500)*.016) for x,y in M[k]])
    def put(vs,curve): # points of the rig, ordered by x, spread along the curve as they are on the rig
        vs=np.asarray(vs);x=b[vs,0];s=(x-lo)/(hi-lo);c=P(curve);k=np.linspace(0,1,40);d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(c,axis=0),axis=1))];q=c[:,0];u=(q-q[0])/(q[-1]-q[0]);from_=np.interp(s,u,q);I.extend(vs.tolist());X.extend(np.stack([from_,np.interp(s,u,c[:,1])],1).tolist())
    for e in'rl':
        d=R[e][1];ring=np.where(d==0)[0];mid=b[ring].mean(0);rim=np.where((d==3)&(b[:,2]>b[ring,2].min()-.5))[0];lo,hi=b[ring,0].min()-.02,b[ring,0].max()+.02
        up=rim[(b[rim,1]>mid[1]+.1)&(b[rim,0]>lo+.12)&(b[rim,0]<hi-.12)];lw=np.where((d==2)&(b[:,1]<mid[1])&(b[:,0]>lo+.12)&(b[:,0]<hi-.12))[0];lw=lw[[(b[lw[np.abs(b[lw,0]-b[i,0])<.09],1]<=b[i,1]+1e-6).all() for i in lw]];put(up,e+'u');put(lw,e+'l')
    d=R['m'][1];ring=np.where(d==0)[0];lo,hi=b[ring,0].min()-.25,b[ring,0].max()+.25;rim=np.where((d==3)&(b[:,0]>lo)&(b[:,0]<hi))[0];put(rim,'m')
    I=np.array(I);X=np.array(X);f=V[(V[:,2]>0)];t=cKDTree(f[:,:2]);z=[]
    for x in X: j=t.query_ball_point(x,.12);z.append(np.median(np.sort(f[j,2])[-8:]) if j else np.nan)
    z=np.array(z);g=~np.isnan(z);return I[g],np.c_[X,z][g],R
