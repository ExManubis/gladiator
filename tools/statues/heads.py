from dress import *;from bust import gltf;import fast
from scipy.spatial import cKDTree
def umeyama(a,b):
    ma,mb=a.mean(0),b.mean(0);A=a-ma;B=b-mb;U,S,Vt=np.linalg.svd(B.T@A/len(a));D=np.diag([1,1,np.sign(np.linalg.det(U)*np.linalg.det(Vt))]);R=U@D@Vt;s=np.trace(np.diag(S)@D)/(A**2).sum()*len(a);return s,R,mb-s*R@ma
def loc(fig,p,inv=False): R=fig.R['head'];o=fig.J['head'];return p@R.T+o if inv else (p-o)@R    # head frame: x to its left, y up, z to the front
def front(v,x,y,r=.006):
    m=(abs(v[:,0]-x)<r)&(abs(v[:,1]-y)<r);
    return np.array([x,y,v[m,2].max()]) if m.any() else front(v,x,y,r*1.5)
def mh(fig):
    k=(fig.wH>.3);h=loc(fig,fig.bv[k]);eye=[]
    for g in('helper-l-eye','helper-r-eye'): e=loc(fig,sub(fig.v,fig.f[g])[0]);eye.append([*(e[:,:2].max(0)+e[:,:2].min(0))/2,e[:,2].max()])
    m=abs(h[:,0])<.006;q=h[m];ny=(eye[0][1]);n=q[(q[:,1]<ny)&(q[:,1]>ny-.09)];nose=n[n[:,2].argmax()];c=q[(q[:,1]<nose[1]-.03)&(q[:,2]>nose[2]-.05)];chin=c[(c[:,1]-.6*c[:,2]).argmin()];ear=h[h[:,0]>h[:,0].max()-.012].mean(0);return np.array([eye[0],eye[1],nose,chin,ear])
_b=None
def bust():
    global _b
    if _b is None:
        v,t,uv,d=gltf('marble_bust_01');u,ix=np.unique(np.round(v,6),axis=0,return_inverse=True);_b=(u,ix.reshape(-1)[t],v,t,uv,d)
    return _b
def male_head(fig,wide=1.,long=1.,mirror=False,size=1.04):
    """The CC0 bust head, fitted to the head of the posed body. Returns vertices, triangles in world space."""
    u,t,*_=bust();y=lambda px:.53-px*.53/700;x=lambda px:(px-250)*.53/700
    L=np.array([front(u,x(263),y(229)),front(u,x(170),y(218)),front(u,x(203),y(280)),front(u,x(205),y(368)),[.0757,.3316,.0265]]);M=mh(fig)

    s,R,T=umeyama(L,M);res=np.linalg.norm(L@R.T*s+T-M,axis=1);print('bust fit, mm',(res*1000).round(),'scale',round(s,3))
    fig.face=dict(eyes=None,L=L@R.T*s+T,mirror=mirror,f=(M.mean(0),size,wide,long))
    # keep the head and the neck down to where it widens into the chest
    h=u@R.T*s+T;c=h-0
    if mirror: h=h*[-1,1,1];t=t[:,::-1]
    h=h*[wide,long,1];h=(h-M.mean(0))*size+M.mean(0);fL=fig.face['L']*([-1,1,1] if mirror else 1)*[wide,long,1];fL=(fL-M.mean(0))*size+M.mean(0);fig.marks=loc(fig,fL,True);chin=mh(fig)[3];ea=mh(fig)[4];nk=np.hypot(h[:,0],h[:,2]-ea[2]+.012);keep=(h[:,1]>chin[1]-.09)&((h[:,1]>chin[1]+.012)|(nk<.072)|(h[:,2]>ea[2]+.03));ti=t[keep[t].all(1)];uq=np.unique(ti);ix=np.full(len(h),-1);ix[uq]=np.arange(len(uq));return loc(fig,h[uq],True),ix[ti]
class Ray:
    """Radius of a head in every direction from its middle."""
    def __init__(s,fig,v,t):
        h=loc(fig,v);M=mh(fig);s.fig=fig;s.M=M;s.c=np.array([0,M[0][1]+.022,M[4][2]+.012]);a,_=samples(h,t,.006);a=a[(a[:,1]>M[3][1]-.02)|((a[:,2]>M[4][2]+.03)&(a[:,1]>M[3][1]-.05))];d=a-s.c;r=np.linalg.norm(d,axis=1);s.t=cKDTree(d/r[:,None]);s.r=r
    def at(s,d): 
        e,i=s.t.query(d,k=24,workers=2);w=np.exp(-(e/.05)**2);return (s.r[i]*w).sum(-1)/w.sum(-1)
