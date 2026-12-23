# body.py snap.npz name good_hand : the game body. Takes the man out of his scan pose, gives him Unreal bone names, eyes, lashes and expressions.
# writes assets/hero/body_<name>.bin.z (JSON head + arrays, deflated; read by src/hero_body.js) and $H/kit_<name>.npz for tools/hero/kit*.py (KIT_BODY)
import sys,json,zlib,struct,numpy as np,torch
sys.path.insert(0,'/home/user/src-body/MHR')
from pathlib import Path
from scipy.spatial import cKDTree
from scipy.optimize import least_squares
from mhr import MHR
from mhr.face_expression import FACE_EXPRESSION_NAMES as EN
from fit import normals
import marks,os;WK=os.environ.get('H','/home/user/hero') # where the fitted bodies for the kit go
A='/home/user/src-body/mhr-a/assets/';s=np.load(sys.argv[1]);name=sys.argv[2];good=sys.argv[3];l=np.load(A+'lod1.npz');r=np.load(A+'rig.npz');F=l['faces'];tf=l['texcoord_faces'];t=l['texcoords'];b=l['base_shape'];jn=[str(x) for x in r['joint_names']];pn=[str(x) for x in r['parameter_names']][:204];n=len(b);R=marks.rings(l)
m=MHR.from_files(folder=Path(A),device=torch.device('cpu'),lod=1);jp=r['joint_parents'];IB=None
def rest(s,good):
    P0=s['P'].copy()
    for i,p in enumerate(pn):
        if not(p.startswith('scale') or 'length_flexible' in p or 'width_flexible' in p): P0[0,i]=0
    for a,q in ((a,q) for a in pn for q in pn if a.startswith('scale_r_') and q==a.replace('_r_','_l_')): g=pn.index(a if good=='r' else q);P0[0,pn.index(a)]=P0[0,pn.index(q)]=P0[0,g]
    vm,s0=m(torch.tensor(s['I']),torch.tensor(P0),torch.tensor(s['E']));vm=vm[0].detach().numpy().astype(float);s0=s0[0].detach().numpy()
    def mat(q): # position, quaternion, scale -> 3x4
        x,y,z,w=(q[:,3:7]/np.linalg.norm(q[:,3:7],axis=1,keepdims=True)).T;M=np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],1).reshape(-1,3,3)*q[:,7,None,None];o=np.tile(np.eye(4),(len(q),1,1));o[:,:3,:3]=M;o[:,:3,3]=q[:,:3];return o
    IB=mat(r['inverse_bind_pose'].astype(float));W=np.zeros((n,127));np.add.at(W,(np.arange(n)[:,None],l['skin_indices']),l['skin_weights'])
    blend=lambda S:np.einsum('ij,jkl->ikl',W,mat(S.astype(float))@IB);v4=np.c_[s['v'],np.ones(n)];v=np.einsum('ikl,il->ik',blend(s0)@np.linalg.inv(blend(s['s'])),v4)[:,:3];J=s0[:,:3].astype(float)
    # the fingers: the little one, hidden behind the others in the scan, came out bent like an S and torn at its root, and no fist could close; the tips of the others were pointed and lumpy. They take the shape of the plain model; how far the skin lies from that model runs out evenly from the hand
    import scipy.sparse as sp;from scipy.sparse.linalg import spsolve
    e_=np.r_[F[:,:2],F[:,1:],F[:,[2,0]]];A_=sp.csr_matrix((np.ones(len(e_)*2),(np.r_[e_[:,0],e_[:,1]],np.r_[e_[:,1],e_[:,0]])),(n,n));A_.data[:]=1;L_=sp.diags(np.asarray(A_.sum(1)).ravel())-A_
    for q,g_,c_ in [(q,g_,c_) for q in 'lr' for g_,c_ in (('pinky',.12),('ring',.5),('middle',.5),('index',.5),('thumb',.6))]: z_=W[:,[i for i,x in enumerate(jn) if x.startswith(q+'_'+g_)]].sum(1)>c_;i_=np.where(z_)[0];o_=np.where(~z_)[0];d_=v-vm;print('finger',q,g_,len(i_),'was off by',np.linalg.norm(d_[i_],axis=1).max().round(2),'cm, hand',np.linalg.norm(d_[A_[i_].indices],axis=1).mean().round(2));d_[i_]=np.stack([spsolve(L_[i_][:,i_].tocsc(),-(L_[i_][:,o_]@d_[o_,k])) for k in range(3)],1);v[i_]=vm[i_]+d_[i_]
    0 and print('rest box',v.min(0).round(1),v.max(0).round(1))
    # the broken hand: a mirror of the good one, joined above the wrist
    mi=cKDTree(b).query(b*[-1,1,1])[1];bad='l' if good=='r' else 'r';ix=lambda k:jn.index(k);hw=W[:,[i for i,q in enumerate(jn) if q.startswith(bad+'_') and any(z in q for z in('wrist','pinky','ring','middle','index','thumb'))]].sum(1);a=np.clip((hw-.05)/.7,0,1)[:,None]
    mv=(v[mi]-J[ix(good+'_wrist')])*[-1,1,1]+J[ix(bad+'_wrist')];v=v*(1-a)+mv*a
    for i,q in enumerate(jn):
        if q.startswith(bad+'_') and any(z in q for z in('pinky','ring','middle','index','thumb')): J[i]=(J[ix(good+q[1:])]-J[ix(good+'_wrist')])*[-1,1,1]+J[ix(bad+'_wrist')]
    return v,J,W
