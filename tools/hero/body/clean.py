# clean.py snap.npz bake.npz out_prefix : takes the swimming cap, trunks and holes out of the photographed skin and makes the maps.
# out_c (colour), out_n (normal, OpenGL, tangent space), out_m (R open sky, G roughness, B thinness), and out.npz (masks for later steps)
import sys,numpy as np,cv2,time
from scipy.spatial import cKDTree
from fit import normals
T=time.time();s=np.load(sys.argv[1]);v=s['v'];b=np.load(sys.argv[2]);l=np.load('/home/user/src-body/mhr-a/assets/lod1.npz');F=l['faces'];t=l['texcoords'];tf=l['texcoord_faces'];rgb=b['rgb'].astype(np.float32)/255;tri=b['tri'];S=len(tri);B=b['b'].astype(np.float32);M=tri>=0
W=np.concatenate([1-B.sum(2,keepdims=True),B],2);W/=np.maximum(W.sum(2,keepdims=True),1e-6)
def per(A,f=F): o=np.zeros((S,S,A.shape[1]),np.float32);o[M]=np.einsum('ij,ijk->ik',W[M],A[f[tri[M]]]);return o
P=per(v);lin=rgb**2.2;blur=lambda a,k:cv2.GaussianBlur(a,(0,0),k)
def mblur(a,m,k): w=blur(m.astype(np.float32),k);return blur(a*m[...,None],k)/np.maximum(w,1e-4)[...,None]
# where the photograph is not skin
D=np.abs(b['dist'].astype(np.float32));lum=rgb.mean(2);R,G,Bl=[rgb[...,i] for i in range(3)];y=P[...,1];x=np.abs(P[...,0])
cap=(Bl>R*1.12)&(y>150)&M;cap|=(y>v[:,1].max()-7.5)&M
sat=(rgb.max(2)-rgb.min(2))/np.maximum(rgb.max(2),.02);trunk=(sat<.3)&(lum<.42)&(y>66)&(y<108)&(x<27)&M
HO=len(sys.argv)>5 and sys.argv[5]=='head' # only the head of this man is used: everything below the collar is dropped
if HO:
    r_=np.load('/home/user/src-body/mhr-a/assets/rig.npz');jq=[str(q) for q in r_['joint_names']];w_=np.zeros((len(v),1),np.float32);hd=[i for i,q in enumerate(jq) if q in('c_head','c_jaw','c_neck','c_neck_twist1_proc','c_neck_twist0_proc') or 'eye' in q or 'tongue' in q or 'teeth' in q];np.add.at(w_[:,0],np.arange(len(v)).repeat(l['skin_indices'].shape[1]),(np.isin(l['skin_indices'],hd)*l['skin_weights']).ravel());hw=per(w_)[...,0];cap=cap&False;trunk=M&((hw<.06)|((Bl>R*1.02)&(hw<.9)))
k=lambda n:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(n,n))
cap=cv2.morphologyEx(cap.astype(np.uint8),cv2.MORPH_CLOSE,k(61));cap=cap>0 if HO else cv2.dilate(cap,k(41))>0;trunk=cv2.morphologyEx(trunk.astype(np.uint8),cv2.MORPH_OPEN,k(9));trunk=cv2.morphologyEx(trunk,cv2.MORPH_CLOSE,k(81));trunk=cv2.dilate(trunk,k(35))>0
hole=cv2.dilate(((D>8)&M).astype(np.uint8),k(9))>0
# the scan's one broken hand is copied from the good one
base=l['base_shape'];mi=cKDTree(base).query(base*[-1,1,1])[1];key={tuple(sorted(f)):i for i,f in enumerate(F.tolist())};mt=np.full(len(F),-1);U2=np.zeros((len(F),3,2),np.float32)
for i,f in enumerate(F.tolist()):
    g=[int(mi[q]) for q in f];j=key.get(tuple(sorted(g)),-1);mt[i]=j
    if j>=0: h=F[j].tolist();U2[i]=[t[tf[j][h.index(q)]] for q in g]
