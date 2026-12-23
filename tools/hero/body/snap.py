# snap.py fit.npz scan_LOD0.obj out.npz : lets every point of the fitted rig slide onto the scan, smoothly.
import sys,numpy as np,scipy.sparse as sp,scipy.sparse.linalg as sl,time,pickle,os
from scipy.spatial import cKDTree
from fit import load,normals
A='/home/user/src-body/mhr-a/assets/';f=np.load(sys.argv[1]);v=f['v'].astype(float);l=np.load(A+'lod1.npz');F=l['faces'];r=np.load(A+'rig.npz');jn=[str(x) for x in r['joint_names']]
c=sys.argv[2]+'.npz'
if not os.path.exists(c): V,G=load(sys.argv[2]);np.savez(c,V=V.astype(np.float32),F=G)
q=np.load(c);V=q['V'].astype(float);G=q['F'];N=normals(V,G);print('scan',len(V))
keep=~((V[:,1]<.5)|((V[:,1]<1.5)&(N[:,1]>.95)));tree=cKDTree(V[keep]);V,N=V[keep],N[keep]
n=len(v);e=np.unique(np.sort(np.r_[F[:,:2],F[:,1:],F[:,[0,2]]],1),axis=0);W=sp.coo_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(n,n)).tocsr();L=sp.diags(np.asarray(W.sum(1)).ravel())-W;L=sp.diags(1/np.maximum(np.asarray(W.sum(1)).ravel(),1))@L
# parts inside the head and hands with thin fingers follow their surroundings
w=np.zeros((n,127));np.add.at(w,(np.arange(n)[:,None],l['skin_indices']),l['skin_weights']);J=lambda *k:w[:,[i for i,x in enumerate(jn) if any(s in x for s in k)]].sum(1)
comp=sp.csgraph.connected_components(W,False);print('pieces',comp[0],np.bincount(comp[1]));main=comp[1]==np.bincount(comp[1]).argmax()
import marks;nm=os.path.basename(sys.argv[2]).split('_')[0];LI,LX,Rg=marks.targets(nm,l,V);inner=(np.minimum(Rg['r'][1],Rg['l'][1])<3)|(Rg['m'][1]<3)
lock=np.zeros(n);lock[LI]=6;LT=np.zeros((n,3));LT[LI]=LX
hand=J('pinky','ring','middle','index','thumb')>.5;x=v.copy()
for it,(stiff,maxd) in enumerate([(60,2.5),(25,2),(10,1.5),(4,1.2),(1.5,1),(.7,.8),(.5,.8)]):
    nn=normals(x,F);d,j=tree.query(x,k=6);dot=(nn[:,None]*N[j]).sum(2);d=np.where(dot>.5,d,9e9);b=d.argmin(1);dd=d[np.arange(n),b];jj=j[np.arange(n),b];ok=(dd<maxd)&main&~inner&(lock==0)
    if it>3: ok&=~(hand&(dd>.4))
    t=x+nn*((V[jj]-x)*N[jj]).sum(1,keepdims=True)/np.maximum((nn*N[jj]).sum(1,keepdims=True),.5) # along the point's own normal, so that the grid does not bunch up
    t=np.where(lock[:,None]>0,LT,t);C=sp.diags(ok.astype(float)+lock);M=(C+stiff*(L.T@L)+1e-4*sp.eye(n)).tocsc();s=sl.splu(M);x=x+np.stack([s.solve((C@(t-x))[:,k]) for k in range(3)],1)
    print(it,'used',ok.mean().round(3),'mean',dd[ok].mean().round(4),'p95',np.percentile(dd[ok],95).round(4),flush=True)
np.savez(sys.argv[3],v=x,s=f['s'],I=f['I'],P=f['P'],E=f['E'],comp=comp[1],main=main)
