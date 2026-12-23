from garment import *;from sim import *
from scipy.interpolate import PchipInterpolator,CubicSpline
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
class Fig:
    def __init__(s,targets,pose,height=2.3,seed=1):
        s.v,s.f,s.J,s.T,s.R=body(targets,pose,height);v=s.v;n=len(v);s.bv,s.bf,s.ix=sub(v,s.f['body']);s.seed=seed;s.layers=[];s.fc={};s.solids=[];s.hard=[]
        w=lambda b:side_weight(b,n)[s.ix];s.wL=w(ARM('L'));s.wR=w(ARM('R'));s.wH=w(['head','neck03','jaw']+[b for b in W if any(k in b for k in('oris','levator','special','oculi','orbic','tempor','risor','tongue','eye'))]);s.wN=w(['neck01','neck02','neck03']);s.scale=height/2.3
    def pick(s,L=False,R=False,head=False):
        """Vertices and quads of the body, with or without arms and head."""
        k=np.ones(len(s.bv),bool)
        if not L: k&=s.wL<.5
        if not R: k&=s.wR<.5
        if not head: k&=s.wH<.5
        return k,[q for q in s.bf if all(k[a] for a in q)]
    def field(s,**a):
        k=str(sorted(a.items()))
        if k not in s.fc: s.fc[k]=Field().add_solid(s.bv,s.pick(**a)[1])
        return s.fc[k].copy()
    def hull(s,**a): k,q=s.pick(**a);h=a.get('head');return Hull(np.concatenate([s.bv[k&((s.wN<.6)|bool(h))]]+[q for q,_ in s.hard if h]+[l[1] for l in s.layers if (l[0]!='sleeveR' or a.get('R')) and (l[0]!='sleeveL' or a.get('L'))]))
    def top_y(s,x,side):                       # height of the shoulder at a distance x from the neck axis
        b=s.bv;q=abs(b[:,0]-x)<.02;q&=s.wH<.3;return b[q][np.argsort(-b[q][:,1])[:4]].mean(0)
    def tunic(s,nu=200,nv=110,folds=21,amp=.024,flare=.09,hem=.035,belt=None,blouse=.05,neck=.10,arms=False,strap=(.10,.17),steps=300,drop=.97,tight=.5,name='tunic',bend=.14,thick=.009):
        H=s.H=s.hull();u=np.arange(nu)/nu;th=2*np.pi*u;P=np.zeros((nu,nv,3));sh=(s.J['upperarm01.L']+s.J['upperarm01.R'])/2;chest=sh[1]-.20;xc=s.J['neck01'][0];r=np.random.default_rng(s.seed)
        warp=th+.12*smooth_noise(nu,9,s.seed)*np.sin(np.pi*u);A=1+.45*smooth_noise(nu,13,s.seed+1);pl=amp*A*np.sin(folds*warp)
        # top edge, one half turn at the front and one at the back
        a=[-np.pi/2,-1.25,-.62,0,.62,1.25,np.pi/2];tl=[s.top_y(xc+x,0) for x in(-strap[1],-strap[0],strap[0],strap[1])]
        side=lambda q:np.array([s.J['upperarm01.'+('L' if q>0 else 'R')][0]-.035*q,sh[1]-.14,s.J['upperarm01.L'][2]*.5+s.J['upperarm01.R'][2]*.5-.01])
        E=np.zeros((nu,3));pins=[]
        for sg in(1,-1):
            yc=sh[1]+.02-neck*(1 if sg>0 else .35);c=H.at(np.array([0. if sg>0 else np.pi]),np.array([yc]),.02)[0];K=np.array([side(-1),tl[0],tl[1],c,tl[2],tl[3],side(1)]);f=PchipInterpolator(a,K)
            for i in range(nu):
                t=(th[i]+np.pi)%(2*np.pi)-np.pi
                if sg<0: t=np.pi-t if t>0 else -np.pi-t
                if abs(t)>np.pi/2+1e-9 : continue
                if (np.cos(th[i])>=0)!=(sg>0): continue
                E[i]=f(t)+[0,.012,0]
                if .6<abs(t)<1.27 or abs(t)<.05: pins.append(i*nv+nv-1)
        for j in range(nv):
            y=hem+(chest-hem)*min(1,j/(nv*.86));w=min(1,j/(nv*.86));q=H.at(th,y,.035+(pl+amp)*(1-.35*w)+flare*(1-w)**2*(1+.3*np.sin(3*th+s.seed)))
            k=sm(nv*.80,nv-1,np.array(float(j)));k=max(0,(j-nv*.86)/(nv-1-nv*.86));P[:,j]=q*(1-k)+(E+np.stack([np.sin(th),0*th,np.cos(th)],1)*(pl*.3+.008)[:,None]*(1-k))*k
        du,dv=lengths(P,True);dv*=drop;bl=None;tw=(th+np.pi)%(2*np.pi)-np.pi;tw=np.where(abs(tw)>np.pi/2,np.pi-abs(tw),abs(tw));c=(tw<.6)[:,None]*sm(nv*.80,nv-1,np.arange(nv))[None];du*=1-(1-tight)*c
        if belt:
            y=hem+(chest-hem)*np.minimum(1,np.arange(nv)/(nv*.86));b=np.argmin(abs(y-belt));ctr=np.zeros((nu,nv,2));rm=np.zeros((nu,nv));i=int(belt/.02);ctr[...]=H.c[i];base=H.at(th,belt,.02)
            for j in range(b-1,b+2): rm[:,j]=np.linalg.norm(base[:,[0,2]]-H.c[i],axis=1)
            m=int(nv*.16);dv[:,b+1:b+m]+=blouse/m;bl=(ctr.reshape(-1,2),rm.ravel())
        rest=(du,dv)
        F=s.field(L=arms,R=arms);q=settle(P,nu,nv,F,pins,True,rest,steps=steps,name=name,belt=bl,bend=bend,thick=thick);s.layers.append((name,q,grid_faces(nu,nv,True)));return q
    def wrap(s,name,upper,lower,th0,th1,nu,nv,L=False,R=False,head=False,gap=.03,folds=16,amp=.02,fan=0,pin=(),steps=300,full=1.0,extra=0,seed=0,bend=.14,vfull=1.,arms_field=None,selfd=.011,fric=.35,shape=None,floor=.012,iters=18,shear=.12,cap=None,thick=.007):
        """A sheet laid round the figure. upper/lower: lists of (turn in degrees, height, extra distance from the body). Turn 0 is the front, +90 the figure's left."""
        H=s.hull(L=L,R=R,head=head);tt=np.linspace(0,1,nu);th=np.radians(th0+(th1-th0)*tt)
        up=PchipInterpolator(*np.array([(a,b) for a,b,*_ in sorted(upper)]).T);lo=PchipInterpolator(*np.array([(a,b) for a,b,*_ in sorted(lower)]).T);uo=PchipInterpolator(*np.array([(a,(c[0] if c else 0)) for a,b,*c in sorted(upper)]).T);lw=PchipInterpolator(*np.array([(a,(c[0] if c else 0)) for a,b,*c in sorted(lower)]).T)
        g=np.degrees(th);P=np.zeros((nu,nv,3));sd=s.seed*7+seed;turn=(th-th[0])/(2*np.pi);r=np.random.default_rng(sd)
        for j in range(nv):
            w=j/(nv-1);y=lo(g)*(1-w)+up(g)*w;ph=folds*(th+fan*(w-.5))+1.3*smooth_noise(nu,6,sd+3);A=amp*(1+.5*smooth_noise(nu,9,sd+1));P[:,j]=H.at(th,y,gap+.02*turn+(lw(g)*(1-w)+uo(g)*w)+A*(1+np.sin(ph)))
        # over the shoulder (or head): height above the cap line turns into a way inwards
        y0=cap if cap else (s.J['upperarm01.L'][1]+s.J['upperarm01.R'][1])/2+.01;e=np.maximum(0,P[...,1]-y0)
        i=np.clip((y0/.02),0,len(H.ys)-1).astype(int);c=H.c[i].copy();c=c;q=np.stack([P[...,0]-c[0],P[...,2]-c[1]],-1);l=np.linalg.norm(q,axis=-1)+1e-9;k=np.maximum(.02,l-(0 if cap else e)*.96)/l;P[...,0]=np.where(e>0,c[0]+q[...,0]*k,P[...,0]);P[...,2]=np.where(e>0,c[1]+q[...,1]*k,P[...,2]);P[...,1]=np.where(e>0,y0+e*(.45 if not cap else .35)+gap*.5,P[...,1])
        if cap:
            f=e/.215;up=e>0;P[...,0]=np.where(up,c[0]+q[...,0]*np.cos(f)*(1+.04),P[...,0]);P[...,2]=np.where(up,c[1]+q[...,1]*np.cos(f)*1.04-.0,P[...,2]);P[...,1]=np.where(up,y0+.225*np.sin(f),P[...,1])
        if shape is not None: P=shape(P,g,np.arange(nv)/(nv-1))
        du,dv=lengths(P,False);du=du*(1+extra)*(1-.07*sm(.90,1,np.linspace(0,1,nv)))[None];dv=dv*vfull
        F=s.field(L=L,R=R,head=True)
        for q,fc in s.hard: F.add_sheet(q,fc,.012)
        for n,q,fc in s.layers:
            if n.startswith(('tunic','sleeve')): F.add_shell(q,fc,.007)
            else: F.add_sheet(q,fc,.007)
        pins=[i*nv+j for i in range(nu) for j in range(nv) if pin(g[i],j/(nv-1),i)]
        q=settle(P,nu,nv,F,pins,False,(du,dv),steps=steps,name=name,bend=bend,selfd=selfd,fric=fric,floor=floor,iters=iters,shear=shear,thick=thick);s.layers.append((name,q,grid_faces(nu,nv)));return q
    def roll(s,path,r=.045,seed=0,nu=170,n=26,L=True,R=False,close=False,twist=5,gap=0,ends=.35,name='roll'):
        """A thick twisted roll of cloth along a path of (turn, height), as at the edge of a toga or a hip mantle."""
        H=s.hull(L=L,R=R);a=np.array(path,float);th=np.linspace(a[0,0],a[-1,0],nu);y=PchipInterpolator(a[:,0],a[:,1])(th);t=np.radians(th);y0=(s.J['upperarm01.L'][1]+s.J['upperarm01.R'][1])/2+.01;c=H.at(t,np.minimum(y,y0),gap);e=np.maximum(0,y-y0);cc=H.c[int(y0/.02)];q=c[:,[0,2]]-cc;l=np.linalg.norm(q,axis=1);k=np.maximum(.02,l-e*.96)/l;c[:,0]=np.where(e>0,cc[0]+q[:,0]*k,c[:,0]);c[:,2]=np.where(e>0,cc[1]+q[:,1]*k,c[:,2]);c[:,1]+=e*.45
        for _ in range(6): c[1:-1]=(c[:-2]+2*c[1:-1]+c[2:])/4
        d=np.gradient(c,axis=0);d/=np.linalg.norm(d,axis=1)[:,None];o=np.stack([np.sin(t),0*t,np.cos(t)],1);o-=d*(o*d).sum(1)[:,None];o/=np.linalg.norm(o,axis=1)[:,None];b=np.cross(d,o);S=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(c,axis=0),axis=1))]);w=2*np.pi*np.arange(n)/n;P=np.zeros((nu,n,3));z=np.linspace(0,1,nu);f=1 if close else ends+(1-ends)*np.minimum(1,np.minimum(z,1-z)/.18)
        f=f*(1+.22*smooth_noise(nu,9,seed)) if not close else np.ones(nu)*(1+.12*np.sin(3*t+seed))
        for j in range(n):
            ph=w[j]*4+S*twist*2.2+1.2*smooth_noise(nu,7,seed+1);ri=r*f*(1+.20*np.sin(ph)+.10*np.sin(2*ph+1));P[:,j]=c+o*(np.cos(w[j])*ri*.72)[:,None]+b*(np.sin(w[j])*ri*1.15)[:,None]
        P=P.reshape(-1,3);fc=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(nu-1) for j in range(n)]+[tuple(range(n)),tuple((nu-1)*n+j for j in range(n))[::-1]];s.solids.append((name,P,fc))
    def sleeve(s,side,to=.62,nu=70,nv=34,folds=9,amp=.012,gap=.02,steps=180,full=.0):
        a=s.J['upperarm01.'+side];b=s.J['lowerarm01.'+side];ax=(b-a)/np.linalg.norm(b-a);L=np.linalg.norm(b-a);x=np.cross(ax,[0,0,1.]);x/=np.linalg.norm(x);y=np.cross(ax,x);u=2*np.pi*np.arange(nu)/nu;P=np.zeros((nu,nv,3));w=(s.wL if side=='L' else s.wR)>.4;bv=s.bv[w];rel=bv-a;t=rel@ax/L;rad=np.linalg.norm(rel-np.outer(rel@ax,ax),axis=1)
        for j in range(nv):
            k=.0+to*j/(nv-1);m=abs(t-max(.12,k))<.06;r=rad[m].max()*min(1,.3+j/(nv*.55)) if m.any() else .06;P[:,j]=a+ax*k*L+(r+gap*min(1,.2+j/(nv*.4))+full*j/nv+amp*(1+np.sin(folds*u+.6*np.sin(3*u))))[:,None]*(np.cos(u)[:,None]*x+np.sin(u)[:,None]*y)
        F=s.field(L=True,R=True);pins=[i*nv+j for i in range(nu) for j in (0,1,2)]
        q=settle(P,nu,nv,F,pins,True,None,steps=steps,name='sleeve'+side,keep=True,selfd=.01,thick=.007);s.layers.append(('sleeve'+side,q,grid_faces(nu,nv,True)));return q
def show(fig,path,views=((0,3),(150,3)),res=(800,1000),dist=5.0,tgt=1.15,extra=()):
    from rend import setup,stone,shoot
    from PIL import Image
    bpy.ops.wm.read_factory_settings(use_empty=True);setup(res,12);m=stone();obj('body',fig.bv,fig.bf,m)
    for g in('helper-l-eye','helper-r-eye'): a,b,_=sub(fig.v,fig.f[g]);obj(g,a,b,m)
    for n,q,f in fig.layers:
        o=obj(n,q,f,m);k=o.modifiers.new('s','SOLIDIFY');k.thickness=.012;k.offset=0;k=o.modifiers.new('u','SUBSURF');k.levels=k.render_levels=1
    out=Image.new('RGB',(res[0]*len(views),res[1]))
    for i,(a,e) in enumerate(views): shoot(path+'.tmp.png',(0,0,tgt),dist,a,e);out.paste(Image.open(path+'.tmp.png').convert('RGB'),(res[0]*i,0))
    out.save(path)