def hair(fig,ray,style,seed=3,nu=360,nv=240):
    """A shell of locks round the head. Below the skin where no hair grows. Returns vertices and quads."""
    th=2*np.pi*np.arange(nu)/nu;ph=np.linspace(.02,np.pi-.35,nv);T,F=np.meshgrid(th,ph,indexing='ij');d=np.stack([np.sin(F)*np.sin(T),np.cos(F),np.sin(F)*np.cos(T)],-1);r=ray.at(d.reshape(-1,3)).reshape(nu,nv);p=d*r[...,None]+ray.c;M=ray.M;ey=M[0][1];x,y,z=[p[...,k] for k in range(3)];rng=np.random.default_rng(seed);ez=M[0][2];ear=M[4]
    H=ey-M[3][1];# eye to chin
    def blobs(n,q):  # curls: distance to scattered centres gives shell-like locks
        c=rng.normal(size=(n,3));c/=np.linalg.norm(c,axis=1)[:,None];e,i=cKDTree(c).query(d.reshape(-1,3),k=2);e=e.reshape(nu,nv,2);i=i.reshape(nu,nv,2)[...,0];a=rng.uniform(0,6.28,n)[i];v=d-c[i];b=np.cross(c[i],[0,1.,0]);b/=np.linalg.norm(b,axis=-1)[...,None]+1e-9;g=np.cross(c[i],b);u=(v*b).sum(-1);w=(v*g).sum(-1);an=np.arctan2(w,u);rr=np.hypot(u,w);sp=np.sin(an*1.+rr*q+a);edge=np.clip((e[...,1]-e[...,0])/.05,0,1);return edge**.5*(.65+.35*sp)
    if style in('waves','bun'):
        line=ey+H*.60-abs(x)**1.5*2.9;          # hair line, parted in the middle
        side=sm(.0,.02,y-line);back=sm(0,.025,(ear[2]+.02)-z)*sm(-.03,.0,y-(ear[1]-.055+.0*z));front_=side*sm(ear[2]-.01,ear[2]+.01,z);m=np.maximum(front_,back)
        s_=np.arctan2(abs(x),np.maximum(y-ear[1]+.02,-.05)+.03);flow=(z-ear[2])*1.;str_=np.sin(95*(y+.18*abs(x)-.35*z)+3.2*np.sin(46*(z*.9-abs(x)*.6-y*.3))+seed);fine=np.sin(330*(y+.18*abs(x)-.35*z)+6*np.sin(46*(z*.9-abs(x)*.6-y*.3)))
        th_=.014+.010*sm(.0,.05,abs(x))*sm(ear[2]-.04,ear[2]+.06,z);h=th_+.0042*str_+.0012*fine-.010*np.exp(-(x/.0045)**2)*sm(.0,.02,y-line)*(z>-.06)
    elif style=='curls':
        line=ey+H*.50-abs(x)**1.6*2.6;front_=sm(0,.015,y-line)*sm(ear[2]-.02,ear[2],z);back=sm(0,.02,(ear[2]+.012)-z)*sm(-.02,.0,y-(ear[1]-.055));m=np.maximum(front_,back);b=blobs(420,34);h=.010+.015*b+.006*sm(.0,.08,y-line)
    elif style=='beard':
        jaw=sm(.004,.02,(M[2][1]-.030)-y);mouth=1-sm(1,.6,((x/.031)**2+((y-(M[2][1]-.040))/.0125)**2)**.5);lim=sm(ear[2]+.0,ear[2]+.018,z);cheek=sm(-.004,.012,(M[2][1]-.031+abs(x)*.30+.5*np.maximum(0,abs(x)-.062))-y);m=np.maximum(jaw*0,cheek)*mouth*lim*sm(-.062,-.04,y-M[3][1]);b=blobs(700,40);h=.007+.012*b+.014*sm(M[2][1]-.05,M[3][1],y)*(1-sm(.0,.075,abs(x)))
    k=-.02*(1-m)+h*m;q=p+d*k[...,None];return loc(fig,q.reshape(-1,3),True),grid_faces(nu,nv,True)
def knot(fig,ray):
    """Bun of hair at the back of the head."""
    n,m=80,50;a,b=np.meshgrid(2*np.pi*np.arange(n)/n,np.linspace(.05,np.pi-.05,m),indexing='ij');h=ray.M;c=np.array([0,h[4][1]-.005,h[4][2]-.128]);tw=.004*np.sin(5*a+4*b);r=np.array([.044,.040,.040]);p=np.stack([np.sin(b)*np.cos(a),np.sin(b)*np.sin(a),-np.cos(b)],-1)*(r+tw[...,None]);return loc(fig,(p+c).reshape(-1,3),True),grid_faces(n,m,True)
def eyes(fig): return [sub(fig.v,fig.f[g])[:2] for g in('helper-l-eye','helper-r-eye')]
if __name__=='__main__':
    P=[]
    for i,(T,k) in enumerate(((MALE,'bust'),(MALE,'beard'),(FEMALE,'bun'))):
        F=Fig(T,contra(1,.0),2.3);o=np.array([i*.62-.62,0,0]);b=(F.wH<.5) if k!='bun' else np.ones(len(F.bv),bool);c=(.72,.69,.64)
        P.append((F.bv+o,fast.tris([q for q in F.bf if all(b[a] for a in q)]),c))
        if k!='bun': v,t=male_head(F);P.append((v+o,t,c))
        else:
            v,t=F.bv,fast.tris(F.bf);[P.append((a+o,fast.tris(f),c)) for a,f in eyes(F)]
        if k!='bust':
            R=Ray(F,v,t)
            for q in((hair(F,R,'curls'),hair(F,R,'beard')) if k=='beard' else (hair(F,R,'bun'),knot(F,R))): P.append((q[0]+o,fast.tris(q[1]),(.62,.55,.45)))
    fast.view(P,'heads.png',az=(0,),res=(1500,560),top=2.38,bottom=1.7);fast.view(P,'heads2.png',az=(50,),res=(1500,560),top=2.38,bottom=1.7);fast.view(P,'heads3.png',az=(150,),res=(1500,560),top=2.38,bottom=1.7)
    from PIL import Image;o=Image.new('RGB',(1500,1680));[o.paste(Image.open(f),(0,560*i)) for i,f in enumerate(('heads.png','heads2.png','heads3.png'))];o.save('heads.png')