print('mirrored triangles',(mt>=0).mean());mu=np.zeros((S,S,2),np.float32);mu[M]=np.einsum('ij,ijk->ik',W[M],U2[tri[M]]);has=M.copy();has[M]=mt[tri[M]]>=0
mx,my=(mu[...,0]*S-.5),((1-mu[...,1])*S-.5);rm=lambda a:cv2.remap(a.astype(np.float32),mx.astype(np.float32),my.astype(np.float32),cv2.INTER_LINEAR)
r=np.load('/home/user/src-body/mhr-a/assets/rig.npz');jn=[str(q) for q in r['joint_names']];w=np.zeros((len(v),127),np.float32);np.add.at(w,(np.arange(len(v))[:,None],l['skin_indices']),l['skin_weights'])
hv={q:w[:,[i for i,n in enumerate(jn) if n.startswith(q+'_') and any(z in n for z in('wrist','pinky','ring','middle','index','thumb'))]].sum(1,keepdims=True) for q in 'lr'};HD={q:per(hv[q])[...,0] for q in 'lr'};bad=sys.argv[4] # which hand is broken: l, r or n
ok=M&~hole&~cap&~trunk;good=rm(ok)>.99
hand=np.clip((HD.get(bad,HD['l']*0)-.35)/.3,0,1)*has*good;a=hand[...,None];lm=np.stack([rm(lin[...,i]) for i in range(3)],-1);NN=b['n'].astype(np.float32);lin=lin*(1-a)+lm*a
use=(hole&has&good&(hand<.5));lin[use]=lm[use];ok|=(hand>.5)|use;bn=hand>.5
# what is left: colour flows in from the edges, fine grain comes from the thigh
def flow(a,m): # push and pull through a pyramid
    ps=[(a*m[...,None],m.astype(np.float32))]
    while min(ps[-1][0].shape[:2])>4: q,wq=ps[-1];ps.append((cv2.resize(q,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA),cv2.resize(wq,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA)))
    c,wq=ps[-1];c=c/np.maximum(wq,1e-6)[...,None]
    for q,wq in ps[-2::-1]: u=cv2.resize(c,(q.shape[1],q.shape[0]),interpolation=cv2.INTER_CUBIC);e=np.clip(wq,0,1)[...,None];c=q+u*(1-e)
    return c