v,J,W=rest(s,good);ix=lambda k:jn.index(k);D=json.loads(sys.argv[4]) if len(sys.argv)>4 else {}
if D.get('head'): # the head of another scan
    v2,J2,_=rest(np.load(D['head']),'r');hj=[i for i,q in enumerate(jn) if q in('c_head','c_jaw','l_eye','r_eye') or 'neck' in q or q.startswith('c_head') or 'eye' in q];hw_=W[:,hj].sum(1);nk=(hw_>.25)&(hw_<.7);k_=D.get('headScale',1);c1,c2=v[nk].mean(0),v2[nk].mean(0);v2=(v2-c2)*k_+c1;J2=(J2-c2)*k_+c1;hh_=W[:,[i for i in hj if 'neck' not in jn[i]]].sum(1);t_=np.clip((hh_-.02)/.5,0,1);t_=t_*t_*(3-2*t_);v=v*(1-t_)[:,None]+v2*t_[:,None]
    import scipy.sparse as sp # the join is ironed out
    e_=np.r_[F[:,:2],F[:,1:],F[:,[2,0]]];A_=sp.csr_matrix((np.ones(len(e_)*2),(np.r_[e_[:,0],e_[:,1]],np.r_[e_[:,1],e_[:,0]])),(n,n));A_.data[:]=1;dg=1/np.asarray(A_.sum(1)).ravel();z_=((t_>.0)&(t_<1)).astype(float)
    for _ in range(4): z_=np.maximum(z_,(A_@z_)*dg)
    for _ in range(30): v=v+.5*z_[:,None]*((A_@v)*dg[:,None]-v)
    for i in hj:
        if 'neck' not in jn[i]: J[i]=J2[i]
        else: J[i]=(J[i]+J2[i])/2
if D.get('slim'): # leaner or heavier: distance from the middle line of each part of the body
    ax={'c_spine0':('c_spine1','waist'),'c_spine1':('c_spine2','waist'),'c_spine2':('c_spine3','chest'),'c_spine3':('c_neck','chest'),'root':('c_spine0','hip')}
    for q in'lr': ax.update({q+'_upleg':(q+'_lowleg','thigh'),q+'_lowleg':(q+'_foot','calf'),q+'_uparm':(q+'_lowarm','arm'),q+'_lowarm':(q+'_wrist','fore')})
    dv_=np.zeros_like(v)
    for i,q in enumerate(jn):
        if not W[:,i].any(): continue
        k_=i
        while jn[k_] not in ax and k_>0: k_=int(jp[k_])
        if jn[k_] not in ax or any(z in q for z in('wrist','index','middle','ring','pinky','thumb','foot','ball','talocrural','subtalar','transversetarsal','head','jaw','eye','neck','clavicle')): continue
        e_,part=ax[jn[k_]];f_=D['slim'].get(part,1);p0=J[k_];d_=J[jn.index(e_)]-p0;L_=np.linalg.norm(d_);d_/=L_;r_=v-p0;r_=r_-(r_@d_)[:,None]*d_;dv_+=W[:,i,None]*r_*(f_-1)
    import scipy.sparse as sp
    e_=np.r_[F[:,:2],F[:,1:],F[:,[2,0]]];A_=sp.csr_matrix((np.ones(len(e_)*2),(np.r_[e_[:,0],e_[:,1]],np.r_[e_[:,1],e_[:,0]])),(n,n));A_.data[:]=1;dg=1/np.asarray(A_.sum(1)).ravel()
    for _ in range(12): dv_=.4*dv_+.6*(A_@dv_)*dg[:,None]
    v=v+dv_
