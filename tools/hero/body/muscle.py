"""Muscle, tendon and bone under the skin of a man, as strokes laid on his surface: swellings and furrows, each a line on the body with a width and a height in centimetres.
body.py moves the skin by the broad ones (a build), finish.py writes the sharper ones into the normal map. The places follow the joints, so they fit every body of men.sh.
The names are those of the anatomy books; the heights were set by eye for heavy, trained men with a layer of fat (docs/KIT.md, Bodies)."""
import numpy as np
from scipy.spatial import cKDTree
from embreex import rtcore_scene as rs
from embreex.mesh_construction import TriangleMesh
unit=lambda a:a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
class Man:
    def __init__(s,v,F,J,names): # centimetres
        s.v,s.F,s.J,s.n=v,F,J,list(names);s.sc=rs.EmbreeScene();TriangleMesh(s.sc,v.astype('f4'),F.astype('i4'));g=unit(np.cross(v[F[:,1]]-v[F[:,0]],v[F[:,2]]-v[F[:,0]]));s.fn=g;s.st=[]
    def j(s,b): return s.J[s.n.index(b)]
    def hit(s,o,d,far): # the skin farthest from o along d
        o=np.atleast_2d(o);d=unit(np.broadcast_to(d,o.shape));q=s.sc.run((o+d*far).astype('f4'),(-d).astype('f4'),output=1);k=q['primID'];p=o+d*(far-q['tfar'][:,None]);return p,np.where(k[:,None]>=0,s.fn[np.maximum(k,0)],np.nan)
    def add(s,p,n,amp,w):
        p,n=np.asarray(p),np.asarray(n);ok=~np.isnan(n).any(1)&(np.abs(p)<400).all(1)
        if ok.sum()<1: return
        p,n=p[ok],n[ok];m=len(p);t=np.linspace(0,1,m);amp=np.interp(t,np.linspace(0,1,np.size(amp)),np.atleast_1d(amp)) if np.size(amp)>1 else np.full(m,float(amp));w=np.interp(t,np.linspace(0,1,np.size(w)),np.atleast_1d(w)) if np.size(w)>1 else np.full(m,float(w));s.st.append((p,n,amp,w))
    def limb(s,a,b,pts,amp,w): # pts: (part of the way from joint a to b, angle: 0 front, 90 outside, 180 back, -90 inside)
        for q,sg in(('l',1),('r',-1)):
            A,B=s.j(f'{a}_{q}'),s.j(f'{b}_{q}');d=B-A;ax=unit(d);f=unit(np.array([0,0,1.])-ax*ax[2]);o=unit(np.cross(ax,f));o=o*np.sign(o[0]*sg if abs(o[0])>.05 else o[1]);P=dense(np.array(pts,float));an=np.radians(P[:,1]);s.add(*s.hit(A+d*P[:,:1],np.cos(an)[:,None]*f+np.sin(an)[:,None]*o,16.),amp,w)
    def trunk(s,pts,amp,w,back=False,both=True): # pts: (x, y) in parts: x of the half breadth of the shoulders, y from the hip joint 0 to the shoulder joint 1
        h,t,x=s.j('thigh_l')[1],s.j('upperarm_l')[1],abs(s.j('upperarm_l')[0])
        for sg in((1,-1) if both else (1,)): P=dense(np.array(pts,float));o=np.stack([P[:,0]*x*sg,h+P[:,1]*(t-h),0*P[:,0]+s.j('spine_03')[2]],1);s.add(*s.hit(o,np.array([0,0,-1. if back else 1.]),30.),amp,w)
    def __call__(s,X,N,least=0,most=99): # height at points X with normals N
        out=np.zeros(len(X))
        for p,n,a,w in s.st:
            if not least<=w.mean()<most: continue
            d,i=cKDTree(p).query(X,distance_upper_bound=float(w.max()*2.6));k=np.isfinite(d);i=i[k];out[k]+=a[i]*np.exp(-(d[k]/w[i])**2)*np.clip((N[k]*n[i]).sum(1)*1.8,0,1)
        return out
def dense(p,m=40):
    if len(p)==1: return p
    from scipy.interpolate import PchipInterpolator as Pc
    t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p*[1,.02] if abs(p[:,1]).max()>3 else p,axis=0),axis=1)+1e-6)];return Pc(t,p)(np.linspace(0,t[-1],m))