low=mblur(lin,ok,26);ratio=np.where(ok[...,None],lin/np.maximum(low,1e-3),1)
u=lambda q:int(q/1400*S);don=ratio[u(120):u(330),u(1080):u(1370)];don=np.concatenate([don,don[:,::-1]],1);don=np.concatenate([don,don[::-1]],0);hh,ww=don.shape[:2];yy,xx=np.mgrid[:S,:S];gr=don[yy%hh,xx%ww]
fill=np.clip(blur(flow(lin,cv2.erode(ok.astype(np.uint8),k(7))>0),9),0,1);need=blur((M&~ok).astype(np.float32),5);need=np.clip(need*2,0,1)[...,None];full=np.where(ok[...,None],lin,fill*gr);lin=lin*0+np.where(M[...,None],full*(1-need)+fill*gr*need,fill)
np.savez(sys.argv[3]+'.npz',head=hw.astype(np.float16) if HO else 0,cap=cap,trunk=trunk,ok=ok,hand=hand.astype(np.float16));print('colour',time.time()-T)
# ---- height of pores and creases, from the light and dark of the photograph; the big forms from the scan
g=lin.mean(2);h=np.zeros((S,S),np.float32)
for sg,amp in((1.2,.35),(3,.6),(8,.6)): lo=blur(g,sg);hi=blur(g,sg*2.6);h+=np.clip((lo-hi)/np.maximum(hi,.01),-.5,.4)*amp
h*=.010*(1-cap*.6) # cm, about a tenth of a millimetre
nn=normals(v,F);N=per(nn);N/=np.maximum(np.linalg.norm(N,axis=2,keepdims=True),1e-6)
p0,p1,p2=v[F[:,0]],v[F[:,1]],v[F[:,2]];q0,q1,q2=t[tf[:,0]],t[tf[:,1]],t[tf[:,2]];e1,e2=p1-p0,p2-p0;d1,d2=q1-q0,q2-q0;det=d1[:,0]*d2[:,1]-d2[:,0]*d1[:,1];det=np.where(np.abs(det)<1e-12,1e-12,det)[:,None];Tu=(e1*d2[:,1:]-e2*d1[:,1:])/det;Tv=(e2*d1[:,:1]-e1*d2[:,:1])/det
vt=np.zeros_like(v);vb=np.zeros_like(v);[(np.add.at(vt,F[:,i],Tu),np.add.at(vb,F[:,i],Tv)) for i in range(3)];cnt=np.maximum(np.bincount(F.ravel(),minlength=len(v)),1)[:,None];tu=per(vt/cnt);tv=per(vb/cnt);lu=np.maximum(np.linalg.norm(tu,axis=2),1);lv=np.maximum(np.linalg.norm(tv,axis=2),1)
sn=NN;valid=ok&~bn&(np.linalg.norm(sn,axis=2)>.5);sx=(sn*tu).sum(2)/lu;sy=(sn*tv).sum(2)/lv;sz=np.maximum((sn*N).sum(2),.3)
gx=np.where(valid,-sx/sz,0);gy=np.where(valid,-sy/sz,0)
mxg,myg=rm(gx),rm(gy);gx=np.where(bn,-mxg,gx);gy=np.where(bn,myg,gy);gx,gy=[np.clip(blur(q,1.5),-.8,.8) for q in(gx,gy)] # slopes of the scan against the game mesh
hx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=3)/8*S/lu;hy=-cv2.Sobel(h,cv2.CV_32F,0,1,ksize=3)/8*S/lv;n=np.stack([-(gx+hx),-(gy+hy),np.ones((S,S),np.float32)],-1);n/=np.linalg.norm(n,axis=2,keepdims=True);n[~M]=[0,0,1]
# ---- open sky, roughness, thinness
from embreex import rtcore_scene as rs
from embreex.mesh_construction import TriangleMesh
sc=rs.EmbreeScene();TriangleMesh(sc,v[F].astype(np.float32));rng=np.random.default_rng(1);A=np.zeros(len(v));th=np.zeros(len(v));K=128
for i in range(K):
    z=1-2*(i+.5)/K;a=i*2.399963;d=np.array([np.cos(a)*np.sqrt(1-z*z),z,np.sin(a)*np.sqrt(1-z*z)],np.float32);c=nn@d;o=(v+nn*.08).astype(np.float32);hit=sc.run(o,np.repeat(d[None],len(v),0),output=1);A+=np.where(c>0,c*np.where(hit['primID']<0,1,np.clip(hit['tfar']/30,0,1)**.7),0)
A/=K/4
q=sc.run((v-nn*.05).astype(np.float32),(-nn).astype(np.float32),output=1);th=np.where(q['primID']>=0,np.exp(-q['tfar']/1.2),0)
ao=np.clip(per(A[:,None])[...,0],0,1);thin=blur(per(th[:,None])[...,0],6);face=np.clip((y-155)/6,0,1);rough=.56-.10*face-np.clip(h/.01,-1,1)*.12;lip=np.clip((lin[...,0]/np.maximum(lin[...,1],.01)-2.6)*.8,0,1)*face
rough=np.clip(rough-lip*.08,.25,.85);cr=np.clip(1+np.minimum(h,0)/.004,.55,1);ao*=cr
save=lambda n,a,q:cv2.imwrite(f'{sys.argv[3]}_{n}.png',np.clip(a[...,::-1]*255+.5,0,255).astype(np.uint8))
save('c',np.clip(lin,0,1)**(1/2.2),92);save('n',n*.5+.5,90);save('m',np.stack([np.where(M,ao,1),np.where(M,rough,.5),thin],-1),85)
cv2.imwrite('/tmp/c/clean.png',np.hstack([cv2.resize(cv2.imread(f'{sys.argv[3]}_{k}.png'),(900,900),interpolation=cv2.INTER_AREA) for k in 'cnm']));print(time.time()-T)
