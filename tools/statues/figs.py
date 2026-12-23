# The eight figures. Subjects are assumed. Each returns a Fig with cloth layers, plus extra solid parts: (label, vertices, faces).
from heads import *
def base_parts(F,kind,**k):
    P=[]
    if kind=='woman':
        b=F.wH>.3;v,t=F.bv,fast.tris([q for q in F.bf if all(b[a] for a in q)]);F.solids+=[('skin',F.bv,F.bf)]+[('eye',a,f) for a,f in eyes(F)]
    else:
        b=F.wH<.5;v,t=male_head(F,**k);F.solids+=[('skin',F.bv,[q for q in F.bf if all(b[a] for a in q)]),('skin',v,t.tolist())]
    F.ray=Ray(F,v,t)
    if kind=='woman': F.marks=loc(F,F.ray.M,True)
    return F
def tube(a,b,r0,r1,n=14,m=10,knots=0,seed=0):
    a=np.array(a,float);b=np.array(b,float);ax=(b-a)/np.linalg.norm(b-a);x=np.cross(ax,[.3,.1,1.]);x/=np.linalg.norm(x);y=np.cross(ax,x);u=2*np.pi*np.arange(n)/n;V=[];r_=np.random.default_rng(seed)
    for j in range(m): t=j/(m-1);r=(r0+(r1-r0)*t)*(1+(knots*np.maximum(0,np.sin(3*u+9*t*3+seed)*np.sin(23*t+u))));V.append(a+(b-a)*t+(np.cos(u)*r)[:,None]*x+(np.sin(u)*r)[:,None]*y)
    V=np.concatenate(V);f=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(m-1) for i in range(n)]+[tuple(range(n))[::-1],tuple((m-1)*n+i for i in range(n))];return V,f
def lathe(c,ax,prof,n=36):
    c=np.array(c,float);ax=np.array(ax,float);ax/=np.linalg.norm(ax);x=np.cross(ax,[.2,.1,1.] if abs(ax[2])<.9 else [0,1.,0]);x/=np.linalg.norm(x);y=np.cross(ax,x);u=2*np.pi*np.arange(n)/n;V=np.concatenate([c+ax*h+(np.cos(u)*r)[:,None]*x+(np.sin(u)*r)[:,None]*y for r,h in prof]);m=len(prof);return V,[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(m-1) for i in range(n)]+[tuple(range(n))[::-1],tuple((m-1)*n+i for i in range(n))]
def grip(F,s): return (F.J[f'finger3-1.{s}']+F.J[f'finger3-3.{s}'])/2*.55+F.J[f'metacarpal2.{s}']*.1+F.T[f'finger2-3.{s}']*.15+F.J[f'finger1-3.{s}']*.2
def staff(F,s,label='gold',top=2.45,lean=(0,0),r=.016,tip='ball'):
    g=grip(F,s);a=np.array([np.clip(g[0],-.40,.40),.0,np.clip(g[2],-.38,.38)]);d=(g-a)/(g[1]-a[1]);b=g+d*(top-g[1]);F.solids.append((label,*tube(a,b,r,r*.9,12,14)))
    pass
    if tip=='ball': F.solids.append((label,*lathe(b,b-a,[(.012,-.03),(.03,-.02),(.018,0),(.038,.02),(.045,.045),(.036,.07),(.006,.085)],20)))
    if tip=='spear': F.solids.append((label,*lathe(b,b-a,[(.018,-.05),(.02,0),(.034,.05),(.02,.13),(.003,.2)],8)))
TOGA_U=lambda k=0:[(20,1.90),(90,2.02),(150,1.98),(200,1.62),(270,1.22+k),(330,1.20+k),(360,1.32+k),(400,1.76),(450,2.06)]
def toga(F,k=0,folds=17,seed=0):
    F.tunic(nu=170,nv=90,folds=22,hem=.5,flare=.03,belt=1.40,blouse=.02,neck=.02,steps=240);F.sleeve('R')
    F.wrap('toga',TOGA_U(k),[(20,.23),(200,.21),(330,.20),(420,.24),(450,.36)],20,450,300,100,L=True,folds=folds,amp=.019,fan=-.25,seed=seed,pin=lambda g,w,i:w>.985 and(40<g<165 or g>410 or i in(150,171,184,206,220)))
    F.wrap('sinus',[(150,1.98),(210,1.66),(270,1.27+k),(330,1.25+k),(380,1.58+k/2),(435,2.06)],[(150,1.8),(210,1.2),(270,.80+k),(320,.68+k),(360,.88+k),(400,1.4),(435,1.85)],150,435,190,46,L=True,folds=9,amp=.012,gap=.06,extra=.05,pin=lambda g,w,i:g<154 or g>431 or(w>.98 and 190<g<350 and i%40==20),seed=2+seed)
    F.roll([(205,1.60),(270,1.25+k),(325,1.24+k),(355,1.34+k),(385,1.58),(410,1.84),(440,2.02)],.042,seed+3)