def broad(m,k=1.,fat=0.): # swellings that change the outline. k: how trained, fat: soft layer on belly, flanks and breast
    L,T=m.limb,m.trunk
    L('upperarm','lowerarm',[(.02,60),(.20,90)],[.45*k,.75*k],4.);L('upperarm','lowerarm',[(.08,20),(.28,70)],.35*k,2.8);L('upperarm','lowerarm',[(.08,150),(.30,110)],.40*k,3.);L('upperarm','lowerarm',[(.46,90),(.58,95)],-.30*k,2.2)
    L('upperarm','lowerarm',[(.42,5),(.74,0)],[.45*k,.40*k],2.8);L('upperarm','lowerarm',[(.35,165),(.62,150)],[.50*k,.42*k],3.);L('upperarm','lowerarm',[(.4,-150),(.75,-165)],.30*k,2.6)
    L('lowerarm','hand',[(.02,60),(.30,50)],[.35*k,.55*k],2.8);L('lowerarm','hand',[(.10,-80),(.38,-70)],.35*k,2.8);L('lowerarm','hand',[(.12,150),(.40,140)],.25*k,2.4)
    T([(.22,.985),(.62,1.05)],.55*k,3.4,back=True);T([(.24,.80),(.62,.86)],.55*k,4.6);T([(.62,.62),(.72,.78)],[.30*k,.65*k],4.6,back=True);T([(.16,.14),(.17,.52)],[.30*k,.45*k],2.6,back=True);T([(0,.10),(0,.90)],[-.40*k,-.55*k,-.35*k],1.8,back=True,both=False);T([(.42,.90),(.62,.76)],.40*k,3.6,back=True)
    T([(0,.64),(0,.88)],-.25*k,1.8,both=False)
    L('thigh','calf',[(.30,40),(.68,50)],[.45*k,.55*k],4.2);L('thigh','calf',[(.35,5),(.70,5)],.35*k,3.6);L('thigh','calf',[(.72,-45),(.87,-42)],[.45*k,.70*k],2.8);L('thigh','calf',[(.35,170),(.72,155)],.40*k,4.);L('thigh','calf',[(.40,95),(.8,92)],-.25*k,2.6);L('thigh','calf',[(.97,180)],-.35*k,2.6)
    L('calf','foot',[(.14,-145),(.36,-135)],[.60*k,.95*k],3.);L('calf','foot',[(.12,140),(.32,135)],[.50*k,.75*k],2.8);L('calf','foot',[(.22,55),(.48,40)],.30*k,2.2);L('calf','foot',[(.62,130),(.85,115)],-.30*k,2.);L('calf','foot',[(.62,-130),(.85,-115)],-.30*k,2.)
    if fat<0: # the roll that the waistband of the scanned man pressed into his flanks is filled below and taken down above; less belly
        g=-fat;T([(.40,.265),(.70,.27)],[.5*g,1.*g],2.2,back=True);T([(.60,.27),(.72,.27)],.7*g,2.2);T([(.62,.18),(.72,.17)],-.5*g,2.6,back=True);T([(0,.18),(0,.34)],-.8*g,7.5,both=False)
    if fat>0: T([(0,.20),(0,.38)],[.7*fat,1.3*fat],8.5,both=False);T([(.52,.14),(.60,.30)],[.8*fat,.7*fat],5.,back=True);T([(.55,.14),(.60,.30)],.8*fat,5.);T([(.42,.74),(.5,.76)],.12*fat,4.6)
    # a heavy man who trains: the breast is a firm plate that ends in an edge, the arch of the ribs stands out over the belly, and the sides show ribs and serratus under the fat
    T([(.14,.86),(.42,.90),(.66,.90)],.42*k,3.2);T([(.10,.70),(.30,.690),(.50,.735)],.24*k,2.0);T([(.08,.645),(.32,.620),(.56,.665),(.70,.75)],[-.22*k,-.50*k,-.50*k,-.25*k],2.1);T([(.06,.595),(.24,.52),(.44,.40)],.26*k,2.2);T([(.04,.53),(.20,.45),(.36,.34)],-.18*k,2.)
    for i in range(3): T([(.60-.02*i,.585-.075*i),(.74-.02*i,.63-.075*i)],.20*k,1.7)
    T([(.30,.90),(.27,.77),(.38,.67)],-.24*k,2.0,back=True);T([(.42,.86),(.44,.76)],.26*k,2.8,back=True);T([(.66,.56),(.44,.34),(.22,.16)],-.16*k,2.2,back=True)
    return m
