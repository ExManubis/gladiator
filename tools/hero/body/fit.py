# fit.py scan.obj out.npz : Meta's MHR rig (Apache-2.0) onto a scan (HSRD-100, CC BY 4.0). Units of the rig: cm, y up, facing +z.
import sys,time,numpy as np,torch
sys.path.insert(0,'/home/user/src-body/MHR')
from pathlib import Path
from scipy.spatial import cKDTree
from mhr import MHR
torch.set_num_threads(4)
def load(p):
    V=[];F=[]
    for l in open(p):
        if l.startswith('v '): V.append(l.split()[1:4])
        elif l.startswith('f '): F.append([int(q.split('/')[0])-1 for q in l.split()[1:4]])
    V=np.array(V,float);F=np.array(F)
    return np.stack([-V[:,0],V[:,2],V[:,1]],1)*100,F
def normals(V,F):
    n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);o=np.zeros_like(V)
    for i in range(3): np.add.at(o,F[:,i],n)
    return o/np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-9)
def uvload(obj): # the scan with its picture coordinates, kept beside it for the next time
    import os
    c=obj+'.uv.npz'
    if not os.path.exists(c):
        V=[];U=[];G=[];GU=[]
        for q in open(obj):
            if q.startswith('v '): V.append(q.split()[1:4])
            elif q.startswith('vt '): U.append(q.split()[1:3])
            elif q.startswith('f '): p=[k.split('/') for k in q.split()[1:4]];G.append([int(k[0])-1 for k in p]);GU.append([int(k[1])-1 for k in p])
        V=np.array(V,np.float32);np.savez(c,V=np.stack([-V[:,0],V[:,2],V[:,1]],1)*100,F=np.array(G),U=np.array(U,np.float32),FU=np.array(GU))
    return np.load(c)