def f_toga1():
    p=contra(1);arm(p,'R',(-.32,-1,-.02),(-.2,-1,.35),curl=22);arm(p,'L',(.28,-1,-.05),(.12,.08,1),curl=62)
    F=Fig(MALE,p,2.3,1);toga(F);base_parts(F,'man');g=grip(F,'L');F.solids.append(('gold',*tube(g+[-.02,-.10,-.02],g+[.02,.13,.03],.026,.026)));return F
def f_toga2():
    p=contra(-1);arm(p,'R',(-.45,-.8,.35),(-.35,.35,1),curl=16);arm(p,'L',(.24,-1,.0),(-.05,-.12,1),curl=48)
    F=Fig(MALE,p,2.3,4);toga(F,.05,15,3);base_parts(F,'man',mirror=True,wide=1.05,long=1.03);return F
def f_palla():
    p=contra(-1);arm(p,'R',(-.22,-1,.12),(.45,.95,.62),curl=38);arm(p,'L',(.2,-1,.0),(-.35,-.42,.9),curl=30)
    F=Fig(FEMALE,p,2.25,2);F.tunic(nu=200,nv=100,folds=26,steps=240,hem=.15,flare=.07,thick=.014);base_parts(F,'woman');q=hair(F,F.ray,'waves');F.solids.append(('hair',*q));F.hard.append(q)
    F.wrap('palla',[(55,1.68),(72,2.02),(95,2.30),(140,2.36),(180,2.38),(220,2.36),(262,2.30),(288,2.02),(310,1.68),(340,1.50),(370,1.58),(410,1.76),(455,1.95)],[(55,.50),(200,.34),(300,.32),(360,.44),(420,.66),(455,.80)],55,455,300,110,L=True,R=True,head=True,cap=2.07,folds=15,amp=.016,fan=-.55,thick=.012,pin=lambda g,w,i:w>.985 and(90<g<265 or g>425 or (285<g<425 and i%7==0)))
    F.roll([(288,1.60),(318,1.46),(345,1.42),(375,1.50),(405,1.68),(440,1.90)],.034,4,L=True,R=True)
    return F
def stole(F,k=0,L=True,seed=5,amp=.018,low=.42,extra=0):
    """A mantle from the left shoulder, round the back to the right hip and across the front."""
    F.wrap('mantle',[(40,1.86),(90,2.0),(150,1.95),(200,1.50),(255,1.20+k),(300,1.12+k),(345,1.13+k),(385,1.36+k),(415,1.78),(450,2.04)],[(40,.7),(120,.5),(200,low),(330,low-.03),(420,low+.16),(450,low+.35)],40,450,290,96,L=L,folds=15,amp=amp,fan=-.35,seed=seed,extra=extra,pin=lambda g,w,i:w>.985 and(50<g<160 or g>412 or i in(140,158,170,182,193,204,216,228)))
    F.roll([(200,1.52),(255,1.21+k),(300,1.13+k),(345,1.14+k),(380,1.33+k),(408,1.70),(440,1.99)],.045,seed+2,L=L)
def f_ceres():
    p=contra(1);arm(p,'R',(-.3,-1,.02),(-.22,-.9,.55),curl=40);arm(p,'L',(.75,-.55,.12),(.38,1,.35),curl=70)
    F=Fig(FEMALE,p,2.25,3);F.tunic(nu=210,nv=110,folds=28,steps=260,hem=.14,flare=.06,belt=1.52,blouse=.06,amp=.026,thick=.014);F.sleeve('R',to=.45);F.sleeve('L',to=.45);stole(F,.0,L=False)
    base_parts(F,'woman');F.solids+=[('hair',*hair(F,F.ray,'bun')),('hair',*knot(F,F.ray))];staff(F,'L',top=2.42);g=grip(F,'R')
    for i in range(7): a=(i-3)*.09;F.solids.append(('gold',*tube(g+[0,.05,0],g+[a*.7-.03,-.20-.03*(i%2),.06+.03*(i%3)],i%2*.002+.010,.019,10,12,.35,i)))
    diadem(F);return F