if D.get('build'): # another build: {"k": how trained, "fat": how much lies over it, "tall": size, "wide": breadth of the shoulders in cm}
    import muscle;b_=D['build'];q_=['upperarm','lowerarm','hand','thigh','calf','foot'];src_=['uparm','lowarm','wrist','upleg','lowleg','foot'];nm_=[f'{a}_{e}' for a in q_ for e in 'lr']+['spine_03'];jj_=np.array([J[jn.index(f'{e}_{a}')] for a in src_ for e in 'lr']+[J[jn.index('c_spine2')]])
    if b_.get('wide'): # the shoulder joints move outwards and take arms and the sides of the chest with them
        for sg,q in((1,'l'),(-1,'r')):
            a_=np.clip(W[:,[i for i,x in enumerate(jn) if x.startswith(q+'_') and any(z in x for z in('uparm','lowarm','wrist','index','middle','ring','pinky','thumb'))]].sum(1)+.55*W[:,[i for i,x in enumerate(jn) if x.startswith(q+'_clavicle')]].sum(1)+.35*W[:,[jn.index('c_spine3')]].sum(1)*np.clip(v[:,0]*sg/12,0,1),0,1);import scipy.sparse as sp
            v[:,0]+=sg*a_*b_['wide']
            for i,x in enumerate(jn):
                if x.startswith(q+'_') and any(z in x for z in('uparm','lowarm','wrist','index','middle','ring','pinky','thumb')): J[i,0]+=sg*b_['wide']
        jj_=np.array([J[jn.index(f'{e}_{a}')] for a in src_ for e in 'lr']+[J[jn.index('c_spine2')]])
    if b_.get('fat',0)<0: # the flanks of the scanned man are pressed into rolls by his waistband: ironed out for the leaner builds
        import scipy.sparse as sp;e_=np.r_[F[:,:2],F[:,1:],F[:,[2,0]]];A_=sp.csr_matrix((np.ones(len(e_)*2),(np.r_[e_[:,0],e_[:,1]],np.r_[e_[:,1],e_[:,0]])),(n,n));A_.data[:]=1;dg=1/np.asarray(A_.sum(1)).ravel();h0=J[jn.index('l_upleg')][1];y_=(v[:,1]-h0)/(J[jn.index('l_uparm')][1]-h0);tr_=1-W[:,[i for i,x in enumerate(jn) if any(z in x for z in('uparm','lowarm','wrist','index','middle','ring','pinky','thumb'))]].sum(1);z_=np.clip((y_-.06)/.10,0,1)*np.clip((.50-y_)/.14,0,1)*np.clip((np.abs(v[:,0])-5)/6,0,1)*np.clip(tr_,0,1)
        for _ in range(int(30*min(1,.3-b_["fat"]))): v=v+.6*z_[:,None]*((A_@v)*dg[:,None]-v)
    M_=muscle.broad(muscle.Man(v,F,jj_,nm_),b_.get('k',1),b_.get('fat',0));N_=normals(v,F);N_/=np.linalg.norm(N_,axis=1,keepdims=True);hd_=W[:,[i for i,x in enumerate(jn) if any(z in x for z in('head','jaw','eye','tongue','teeth'))]].sum(1);v=v+N_*(M_(v,N_)*(1-hd_))[:,None]
    if b_.get('tall'): v=v*b_['tall'];J=J*b_['tall']
# ears: the scan is torn at the lobes. How far the skin lies from the plain model is evened out there, so the ear keeps the shape of the model
import scipy.sparse as sp
e_=np.r_[F[:,:2],F[:,1:],F[:,[2,0]]];A_=sp.csr_matrix((np.ones(len(e_)*2),(np.r_[e_[:,0],e_[:,1]],np.r_[e_[:,1],e_[:,0]])),(n,n));A_.data[:]=1;dg=1/np.asarray(A_.sum(1)).ravel();hd_=W[:,jn.index('c_head')]>.5
for sg in(1,-1):
    c_=b[hd_&(b[:,0]*sg>.96*(b[hd_,0]*sg).max())].mean(0);z_=np.clip(1-(np.linalg.norm((b-c_)*[.8,1,1],axis=1)-3.2)/2.2,0,1)*hd_;z_=z_*z_*(3-2*z_);d_=v-b
    for _ in range(60): d_=d_+.6*z_[:,None]*((A_@d_)*dg[:,None]-d_)
    print('ear',sg,c_.round(1),int((z_>.5).sum()),'moved',np.linalg.norm(b+d_-v,axis=1).max().round(2),'cm');v=b+d_
