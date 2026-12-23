# Poses the CC0 MakeHuman base mesh. Metres, y up, front +z, the figure's left is +x.
import json,numpy as np
import os;DL=os.environ.get('STATUES_DL','/tmp/statues/dl');MH=DL+'/mh/makehuman/data/';TG=DL+'/tg/'
def load():
    v=[];f=[];g=None;keep=[]
    for l in open(MH+'3dobjs/base.obj'):
        if l.startswith('v '): v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('g '): g=l.split()[1]
        elif l.startswith('f '): f.append([int(x.split('/')[0])-1 for x in l.split()[1:]]);keep.append(g)
    return np.array(v),f,keep
V0,F0,G0=load()
S=json.load(open(MH+'rigs/default.mhskel'));W=json.load(open(MH+'rigs/default_weights.mhw'))['weights']
def target(v,n,k=1.0):
    for l in open(f'{TG}{n}.target'):
        if l[0]=='#' or not l.strip(): continue
        i,x,y,z=l.split();v[int(i)]+=k*np.array([float(x),float(y),float(z)])
def rot(axis,deg):
    a=np.asarray(axis,float);a/=np.linalg.norm(a);t=np.radians(deg);K=np.array([[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]]);return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
def mini(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);c=np.cross(a,b);s=np.linalg.norm(c);
    if s<1e-8: return np.eye(3)
    return rot(c,np.degrees(np.arctan2(s,a@b)))
def body(targets,pose,height=2.3):
    """pose: bone -> dict(aim=dir, twist=deg, turn=[(axis,deg),...]) all in world axes"""
    v=V0.copy()
    for n,k in targets: target(v,n,k)
    J={k:v[i].mean(0) for k,i in S['joints'].items()};B=S['bones'];R={};H={}
    order=[];seen=set()
    def add(b):
        if b in seen: return
        p=B[b]['parent']
        if p: add(p)
        seen.add(b);order.append(b)
    for b in B: add(b)
    for b in order:
        fing=b.startswith('finger')
        q=B[b];h=J[q['head']];t=J[q['tail']];p=q['parent'];Rp=R[p] if p else np.eye(3)
        H[b]=(H[p]+Rp@(h-J[B[p]['head']])) if p else h.copy();r=Rp;o=pose.get(b)
        if o:
            for ax,d in o.get('turn',[]): r=rot(ax,d)@r
            if 'aim' in o: a=np.array(o['aim'],float);r=mini(r@(t-h),a)@r
            if 'twist' in o: r=rot(r@(t-h),o['twist'])@r
        if fing and pose.get('_curl'+b[-1]):
            sd=b[-1];k=R['wrist.'+sd]@(J['finger5-1.%s____head'%sd]-J['finger2-1.%s____head'%sd]);c=pose['_curl'+sd];d=r@(t-h)
            if b[6]=='1': c=c*.45;k=k+.6*(R['wrist.'+sd]@(J['finger3-1.%s____head'%sd]-J['wrist.%s____head'%sd]))*(1 if sd=='L' else -1)*0
            r=rot(k,c*(1 if sd=='L' else -1)*(-1))@r
        R[b]=r
    out=np.zeros_like(v);sw=np.zeros(len(v))
    for b,l in W.items():
        i=np.array([x[0] for x in l]);w=np.array([x[1] for x in l]);out[i]+=w[:,None]*((v[i]-J[B[b]['head']])@R[b].T+H[b]);sw[i]+=w
    m=sw>1e-6;out[m]/=sw[m][:,None];out[~m]=v[~m]
    use=[k for k,g in enumerate(G0) if g=='body'];bv=np.unique([i for k in use for i in F0[k]]);lo=out[bv,1].min();hi=out[bv,1].max()
    neutral=v[bv,1].max()-v[bv,1].min();s=height/neutral
    f=lambda p:(p-np.array([0,lo,0]))*s
    joints={b:f(H[b]) for b in B};tails={b:f(H[b]+R[b]@(J[B[b]['tail']]-J[B[b]['head']])) for b in B}
    return f(out),{g:[F0[k] for k,h in enumerate(G0) if h==g] for g in ('body','helper-l-eye','helper-r-eye')},joints,tails,R
MALE=[('caucasian-male-young',1),('universal-male-young-averagemuscle-averageweight',1),('universal-male-young-maxmuscle-averageweight',.75),('male-young-maxmuscle-averageweight-idealproportions',.8)]
FEMALE=[('caucasian-female-young',1),('universal-female-young-averagemuscle-averageweight',1),('universal-female-young-averagemuscle-maxweight',.18),('female-young-averagemuscle-averageweight-idealproportions',.4)]
def contra(side=1,k=1.0,free=1.0):
    """Weight on the leg of `side` (+1 the figure's left), the other knee bent."""
    s=side;p={'root':dict(turn=[((0,0,1),5*s*k)])}
    for b,d in (('spine05',-2),('spine04',-2.5),('spine03',-2.5),('spine02',-2),('spine01',-1.5)): p[b]=dict(turn=[((0,0,1),d*s*k),((0,1,0),-1.2*s*k)])
    p['neck01']=dict(turn=[((0,0,1),2.5*s*k)]);p['neck03']=dict(turn=[((0,1,0),9*s*k)]);p['head']=dict(turn=[((0,1,0),9*s*k),((1,0,0),3)])
    w,q=('L','R') if s>0 else ('R','L')
    for b in ('upperleg01','upperleg02'): p[f'{b}.{w}']=dict(aim=(-.045*s,-1,.03));p[f'{b}.{q}']=dict(aim=(-.13*s*free,-1,.27*free))
    for b in ('lowerleg01','lowerleg02'): p[f'{b}.{w}']=dict(aim=(-.03*s,-1,-.03));p[f'{b}.{q}']=dict(aim=(-.09*s*free,-1,-.42*free))
    p[f'foot.{w}']=dict(aim=(.22*s,-.45,1));p[f'foot.{q}']=dict(aim=(-.5*s,-.75,1));return p
def arm(p,side,upper,fore,hand=None,curl=25,twist=0,htwist=0,sh=None):
    for b in ('upperarm01','upperarm02'): p[f'{b}.{side}']=dict(aim=upper)
    for b in ('lowerarm01','lowerarm02'): p[f'{b}.{side}']=dict(aim=fore,twist=twist/2)
    p[f'wrist.{side}']=dict(aim=hand or fore,twist=htwist);p['_curl'+side]=curl
    return p