if __name__=='__main__':
    V,F=load(sys.argv[1]);N=normals(V,F)
    # throw away loose crumbs and the floor sheet round the feet
    import scipy.sparse as sp;from scipy.sparse.csgraph import connected_components
    g=sp.coo_matrix((np.ones(len(F)*2),(np.r_[F[:,0],F[:,1]],np.r_[F[:,1],F[:,2]])),(len(V),)*2);_,c=connected_components(g,False);big=c==np.bincount(c).argmax()
    print('verts',len(V),'kept',big.sum(),'box',V[big].min(0),V[big].max(0))
    keep=big&~((V[:,1]<.7)|((V[:,1]<1.5)&(N[:,1]>.95)));V,N=V[keep],N[keep]
    tree=cKDTree(V);tV=torch.tensor(V,dtype=torch.float32);tN=torch.tensor(N,dtype=torch.float32)
    m=MHR.from_files(folder=Path('/home/user/src-body/mhr-a/assets'),device=torch.device('cpu'),lod=1);r=np.load('/home/user/src-body/mhr-a/assets/rig.npz');names=[str(x) for x in r['parameter_names']][:204];Fm=m.faces.numpy() if hasattr(m.faces,'numpy') else np.asarray(m.faces)
    lo=np.full(204,-9.);hi=np.full(204,9.)
    for a,b,i in zip(r['limit_min'],r['limit_max'],r['limit_parameter_index']):
        if i<204: lo[i]=max(lo[i],a);hi[i]=min(hi[i],b)
    lo,hi=torch.tensor(lo,dtype=torch.float32),torch.tensor(hi,dtype=torch.float32)
    I=torch.zeros(1,45,requires_grad=True);P=torch.zeros(1,204,requires_grad=True);E=torch.zeros(1,72,requires_grad=True)
    idx={n:i for i,n in enumerate(names)};ty=lambda s:[i for n,i in idx.items() if s(n)]
    root=ty(lambda n:n.startswith('root'));finger=ty(lambda n:any(k in n for k in('thumb','index','middle','ring','pinky')));scale=ty(lambda n:n.startswith('scale') or 'length_flexible' in n or 'width_flexible' in n);body=[i for i in range(204) if i not in root+finger+scale]
    import marks,os;nm=os.path.basename(sys.argv[1]).split('_')[0];LM=marks.targets(nm,np.load('/home/user/src-body/mhr-a/assets/lod1.npz'),V) if nm in marks.MARK else None
    if LM: li=torch.tensor(LM[0]);lt=torch.tensor(LM[1],dtype=torch.float32);print('landmarks',len(li))
    wl=0.
    def run(steps,lr,groups,wI,wE,every=10,maxd=15,cosmin=.3):
        mask=torch.zeros(1,204);mask[0,sum(groups,[])]=1
        opt=torch.optim.Adam([{'params':[P],'lr':lr},{'params':[I],'lr':lr*4 if wI else 0},{'params':[E],'lr':lr*2 if wE else 0}])
        for k in range(steps):
            v,s=m(I,P,E);v=v[0]
            if k%every==0:
                q=v.detach().numpy();n=normals(q,Fm);d,j=tree.query(q);ok=(d<maxd)&((n*N[j]).sum(1)>cosmin);j=torch.tensor(j);ok=torch.tensor(ok)
                bt=cKDTree(q);S=np.random.default_rng(k).choice(len(V),12000);d2,j2=bt.query(V[S]);ok2=(d2<maxd)&((n[j2]*N[S]).sum(1)>cosmin);S=torch.tensor(S);j2=torch.tensor(j2);ok2=torch.tensor(ok2)
            e=(v[ok]-tV[j[ok]]);a=((e*tN[j[ok]]).sum(1)**2+.15*(e**2).sum(1))
            f=(v[j2[ok2]]-tV[S[ok2]]);b=((f*tN[S[ok2]]).sum(1)**2+.15*(f**2).sum(1))
            hub=lambda x:(torch.sqrt(x+1)-1).mean()
            L=hub(a)*2+hub(b)*2+wreg*((I[0]**2).mean()+((P[0,scale])**2).mean()*4)+.02*(E**2).mean()+4*(torch.relu(P[0]-hi)**2+torch.relu(lo-P[0])**2).sum()+.02*(P[0,finger]**2).sum()
            if LM and wl: q=v[li]-lt;L=L+wl*((q[:,:2]**2).sum(1).mean()+.2*(q[:,2]**2).mean())
            opt.zero_grad();L.backward();P.grad*=mask;opt.step()
        dd=np.sqrt(a.detach().numpy());print(f'{steps} loss {L.item():.3f} mean {dd.mean():.3f} cm p95 {np.percentile(dd,95):.3f} matched {ok.float().mean():.2f}',round(time.time()-T),'s',flush=True)
    T=time.time();wreg=.05
    with torch.no_grad(): v,_=m(I,P,E);P[0,:3]=0
    off=(V.max(0)+V.min(0))/2-(v[0].numpy().max(0)+v[0].numpy().min(0))/2
    J0=P.detach().clone();P.data[0,0]+=.1;v2,_=m(I,P,E);k=(v2-v)[0].mean(0)[0].item()/.1;P.data[:]=J0;print('root unit',k,'off',off);P.data[0,:3]=torch.tensor(off/k,dtype=torch.float32)
    arms=[idx[f'{s}_uparm_{a}'] for s in 'lr' for a in('ry','rz','twist')]
    run(60,.02,[root,arms],0,0,maxd=40,cosmin=0);run(120,.015,[root,body],0,0,maxd=25);run(200,.01,[root,body,scale],1,0,maxd=12);wl=6.;run(200,.006,[root,body,scale,finger],1,0,maxd=6);wreg=.01;wl=12.;run(200,.003,[root,body,scale,finger],1,1,maxd=3)
    v,s=m(I,P,E)
    if LM: q=(v[0][li]-lt).detach().numpy();print('landmark error cm',np.linalg.norm(q[:,:2],axis=1).mean().round(3))
    np.savez(sys.argv[2],I=I.detach().numpy(),P=P.detach().numpy(),E=E.detach().numpy(),v=v[0].detach().numpy(),s=s[0].detach().numpy())