# soles flat on the ground, middle of the hips over the origin
off=np.array([-J[ix('root')][0],-np.percentile(v[:,1],.05),-J[ix('root')][2]]);v+=off;J+=off
# ---- bones
B=[('root',None,'body_world'),('pelvis','root','root')];U=lambda *k:B.append(k);U('spine_01','pelvis','c_spine0');U('spine_02','spine_01','c_spine1');U('spine_03','spine_02','c_spine2');U('spine_04','spine_03','c_spine3');U('neck_01','spine_04','c_neck');U('neck_02','neck_01','c_neck_twist1_proc');U('head','neck_02','c_head');U('jaw','head','c_jaw');U('eye_l','head','l_eye');U('eye_r','head','r_eye')
for q in'lr':
    U(f'clavicle_{q}','spine_04',q+'_clavicle');U(f'upperarm_{q}',f'clavicle_{q}',q+'_uparm');U(f'lowerarm_{q}',f'upperarm_{q}',q+'_lowarm');U(f'hand_{q}',f'lowerarm_{q}',q+'_wrist')
    for f in('thumb','index','middle','ring','pinky'):
        for k in(1,2,3): U(f'{f}_0{k}_{q}',f'{f}_0{k-1}_{q}' if k>1 else f'hand_{q}',f'{q}_{f}{k}')
    U(f'thigh_{q}','pelvis',q+'_upleg');U(f'calf_{q}',f'thigh_{q}',q+'_lowleg');U(f'foot_{q}',f'calf_{q}',q+'_foot');U(f'ball_{q}',f'foot_{q}',q+'_ball')
    for a_,p_,o,ks in(('upperarm','uparm','upperarm',range(5)),('lowerarm','lowarm','lowerarm',range(1,5)),('thigh','upleg','thigh',range(5)),('calf','lowleg','calf',range(1,5))):
        for k in ks: U(f'{a_}_twist_{k}_{q}',f'{o}_{q}',f'{q}_{p_}_twist{k}_proc')
names=[x[0] for x in B];src={x[2]:i for i,x in enumerate(B)};par=[names.index(x[1]) if x[1] else -1 for x in B];jp=r['joint_parents'];to=[]
for i in range(127):
    k=i
    while jn[k] not in src: k=int(jp[k])
    to.append(src[jn[k]])
w=np.zeros((n,len(B)));[np.add.at(w.T,to[i],W[:,i]) for i in range(127)];BJ=np.array([J[jn.index(x[2])] for x in B]);BJ[0]=0
o=np.argsort(-w,1)[:,:4];ww=np.take_along_axis(w,o,1);print('weight lost by four bones',(1-ww.sum(1)).max().round(3));ww/=ww.sum(1,keepdims=True)
# ---- another man: his own face and build, so that nobody in the game is the man who was scanned
if 'seed' in D:
    rng=np.random.default_rng(D.get('seed',1));hw=np.clip(w[:,names.index('head')]+w[:,names.index('jaw')]+w[:,names.index('eye_l')]+w[:,names.index('eye_r')],0,1);SV=l['shape_vectors'].astype(float);dI=np.zeros(45);dI[20:40]=rng.normal(0,D.get('face',.8),20)
    for k_,x in D.get('id',{}).items(): dI[int(k_)]+=x
    dv=np.tensordot(dI[:45],SV[:45],1);dh=dv.copy();c_=hw>.99;dh-=dh[c_].mean(0);sm=hw*hw*(3-2*hw);v=v+dh*sm[:,None]
    for q in'lr': BJ[names.index('eye_'+q)]+=dh[(R[q][1]==3)&(b[:,2]>11)].mean(0)
# ---- eyes: a ball that touches both lids
eye={}
for q,ring in(('l','l'),('r','r')):
    d=R[ring][1];rim=v[(d==3)&(b[:,2]>11)];c0=BJ[names.index('eye_'+q)];f=least_squares(lambda c:np.r_[np.linalg.norm(rim-c,axis=1)-1.24,(c[:1]-rim[:,0].mean())*2,.4*(c[1:2]-rim[:,1].mean())],c0);eye[q]=f.x;print('eye',q,c0.round(2),f.x.round(2),'gap',np.abs(np.linalg.norm(rim-f.x,axis=1)-1.24).mean().round(3));BJ[names.index('eye_'+q)]=f.x
    d3=np.linalg.norm(v-f.x,axis=1);push=(d<4)&(d3<1.235)&(d3>.2);v[push]=f.x+(v[push]-f.x)*(1.235/d3[push])[:,None]
# ---- expressions
sv=l['shape_vectors'][45:].astype(float);ex=lambda **k:sum(sum(sv[list(EN).index(x)] for x in EN if x==q or x.startswith(q+'_'))*z for q,z in k.items());up=lambda q:np.where((R[q][1]==3)&(b[:,1]>b[R[q][1]==0,1].mean()+.1)&(b[:,2]>11.9))[0];lo=lambda q:np.where((R[q][1]==2)&(b[:,1]<b[R[q][1]==0,1].mean()))[0]
bl=ex(eyesClosed=1.);gap=lambda k:np.mean([(v+bl*k)[up(q),1].mean()-(v+bl*k)[lo(q),1].mean() for q in'lr']);k=np.linspace(0,3,61);g=np.array([gap(x) for x in k]);kb=k[np.abs(g-.02).argmin()];print('blink',kb,'gap open',g[0].round(2),'closed',g.min().round(2))
bl=bl*kb
for q in'lr': # closed lids slide over the ball, not through it
    d=v+bl-eye[q];e=np.linalg.norm(d,axis=1);h=(e<1.27)&(R[q][1]<9)&(np.linalg.norm(bl,axis=1)>.02);bl[h]+=d[h]*(1.27/e[h]-1)[:,None]