def sharp(m,k=1.): # edges, tendons and bones for the normal map
    L,T=m.limb,m.trunk
    # breast, collar bone, notch of the ribs, the sheath of the belly under its fat, the teeth of the serratus
    T([(.07,.70),(.30,.665),(.56,.72),(.74,.82)],[-.10*k,-.22*k,-.22*k,-.10*k],1.1);T([(0,.68),(0,.90)],-.20*k,.8,both=False);T([(.10,.955),(.38,.985),(.72,1.02)],[.20*k,.16*k,.10*k],.7);T([(.12,.915),(.40,.945),(.70,.96)],-.12*k,1.0);T([(0,.24),(0,.62)],-.12*k,.8,both=False);T([(.09,.60),(.28,.50),(.42,.38)],-.10*k,1.);T([(.33,.44),(.31,.18)],-.09*k,1.1)
    for y in(.46,.545): T([(.05,y),(.26,y+.01)],-.07*k,.7)
    for i in range(4): T([(.66-.025*i,.60-.055*i),(.80-.03*i,.655-.055*i)],[.03*k,.13*k],.75);T([(.665-.025*i,.572-.055*i),(.80-.03*i,.627-.055*i)],[-.03*k,-.12*k],.6)
    for a,b in(((.52,.93),(.70,.83)),((.44,.87),(.66,.80)),((.36,.80),(.62,.765))): T([a,b],-.035*k,.55)
    # back: spine, edges of the long muscles, shoulder blade, trapezius, latissimus
    T([(0,.06),(0,.95)],-.12*k,1.2,back=True,both=False)
    for i in range(9): T([(0,.12+.045*i)],.11,.75,back=True,both=False)
    T([(.29,.10),(.30,.36),(.24,.56)],[-.16*k,-.13*k,-.05*k],1.);T([(.29,.90),(.27,.76),(.36,.655)],[-.16*k,-.22*k,-.18*k],1.,back=True);T([(.30,.905),(.60,.955),(.80,.99)],[.14*k,.16*k,.10*k],.9,back=True);T([(.30,.86),(.70,.92)],-.14*k,1.1,back=True);T([(.02,.52),(.16,.66),(.29,.80),(.34,.93)],[-.10*k,-.12*k,-.10*k,-.06*k],.9,back=True);T([(.24,.22),(.48,.42),(.72,.64)],[-.06*k,-.12*k,-.12*k],1.1,back=True);T([(.42,.70),(.72,.74)],-.10*k,.9,back=True);T([(.29,.10),(.30,.36)],-.16*k,1.,back=True);T([(.13,.055)],-.25,1.1,back=True)
    # shoulder and arm: heads of the deltoid, biceps, the horseshoe of the triceps, elbow, forearm, tendons at the wrist
    L('upperarm','lowerarm',[(.05,5),(.26,45),(.44,84)],[-.10*k,-.22*k,-.14*k],.9);L('upperarm','lowerarm',[(.10,175),(.30,130),(.44,98)],[-.10*k,-.22*k,-.14*k],.9);L('upperarm','lowerarm',[(.02,60),(.32,80)],-.09*k,.7);L('upperarm','lowerarm',[(.02,110),(.30,95)],-.09*k,.7);L('upperarm','lowerarm',[(.44,65),(.85,58)],[-.20*k,-.12*k],.8);L('upperarm','lowerarm',[(.35,-70),(.88,-62)],-.20*k,.9);L('upperarm','lowerarm',[(.82,0),(.97,0)],[.05,.16*k],.45)
    L('upperarm','lowerarm',[(.46,128),(.64,140),(.76,170)],-.18*k,.8);L('upperarm','lowerarm',[(.52,-140),(.68,-160),(.76,-178)],-.16*k,.8);L('upperarm','lowerarm',[(1.0,178)],.22,1.1)
    L('lowerarm','hand',[(.0,85),(.35,80),(.62,60)],[-.16*k,-.14*k,-.05*k],.7);L('lowerarm','hand',[(.05,20),(.45,15)],-.16*k,.7);L('lowerarm','hand',[(.10,-150),(.75,-150)],-.12*k,.6);L('lowerarm','hand',[(.10,125),(.60,130)],-.10*k,.55);L('lowerarm','hand',[(.55,-14),(.97,-8)],.13*k,.28);L('lowerarm','hand',[(.58,8),(.97,10)],.11*k,.26);L('lowerarm','hand',[(.6,-55),(.97,-50)],.10*k,.3)
    # thigh and knee
    L('thigh','calf',[(.30,22),(.60,24),(.84,28)],[-.10*k,-.17*k,-.12*k],.9);L('thigh','calf',[(.45,-24),(.70,-22),(.86,-18)],[-.08*k,-.18*k,-.14*k],.9);L('thigh','calf',[(.40,86),(.88,80)],-.19*k,.9);L('thigh','calf',[(.66,-70),(.86,-78)],-.16*k,.9);L('thigh','calf',[(.94,-32),(.98,-52)],-.22*k,.8);L('thigh','calf',[(.80,130),(1.0,125)],[.08,.24*k],.5);L('thigh','calf',[(.80,-135),(1.0,-130)],[.08,.24*k],.5);L('thigh','calf',[(.95,0),(1.03,0)],.20,1.5)
    for a in(40,-40): L('thigh','calf',[(.95,a),(1.03,a*.8)],-.16,.7)
    L('calf','foot',[(.03,0),(.13,0)],[.10,.22],.7)
    # calf: two heads, the soleus beside them, the edge of the shin bone, the Achilles tendon, ankles
    L('calf','foot',[(.06,180),(.36,178)],-.17*k,.6);L('calf','foot',[(.40,-178),(.44,-140),(.36,-108)],[-.17*k,-.24*k,-.12*k],.7);L('calf','foot',[(.38,178),(.38,140),(.28,112)],[-.15*k,-.20*k,-.12*k],.7);L('calf','foot',[(.12,100),(.65,96)],-.17*k,.7);L('calf','foot',[(.22,-92),(.70,-88)],-.14*k,.7);L('calf','foot',[(.10,-8),(.80,-14)],[.14,.10],.4);L('calf','foot',[(.15,62),(.60,48)],-.11*k,.6);L('calf','foot',[(.66,180),(.98,180)],[.12*k,.26*k],.6)
    for a in(150,-150): L('calf','foot',[(.70,a),(.98,a)],[-.10*k,-.24*k],.7)
    L('calf','foot',[(.80,10),(1.0,8)],[.04,.18*k],.4)
    return m