def diadem(F):
    M=F.ray.M;n=40;V=[];w=np.linspace(-1.45,1.45,n)
    for q,(o,h) in enumerate(((.030,.0),(.046,.0),(.044,.055),(.036,.055))):
        d=np.stack([np.sin(w)*.98,np.full(n,.62)+.12*np.cos(w),np.cos(w)*.86],1);d/=np.linalg.norm(d,axis=1)[:,None];r=F.ray.at(d);p=d*(r+o)[:,None]+F.ray.c;p[:,1]+=h*(.25+.75*np.cos(w*.92));V.append(p)
    V=np.concatenate(V);f=[(a*n+i,a*n+i+1,b*n+i+1,b*n+i) for a,b in((0,1),(1,2),(2,3),(3,0)) for i in range(n-1)]+[(0,n,2*n,3*n),(n-1,2*n-1,3*n-1,4*n-1)];F.solids.append(('gold',loc(F,V,True),f))
def f_minerva():
    p=contra(1);arm(p,'R',(-.8,-.45,.12),(-.35,1,.30),curl=70);arm(p,'L',(.32,-1,.0),(.12,-1,.12),curl=45)
    F=Fig(FEMALE,p,2.2,6);F.tunic(nu=210,nv=110,folds=24,steps=260,hem=.14,flare=.07,amp=.028,thick=.012)
    F.tunic(nu=190,nv=60,folds=20,steps=220,hem=1.12,flare=.05,amp=.024,belt=1.47,blouse=.02,name='tunic2')
    base_parts(F,'woman');F.solids.append(('hair',*hair(F,F.ray,'waves')));M=F.ray.M
    # helmet pushed back, with a crest
    n,m=60,30;a,b=np.meshgrid(2*np.pi*np.arange(n)/n,np.linspace(.02,1.72,m),indexing='ij');d=np.stack([np.sin(b)*np.sin(a),np.cos(b),np.sin(b)*np.cos(a)],-1);r=F.ray.at(d.reshape(-1,3)).reshape(n,m);fr=np.maximum(0,np.cos(a))**2*sm(.9,1.7,b);q=d*(r+.034+.03*fr+.02*sm(1.5,1.72,b)*(np.cos(a)<0))[...,None]+F.ray.c;q[...,1]+=.055*np.maximum(0,np.cos(a))**1.5*sm(.5,1.5,b)*1.3+.012;q[...,2]-=.012;F.solids.append(('bronze',loc(F,q.reshape(-1,3),True),grid_faces(n,m,True)))
    k=36;w=np.linspace(1.15,-2.35,k);c=F.ray.c+[0,.03,-.01];V=[]
    for x,rr in((-.014,.12),(-.02,.225),(.02,.225),(.014,.12)): V.append(np.stack([np.full(k,x),c[1]+np.cos(w)*(rr+.008*np.sin(w*60)*(rr>.2)),c[2]+np.sin(w)*(rr+.02)],1))
    V=np.concatenate(V);f=[(s*k+i,s*k+i+1,((s+1)%4)*k+i+1,((s+1)%4)*k+i) for s in range(4) for i in range(k-1)]+[(0,k,2*k,3*k),(k-1,2*k-1,3*k-1,4*k-1)];F.solids.append(('crest',loc(F,V,True),f))
    staff(F,'R',top=2.5,r=.015,tip='spear');h=F.T['finger3-2.L'];c=np.array([.345,.455,h[2]+.10]);F.solids.append(('bronze',*lathe(c,(1,.12,.75),[(.42,-.02),(.44,0),(.43,.02),(.38,.025),(.34,.05),(.22,.085),(.10,.10),(.09,.125),(.04,.15),(.005,.155)],48)));return F
def f_apollo():
    p=contra(-1,1.15,1.1);arm(p,'R',(-.36,-1,-.12),(-.22,-1,.25),curl=30);arm(p,'L',(.42,-1,-.05),(.55,-.05,1),curl=66)
    F=Fig(MALE,p,2.3,7);hip(F,8);F.wrap('chlamys',[(75,1.96),(100,2.05),(180,2.04),(250,2.05),(290,1.99),(330,1.93),(395,1.93),(430,2.03)],[(75,1.35),(110,.8),(180,.62),(250,.95),(300,1.58),(340,1.66),(395,1.66),(430,1.62)],75,430,210,70,L=False,R=False,folds=12,amp=.016,extra=.03,seed=4,pin=lambda g,w,i:w>.985 and i%3==0)
    base_parts(F,'man');F.solids+=[('hair',*hair(F,F.ray,'bun',9)),('hair',*knot(F,F.ray))];g=grip(F,'L');F.solids.append(('gold',*bow(g)));return F