MO=dict(blink=bl,brow=ex(browLowerer=.9),up=ex(innerBrowRaiser=.7,outerBrowRaiser=.6),squint=ex(cheekRaiser=.7,lidTightener=.6),snarl=ex(upperLipRaiser=.7,noseWrinkler=.7,nasolabialFurrow=.6),grit=ex(lipStretcher=.7,lipPressor=.6,lipCornerDepressor=.4),shout=ex(jawDrop=.8,lowerLipDepressor=.4,upperLipRaiser=.3),smile=ex(lipCornerPuller=.6,cheekRaiser=.3))
# ---- the skin: points split at the seams of the layout; the shut mouth and eyes of the rig cut open
cut=np.concatenate([R[q][0] for q in'rlm']);keep=np.ones(len(F),bool);keep[cut]=False;key=F.astype(np.int64)*100000+tf;uq,inv=np.unique(key[keep].ravel(),return_inverse=True);vi=(uq//100000).astype(int);ti=(uq%100000).astype(int);f=inv.reshape(-1,3);N=normals(v,F[keep]);N/=np.linalg.norm(N,axis=1,keepdims=True)
out=dict(pos=v[vi]/100,nor=N[vi],uv=np.c_[t[ti,0],1-t[ti,1]],bone=o[vi],share=ww[vi],index=f)
# rounder outline of skull, ears, neck and shoulders: each long edge there is cut once, on the curve of the surface
par2=lambda A_,e,w_=.5:(A_[e[:,0]]+A_[e[:,1]])/2
scalp=(w[:,names.index('head')]>.5)&(np.minimum(np.minimum(R['l'][1],R['r'][1]),R['m'][1])>8);near=scalp[vi]|((w[:,[names.index(q) for q in names if 'neck' in q or 'clavicle' in q or 'twist_0' in q or 'twist_1' in q]].sum(1)>.4)[vi])
ln=lambda a_,b_:np.linalg.norm(v[vi[a_]]-v[vi[b_]],axis=1);ed=np.sort(np.r_[f[:,:2],f[:,1:],f[:,[2,0]]],1);ue=np.unique(ed,axis=0);ue=ue[near[ue].all(1)&(ln(ue[:,0],ue[:,1])>.75)]
P_,N_=v[vi],out['nor'];pa,pb=P_[ue[:,0]],P_[ue[:,1]];na,nb=N_[ue[:,0]],N_[ue[:,1]];mid=(pa+pb)/2;pr=lambda p,n_:mid-((mid-p)*n_).sum(1)[:,None]*n_;mid=mid*.25+.375*(pr(pa,na)+pr(pb,nb));nm=na+nb;nm/=np.linalg.norm(nm,axis=1,keepdims=True)
n1=len(vi);emap={(int(a_),int(b_)):n1+i for i,(a_,b_) in enumerate(ue)};ge=lambda a_,b_:emap.get((min(a_,b_),max(a_,b_)),-1);nf=[]
for a_,b_,c_ in f.tolist():
    x_,y_,z_=ge(a_,b_),ge(b_,c_),ge(c_,a_);k_=(x_>=0)+(y_>=0)+(z_>=0)
    if k_==0: nf.append((a_,b_,c_));continue
    if k_==3: nf+=[(a_,x_,z_),(x_,b_,y_),(z_,y_,c_),(x_,y_,z_)];continue
    while not(x_>=0 and (k_==1 or y_>=0)): a_,b_,c_,x_,y_,z_=b_,c_,a_,y_,z_,x_
    nf+=[(a_,x_,c_),(x_,b_,c_)] if k_==1 else [(x_,b_,y_),(a_,x_,y_),(a_,y_,c_)]
f=np.array(nf);dn=np.zeros((n1+len(ue),len(B)));dn[:n1]=w[vi];dn[n1:]=par2(w[vi],ue);o4=np.argsort(-dn,1)[:,:4];s4=np.take_along_axis(dn,o4,1);s4/=s4.sum(1,keepdims=True)
out=dict(pos=np.r_[P_,mid]/100,nor=np.r_[N_,nm],uv=np.r_[out['uv'],par2(out['uv'],ue)],bone=o4,share=s4,index=f);MV=lambda d:np.r_[d[vi],par2(d[vi],ue)]
# dark inside of the mouth
ring=np.unique(F[R['m'][0]]);mp=v[ring];mc=mp.mean(0);extra=[]
def add(P,Nn,uv,bones,shares,T): extra.append((P,Nn,uv,bones,shares,T))
# ---- under the cloth the skin draws back a little, so that it never shows through. The armour is fitted to the full body.
if D.get('under'):
    st=lambda a_,b_,x_:(lambda q_:q_*q_*(3-2*q_))(np.clip((x_-a_)/(b_-a_),0,1));pw=np.r_[w[vi],par2(w[vi],ue)];sel=lambda *k_:pw[:,[i for i,q in enumerate(names) if any(q.startswith(z) for z in k_)]].sum(1);pp=out['pos']*100;yw=BJ[names.index('spine_01')][1]+1.2;arm=sel('lowerarm','hand','thumb','index','middle','ring','pinky')
    if D['under']=='loincloth': up_=pp[:,1]-yw;f_=(1.7*st(yw-22,yw-13,pp[:,1])*st(6.4,3.8,up_)-D['build'].get('roll',.8)*np.where(up_<7.4,st(4.6,7.4,up_),np.exp(-((up_-7.4)/3.2)**2)))*np.clip(1-sel('upperarm','clavicle')-arm,0,1) # the belt is drawn tight: flesh gives way below it and swells over its upper edge (roll, cm)
    else: op_=D.get('open',[15.5,20]);kn_=BJ[names.index('calf_l')][1];f_=2.0*st(kn_+6,kn_+16,pp[:,1])*(1-arm)*(1-.6*sel('upperarm'))*st(op_[0]+.5,op_[1]+1,np.hypot(pp[:,0],(pp[:,2]-BJ[names.index('neck_01')][2])*1.1)+np.maximum(0,BJ[names.index('neck_01')][1]-7-pp[:,1])*1.5)*(1-sel('head','neck','jaw'))
    if D['under']=='tunic': f_=f_*(1+1.4*sel('thigh')*st(kn_+8,kn_+22,pp[:,1]))
    if D['under']=='tunic': # the shoulder too, where the cloth lies close when an arm goes up
        for q_ in 'lr': f_=f_+(1-arm)*(1-sel('head','neck','jaw'))*2.1*st(19,10,np.linalg.norm(pp-BJ[names.index('upperarm_'+q_)]-np.array([0,-2,-2.]),axis=1))*st(op_[0],op_[1],abs(pp[:,0])) # open: half the breadth of the opening, cm; not in the opening of the neck: drawn in there, the shoulder fell off like a step beside the neck
    out['pos']=out['pos']-out['nor']*np.clip(f_,-2,4)[:,None]/100
# ---- the measures of real men, laid over everything at the end: legs, trunk, neck and head each get their own length, then the whole man his height. {"tall": cm, "heads": heights of the head in the man, "thigh", "shin", "trunk", "neck": times as long, the neck times as thick}
WARP=lambda p,w_,lin=False:p
eyeScale=1.
if D.get('prop'):
    pr_=D['prop'];hb_=np.where((w[:,names.index('head')]+w[:,names.index('jaw')]>.99)&(abs(b[:,0])<.6)&(b[:,2]>9))[0];chin=hb_[np.argmin(b[hb_,1]+abs(b[hb_,2]-11.3)*.6)];top_=np.argmax(np.where(w[:,names.index('head')]>.9,v[:,1],-99))
    def maps(hs,u):
        S=np.tile(np.eye(3),(len(B),1,1));nj=np.zeros((len(B),3));along=lambda a_,b_,k_:(lambda d_:np.eye(3)+(k_-1)*np.outer(d_,d_))((lambda e_:e_/np.linalg.norm(e_))(BJ[names.index(b_)]-BJ[names.index(a_)]))
        for i,q in enumerate(names):
            if q=='pelvis' or q.startswith('spine'): S[i]=np.diag([1,pr_.get('trunk',1),1])
            elif q.startswith('neck'): S[i]=np.diag([pr_.get('neck',1),pr_.get('trunk',1),pr_.get('neck',1)])
            elif q in('head','jaw','eye_l','eye_r'): S[i]=np.eye(3)*hs
            elif q.startswith('thigh'): S[i]=along('thigh'+q[-2:],'calf'+q[-2:],pr_.get('thigh',1))
            elif q.startswith('calf'): S[i]=along('calf'+q[-2:],'foot'+q[-2:],pr_.get('shin',1))
            nj[i]=BJ[i] if par[i]<0 else nj[par[i]]+S[par[i]]@(BJ[i]-BJ[par[i]])
        return S*u,nj*u
    def lay(p,w_,S,nj): return np.einsum('ij,ijk->ik',w_,nj[None]+np.einsum('jkl,ijl->ijk',S,p[:,None]-BJ[None]))
    hs=u_=1.
    for _ in range(12):
        S_,nj_=maps(hs,u_);q_=lay(v,w,S_,nj_);H_=q_[top_,1]-np.percentile(q_[:,1],.05);h_=q_[top_,1]-q_[chin,1];hs*=(H_/pr_['heads'])/h_;u_*=pr_['tall']/H_
    S_,nj_=maps(hs,u_);q_=lay(v,w,S_,nj_);off_=np.array([0,-np.percentile(q_[:,1],.05),0]);nj_=nj_+off_;nj_[0]=0;eyeScale=hs*u_
    WARP=lambda p,w_,lin=False:np.concatenate([np.einsum('ij,jkl,il->ik',a_,S_,b_) if lin else lay(b_,a_,S_,nj_) for a_,b_ in zip(np.array_split(w_,8),np.array_split(p,8))])
    print('head times',round(hs*u_,3),'all times',round(u_,3))
# ---- eyeball: z forward, a cornea in front; uv = angle from the front and angle round it
rg,sg=18,28;th=np.r_[np.linspace(0,.62,10),np.linspace(.72,2.2,rg-10)];ph=np.linspace(0,2*np.pi,sg+1);TH,PH=np.meshgrid(th,ph,indexing='ij');rad=1.2+.045*np.clip(np.cos(np.clip(TH/.56,0,1)*np.pi/2),0,1)**.8
E0=np.stack([np.sin(TH)*np.cos(PH),np.sin(TH)*np.sin(PH),np.cos(TH)],-1)*rad[...,None];q=np.arange(TH.size).reshape(TH.shape);T=np.concatenate([np.stack([q[:-1,:-1],q[1:,:-1],q[1:,1:]],-1).reshape(-1,3),np.stack([q[:-1,:-1],q[1:,1:],q[:-1,1:]],-1).reshape(-1,3)])
eb=dict(pos=(E0.reshape(-1,3)/100),uv=np.stack([TH.ravel()/np.pi,PH.ravel()/(2*np.pi)],1),index=T)
# ---- lashes: single thin hairs from the edge of each lid
LP,LI,LB,LS,LM=[],[],[],[],[];rng=np.random.default_rng(3)
for q in'lr':
    for vs,cnt,ln,sy in((up(q),90,.75,1),(lo(q),50,.42,-1)):
        vs=vs[np.argsort(v[vs,0])];x=np.linspace(.04,.96,cnt)*(len(vs)-1);i0=x.astype(int);fr=(x-i0)[:,None];p=v[vs[i0]]*(1-fr)+v[vs[np.minimum(i0+1,len(vs)-1)]]*fr;bd=MO['blink'][vs[i0]]
        for h in range(cnt):
            side=(x[h]/(len(vs)-1)-.5)*2;d=np.array([side*.55+rng.normal(0,.09),sy*.18,1.]);d/=np.linalg.norm(d);L_=ln*(.75+.35*rng.random())*(1-.25*abs(side));base=len(LP);wd=.009
            for k_,u in enumerate((0,.35,.7,1)): c=p[h]+d*L_*u*(1-.15*u)+np.array([0,sy*(.42*u*u)*L_,0]);ww_=wd*(1-u*.85);LP+= [c-[ww_,0,0],c+[ww_,0,0]];LM+=[bd[h]]*2
            for k_ in range(3): z=base+k_*2;LI+=[[z,z+1,z+3],[z,z+3,z+2]]
la=dict(pos=np.array(LP)/100,blink=np.array(LM)/100,index=np.array(LI));print('skin points',len(vi),'triangles',len(f),'lashes',len(LI))
mr=ring[np.argsort(np.arctan2(mp[:,1]-mc[1],mp[:,0]-mc[0]))];mb=dict(pos=np.concatenate([v[mr],v[mr]*[.8,1,1]+[mc[0]*.2,0,-1.6],[mc+[0,0,-3.2]]])/100);z=len(mr);nx=lambda i:(i+1)%z;mb['index']=np.array([x for i in range(z) for x in([i,nx(i),z+nx(i)],[i,z+nx(i),z+i],[z+i,z+nx(i),2*z])]);mb['like']=np.r_[mr,mr,mr[:1]]
# ---- write
if D.get('prop'): # points, joints, lids, lashes and expressions all go through the same measures
    wf=np.r_[w[vi],par2(w[vi],ue)];HD=np.eye(len(B))[names.index('head')];hw2=lambda k_:np.tile(HD,(k_,1));out['pos']=WARP(out['pos']*100,wf)/100
    for k_ in MO: MO[k_]=WARP(MO[k_],w,True)
    la['pos']=WARP(la['pos']*100,hw2(len(la['pos'])))/100;la['blink']=la['blink']*eyeScale;mb['pos']=np.r_[WARP(mb['pos'][:-1]*100,np.r_[w[mr],w[mr]]),WARP(mb['pos'][-1:]*100,hw2(1))]/100
    for q in 'lr': eye[q]=WARP(eye[q][None],hw2(1))[0]
    out['nor']=normals(out['pos'],f);k_=np.unique(np.round(out['pos']*2e6).astype(np.int64),axis=0,return_inverse=True)[1].ravel();n_=np.zeros((k_.max()+1,3));np.add.at(n_,k_,out['nor']);out['nor']=n_[k_];out['nor']/=np.maximum(np.linalg.norm(out['nor'],axis=1,keepdims=True),1e-9)
    v=WARP(v,w);BJ=nj_
H=dict(name=name,eyeScale=round(float(eyeScale),4),bones=names,parent=par,joint=(BJ/100).round(5).tolist(),morphs=[],arrays={},eye={q:(eye[q]/100).round(5).tolist() for q in'lr'});blob=bytearray()
def arr(nm,a,ty,delta=False):
    a=np.ascontiguousarray(a.astype(ty));c=a.shape[1] if a.ndim>1 else 1;q=a.reshape(-1,c).T
    if delta: q=np.diff(q.astype(np.int64),axis=1,prepend=0).astype(ty)
    while len(blob)%4: blob.append(0)
    H['arrays'][nm]=dict(at=len(blob),n=len(a),c=c,t=np.dtype(ty).name,d=int(delta));blob.extend(q.tobytes())
Q=2.2;H['scale']=Q;i16=lambda x,k:np.round(np.clip(x/k,-1,1)*32767)
arr('pos',i16(out['pos'],Q),'i2',True);arr('nor',np.round(out['nor']*127),'i1',True);arr('uv',np.round(out['uv']*65535),'u2',True);arr('bone',out['bone'],'u1',True);sh=np.round(out['share']*255).astype(int);sh[:,0]+=255-sh.sum(1);arr('share',sh,'u1',True);arr('index',out['index'],'u2',True)
MK=.04;H['morphScale']=MK
for k_,d in MO.items():
    d=MV(d)/100;i=np.where(np.linalg.norm(d,axis=1)>2e-5)[0];H['morphs'].append(k_);arr('mi_'+k_,i,'u2',True);arr('md_'+k_,i16(d[i],MK),'i2',True);print(k_,len(i),(np.linalg.norm(d,axis=1).max()*100).round(2),'cm')
arr('eye_pos',i16(eb['pos'],.02),'i2');arr('eye_uv',np.round(eb['uv']*65535),'u2');arr('eye_index',eb['index'],'u2');arr('lash_pos',i16(la['pos'],Q),'i2',True);arr('lash_blink',i16(la['blink'],MK),'i2');arr('lash_index',la['index'],'u2',True)
first={int(q):i for i,q in reversed(list(enumerate(vi)))};arr('mouth_pos',i16(mb['pos'],Q),'i2');arr('mouth_like',np.array([first[int(q)] for q in mb['like']]),'u2');arr('mouth_index',mb['index'],'u2')
h=json.dumps(H,separators=(',',':')).encode();h+=b' '*(-(len(h)+4)%4);p=f'../../../assets/hero/body_{name}.bin.z';open(p,'wb').write(zlib.compress(struct.pack('<I',len(h))+h+bytes(blob),9));import os;print(p,os.path.getsize(p))
tail=np.array([BJ[[i for i,q in enumerate(par) if q==k and 'twist' not in names[i]][0]] if any(q==k and 'twist' not in names[i] for i,q in enumerate(par)) else BJ[k]+(BJ[k]-BJ[par[k]] if par[k]>=0 else 0) for k in range(len(B))])
# for the armour: twist joints count as the bone they belong to
kn=[i for i,q in enumerate(names) if 'twist' not in q];kw=np.zeros((n,len(kn)))
for i in range(len(names)): kw[:,kn.index(i if i in kn else par[i])]+=w[:,i]
np.savez(f'{WK}/kit_{name}.npz',v=v/100,f=F,J=BJ[kn]/100,T=tail[kn]/100,W=kw,names=np.array([names[i] for i in kn]),parent=np.array([kn.index(par[i]) if par[i]>=0 else -1 for i in kn]),names2=np.array(names),J2=BJ/100,parent2=np.array(par),W2=w)
np.savez(f'{WK}/rest_{name}.npz',v=v,w=w,J=BJ,names=np.array(names))