def bow(g):
    w=np.linspace(-1,1,31);c=np.stack([0*w,w*.52,-.16*np.cos(w*np.pi/2)**.8+.16+.05*abs(w)**6],1);c[:,2]*=-1;V=[];n=8;u=2*np.pi*np.arange(n)/n;
    for i,q in enumerate(c): r=.015-.007*abs(w[i]);V.append(g+q+np.stack([np.cos(u)*r,0*u,np.sin(u)*r],1))
    m=len(c);return np.concatenate(V),[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(m-1) for i in range(n)]+[tuple(range(n))[::-1],tuple((m-1)*n+i for i in range(n))]
def hip(F,seed,low=.34,k=0,roll=True):
    """Mantle knotted round the hips."""
    y=1.17*F.scale+k;F.wrap('mantle',[(-30,y+.02),(60,y+.05),(180,y+.09),(270,y),(330,y-.05),(400,y+.04)],[(-30,low+.12),(60,low),(180,low-.06),(300,low),(400,low+.22)],-30,400,270,80,folds=14,amp=.021,fan=-.7,seed=seed,pin=lambda g,w,i:w>.98 and i%3==0)
    F.roll([(0,y-.02),(90,y+.05),(180,y+.10),(270,y+.02),(360,y-.02)],.055,seed,L=False,close=True)
    F.roll([(-32,y+.02),(-24,y-.16),(-18,y-.42),(-15,y-.66)],.05,seed+3,L=False,nu=60,ends=.8,gap=.045)
def f_hercules():
    p=contra(1,1.1,1.1);arm(p,'R',(-.42,-1,-.10),(-.10,-1,.18),curl=55);arm(p,'L',(.45,-1,.0),(.18,-.18,1),curl=52)
    M=[(a,(1.25 if 'maxm' in a and 'ideal' not in a else b)) for a,b in MALE]+[('universal-male-young-averagemuscle-maxweight',.22)]
    F=Fig(M,p,2.3,8);hip(F,11,.5)
    base_parts(F,'man',wide=1.06);F.solids+=[('hair',*hair(F,F.ray,'curls')),('hair',*hair(F,F.ray,'beard'))];g=grip(F,'R');F.solids.append(('wood',*tube(g+[.01,.10,0],[g[0]-.05,.03,g[2]+.10],.022,.085,18,40,.28,2)))
    # apples of the Hesperides
    q=grip(F,'L');[F.solids.append(('gold',*lathe(q+o,(0,1,0),[(.002,-.032),(.022,-.024),(.032,0),(.024,.022),(.004,.028)],12))) for o in([0,.05,0],[.045,.045,.02],[.01,.05,.05])];return F
def f_jupiter():
    p=contra(1);arm(p,'L',(.85,-.35,.1),(.25,1,.28),curl=70);arm(p,'R',(-.34,-1,.0),(-.25,-.75,.75),curl=45)
    F=Fig(MALE,p,2.3,10);stole(F,.02,L=False,seed=6,amp=.02,low=.2);base_parts(F,'man',wide=1.03,long=1.02);F.solids+=[('hair',*hair(F,F.ray,'curls',12)),('hair',*hair(F,F.ray,'beard',13))];staff(F,'L',top=2.5)
    g=grip(F,'R');[F.solids.append(('gold',*lathe(g,(.35*s,.1*s,s),[(.018,0),(.03,.03),(.042,.07),(.03,.12),(.012,.16),(.002,.2)],12))) for s in(-1,1)];return F
FIGS=dict(toga1=f_toga1,toga2=f_toga2,palla=f_palla,ceres=f_ceres,minerva=f_minerva,apollo=f_apollo,hercules=f_hercules,jupiter=f_jupiter)
COL=dict(roll=(.76,.71,.62),skin=(.74,.70,.64),eye=(.74,.70,.64),hair=(.50,.38,.26),gold=(.85,.62,.22),bronze=(.55,.40,.2),wood=(.42,.32,.22),crest=(.6,.2,.15))
if __name__=='__main__':
    import sys,pickle,traceback
    for n in sys.argv[1:]:
        try:
            F=FIGS[n]();F.name=n;pickle.dump(dict(marks=F.marks,Rh=F.R['head'],solids=F.solids,layers=F.layers),open(f'fig_{n}.pkl','wb'));P=[(np.asarray(v),fast.tris(f),COL[l]) for l,v,f in F.solids]+[(q,fast.tris(f),[(.74,.72,.68),(.70,.71,.74),(.76,.71,.62)][i%3]) for i,(a,q,f) in enumerate(F.layers)];fast.view(P,f'fig_{n}.png',az=(0,60,180),res=(520,800),top=2.65)
        except Exception: traceback.print_exc()
