# finish.py name in_dir out_dir body.bin.z : last work on a skin map, by the place on the body. Takes off the smudges that the light of the scan left, then adds what a man who lives
# and trains outdoors has: tan on face, neck, shoulders and forearms, pale hips, red knees and elbows, veins on forearms, hands, calves and feet, body hair, and old scars.
import sys,json,zlib,struct,numpy as np,cv2
from embreex import rtcore_scene as rs;from embreex.mesh_construction import TriangleMesh
name,I,O,bz=sys.argv[1:5];rd=lambda k:cv2.imread(f'{I}/skin_{name}_{k}.webp').astype(np.float32)/255;c,n,m=rd('c'),rd('n'),rd('m');S=len(c);blur=lambda a,s:cv2.GaussianBlur(a,(0,0),s);st=lambda a,b,x:(lambda q:q*q*(3-2*q))(np.clip((x-a)/(b-a),0,1))
r=zlib.decompress(open(bz,'rb').read());k=struct.unpack('<I',r[:4])[0];H=json.loads(r[4:4+k]);D=r[4+k:]
def get(q):
    a=H['arrays'][q];x=np.frombuffer(D,dtype=a['t'],count=a['n']*a['c'],offset=a['at']).reshape(a['c'],a['n']);return (np.cumsum(x.astype(np.int64),1).astype(a['t']) if a['d'] else x).T
P,uv,F=get('pos')*H['scale']/32767,get('uv')/65535,get('index').reshape(-1,3).astype(np.int32);Nv=get('nor')/127.;B=H['bones'];J=np.array(H['joint']);bw,sh=get('bone'),get('share')/255.
R=1024;sc=rs.EmbreeScene();TriangleMesh(sc,np.c_[uv,0*uv[:,:1]].astype('f4'),F);g=(np.arange(R)+.5)/R;U,V=np.meshgrid(g,g);o=np.stack([U,V,U*0+1],-1).reshape(-1,3).astype('f4');q=sc.run(o,np.tile(np.array([[0,0,-1.]],'f4'),(len(o),1)),output=1);t=q['primID'].astype(int);ok=t>=0;w1,w2=q['u'][:,None],q['v'][:,None];W3=(1-w1-w2,w1,w2)
f=F[np.maximum(t,0)];lay=lambda a:(sum(W3[i]*a[f[:,i]] for i in range(3))*ok[:,None]).reshape(R,R,-1).astype(np.float32);reg=lambda *n_:lay(((np.isin(bw,[i for i,b in enumerate(B) if any(b.startswith(z) for z in n_)])*sh).sum(1))[:,None])[...,0];okm=ok.reshape(R,R).astype(np.float32)
def fill(a): # carry the values over the gaps between the islands
    a=a.reshape(R,R,-1);s=blur(a*okm[...,None],6).reshape(a.shape);w=blur(okm,6)[...,None];return np.where(okm[...,None]>0,a,s/np.maximum(w,1e-4))
X=fill(lay(P));NN=fill(lay(Nv));head=fill(reg('head','jaw','eye'))[...,0];neck=fill(reg('neck'))[...,0];fore=fill(reg('lowerarm'))[...,0];hand=fill(reg('hand','thumb','index','middle','ring','pinky'))[...,0];upper=fill(reg('upperarm','clavicle'))[...,0];calf=fill(reg('calf'))[...,0];foot=fill(reg('foot','ball'))[...,0];thigh=fill(reg('thigh'))[...,0];trunk=np.clip(1-head-neck-fore-hand-upper-calf-foot-thigh,0,1)
up=lambda a:cv2.resize(a,(S,S),interpolation=cv2.INTER_LINEAR);jo=lambda b:J[B.index(b)];near=lambda p,s:np.exp(-(np.linalg.norm(X-p,axis=2)/s)**2)
# ---- smudges: the slow part of the darkness goes back to the mean of the body, the deep spots are lifted; nipples stay
lin=c**2.2
# black specks between the fingers, where two pieces of the scan did not meet, take the colour round them
hq=up(hand);l_=lin.mean(2);lm=blur(l_,14);gapm=((l_<.38*lm)&(hq>.4)).astype(np.float32);gapm=cv2.dilate(gapm,np.ones((9,9),np.uint8));w_=1-gapm;lin=np.where(gapm[...,None]>0,blur(lin*w_[...,None],12)/np.maximum(blur(w_,12),1e-3)[...,None],lin).astype(np.float32);L=lin.mean(2)+1e-4;body=up(np.clip(1-head*1.3,0,1)*np.clip(1-neck*.5,0,1));nip=np.zeros((R,R),np.float32);ch=(trunk>.5)&(NN[...,2]>.5)
sm=blur(np.log(L),S*.012);big=blur(np.log(L),S*.05);hands=up(hand);mean=np.average(sm,weights=body*(1-hands)+1e-6);keep=np.zeros((S,S),np.float32)
for cx,cy in((.2107,.3945),(.2965,.3920)): keep=np.maximum(keep,np.exp(-(np.hypot(*(np.meshgrid(np.arange(S)/S,np.arange(S)/S)[i]-(cx,cy)[i] for i in(0,1)))/.0085)**4).astype(np.float32))
s1=blur(np.log(L),S*.0022);mid=s1-sm;dk=lambda x,a,b:np.where(x<0,x*a,x*b);want=mean+(big-mean)*.22+dk(sm-big,.14,.3)+dk(mid,.32,.6);fine=np.log(L)-s1;fine=np.where(fine<-.18,-.18+(fine+.18)*.4,fine);new=want+fine;fine=np.where(fine<0,fine*(1-.55*hands),fine);a_=body*(1-keep);k_=np.exp((new-np.log(L))*a_);chroma=lin/L[...,None];cm=np.stack([blur(chroma[...,i],S*.03) for i in range(3)],2);lin=(chroma+(cm-chroma)*(.8*a_*(1-.45*hands))[...,None])*(L*k_)[...,None]
# ---- tan and blood
rng=np.random.default_rng({'m1':1,'r1':2,'y1':3}.get(name,4));noise=lambda s:(lambda a:a/a.std())(blur(rng.normal(size=(R,R)).astype(np.float32),s));top=st(.1,.8,NN[...,1]);sun=np.clip(.55*fore+.45*hand+.35*neck+upper*(.15+.5*top)+trunk*top*.7+calf*.2+foot*.2,0,1);hip=jo('thigh_l')[1];pale=(trunk+thigh)*st(.20,.06,np.abs(X[...,1]-hip+.02));dark=(m1:=name=='m1') and .5 or 1.
tan=np.exp(-(.30*sun*dark)[...,None]*np.array([1.25,1.05,.65],np.float32))*np.exp((.26*pale*dark)[...,None]*np.array([1.1,.95,.6],np.float32)) # b,g,r
red=sum(near(jo(f'calf_{q}')+[0,0,.05],.055)+near(jo(f'lowerarm_{q}')+[0,0,-.04],.045) for q in'lr')+.6*hand*st(.0,1.,noise(5))+.35*trunk*top;red=np.clip(red,0,1);tan=tan*np.exp(-(red*.20)[...,None]*np.array([1.,1.1,.15],np.float32));tan=tan*np.exp(.045*noise(14)+.03*noise(5))[...,None];lin=lin*up(tan.astype(np.float32))
frk=up(np.clip(upper*top+trunk*top*.8+fore*.35,0,1).astype(np.float32));sp=blur((rng.random((S,S))>.99988).astype(np.float32),2.4);sp=np.clip(sp*22,0,1);lin=lin*np.exp(-(sp*frk*.38)[...,None]*np.array([1.3,1.,.6],np.float32))
h=np.zeros((S,S),np.float32)
# ---- muscle and tendon (muscle.py): the edges that the mesh is too coarse for. Heights in texels, so that the slopes come out true; furrows get a little less light. Of colour they lose next to nothing: at .24 the muscles looked drawn on with a brown pencil
import muscle;man=muscle.sharp(muscle.Man(P.astype(float)*100,F,J*100,B),dict(m1=.95,r1=1.15,y1=1.05)[name]);ok_=(okm>0)&(head<.6);rel=np.zeros((R,R),np.float32);rel[ok_]=man(X[ok_].astype(float)*100,NN[ok_].astype(float))*np.clip(1-head[ok_]*1.6,0,1);rel=fill(rel)[...,0].astype(np.float32);rel=blur(rel,.8)
tx=np.median(np.linalg.norm(cv2.Sobel(X.astype(np.float32),cv2.CV_32F,1,0,ksize=3)[okm>0]/8,axis=1))*R/S;h+=up(rel)/100/tx*.9;fur=np.clip(-up(rel)/.22,0,1);lin=lin*np.exp(-(fur*.07)[...,None]*np.array([1.2,1.05,.7],np.float32));fo=cv2.resize(fur,(m.shape[1],m.shape[0]),interpolation=cv2.INTER_AREA);m[...,2]*=1-.34*fo;m[...,1]=np.clip(m[...,1]-.05*fo+.03*np.clip(cv2.resize(up(rel),(m.shape[1],m.shape[0]))/.2,0,1),0,1);print('relief',rel.min().round(2),rel.max().round(2),'cm, texel',round(float(tx)*1000,2),'mm')
# ---- veins: lines where a slow noise is nought, long along the limb
def along(z,b0,b1): d=jo(b1)-jo(b0);d/=np.linalg.norm(d);y=(X-jo(b0))@d;p=X-jo(b0)-y[...,None]*d;return y,p
def smooth3(Q,sd): # value noise in space, two octaves
    r_=np.random.default_rng(sd);G=r_.normal(size=(34,34,34)).astype(np.float32)
    def one(Q): i=np.floor(Q).astype(int);f_=Q-i;f_=f_*f_*(3-2*f_);o=0
    def val(Q):
        i=np.floor(Q).astype(int);f_=Q-i;f_=f_*f_*(3-2*f_);o=0
        for a in(0,1):
            for b in(0,1):
                for e in(0,1): o=o+G[(i[...,0]+a)%34,(i[...,1]+b)%34,(i[...,2]+e)%34]*(f_[...,0] if a else 1-f_[...,0])*(f_[...,1] if b else 1-f_[...,1])*(f_[...,2] if e else 1-f_[...,2])
        return o
    return val(Q)+.35*val(Q*2.1+7)
Z=S//2;upz=lambda a:cv2.resize(a.astype(np.float32),(Z,Z),interpolation=cv2.INTER_LINEAR);vein=np.zeros((Z,Z),np.float32);Xs=upz(X)
for q in'lr':
    for a,b,rg,sx,sy,s_ in((f'lowerarm_{q}',f'hand_{q}',fore,38,11,1.),(f'hand_{q}',f'middle_01_{q}',hand,60,22,.9),(f'calf_{q}',f'foot_{q}',calf,24,7,.55),(f'foot_{q}',f'ball_{q}',foot,48,20,.9),(f'upperarm_{q}',f'lowerarm_{q}',upper,24,6,.45)):
        mk=upz(rg*(np.sign(X[...,0])==np.sign(jo(a)[0])));on=mk>.03;x_=Xs[on];d=jo(b)-jo(a);d/=np.linalg.norm(d);y=(x_-jo(a))@d;Q=(x_-jo(a)-y[:,None]*d)*sx+(y*sy)[:,None]*np.array([.5,.7,.6]);v_=np.zeros((Z,Z),np.float32);v_[on]=smooth3(Q.astype(np.float32),11);am=np.zeros((Z,Z),np.float32);am[on]=np.clip(smooth3((x_*14).astype(np.float32),5)*.7+.5,0,1)
        gx=cv2.Sobel(v_,cv2.CV_32F,1,0)/8;gy=cv2.Sobel(v_,cv2.CV_32F,0,1)/8;dist=np.abs(v_)/np.maximum(np.hypot(gx,gy),6e-3);vein=np.maximum(vein,np.exp(-(dist/3.2)**2)*mk*s_*am*st(.35,.1,np.abs(v_)))
vein=up(blur(vein,1.))
h+=vein*1.9;lin=lin*np.exp(-(vein*.20)[...,None]*np.array([.35,.75,1.],np.float32)*(1 if not m1 else .5))
# ---- hair of the body: short strokes, down the limb
front=st(.2,.8,NN[...,2]);dens=np.clip(.75*fore*st(-.3,.5,noise(9)+.4)+.9*calf*st(-.4,.4,noise(9)+.4)+.4*thigh*(1-pale)+trunk*front*(.55*np.exp(-(X[...,0]/.10)**2)*st(jo('spine_02')[1],jo('spine_04')[1],X[...,1])+.6*np.exp(-(X[...,0]/.022)**2))+.12*hand*st(.2,.9,noise(6)),0,1)*(.55 if name=='m1' else 1)
gu=np.zeros((R,R,2),np.float32);down=np.where((fore+hand+upper)[...,None]>.5,np.sign(X[...,:1])*np.array([.75,-.6,0]),np.array([0,-1.,0]));dx=cv2.Sobel(X.astype(np.float32),cv2.CV_32F,1,0,ksize=3);dy=cv2.Sobel(X.astype(np.float32),cv2.CV_32F,0,1,ksize=3);gu=np.stack([(dx*down).sum(2),(dy*down).sum(2)],2);gu=np.stack([blur(gu[...,i],4) for i in(0,1)],2);gu/=np.linalg.norm(gu,axis=2,keepdims=True)+1e-9
im=np.zeros((S*1,S*1),np.uint8);N_=70000;p=rng.random((N_*6,2));z=(p*R).astype(int);go=rng.random(len(p))<dens[z[:,1],z[:,0]]*okm[z[:,1],z[:,0]];p,z=p[go][:N_],z[go][:N_];print('hairs',len(p),'texel',round(float(np.median(np.linalg.norm(dx[okm>0]/8,axis=1)))*R/S*1000,2),'mm')
for (x_,y_),(i,j) in zip(p*S,z):
    d=gu[j,i];a=np.arctan2(d[1],d[0])+rng.normal()*.38;l=rng.uniform(9,24);k2=rng.normal()*.5;pts=[(x_,y_)]
    for s_ in range(3): x_+=np.cos(a)*l/3;y_+=np.sin(a)*l/3;a+=k2/3;pts.append((x_,y_))
    cv2.polylines(im,[np.round(np.array(pts)*8).astype(np.int32)],False,int(rng.uniform(90,230)),1,cv2.LINE_AA,3)
ha=im.astype(np.float32)/255;hc=np.array([.012,.018,.032],np.float32);lin=lin*(1-(ha*.47)[...,None])+hc*(ha*.47)[...,None];h+=ha*.35
# ---- old scars: pale, a little raised
sc_=np.zeros((S,S),np.uint8);zz=np.argwhere((trunk+upper+fore+thigh>.8)&(okm>0))
for _ in range(34):
    j,i=zz[rng.integers(len(zz))];a=rng.uniform(0,6.3);l=rng.uniform(30,150);p0=np.array([i,j])*S/R;q1=p0+np.array([np.cos(a),np.sin(a)])*l;mid=(p0+q1)/2+rng.normal(size=2)*l*.08;cv2.polylines(sc_,[np.round(np.array([p0,mid,q1])*8).astype(np.int32)],False,int(rng.uniform(110,240)),int(rng.integers(2,5)),cv2.LINE_AA,3)
sa=blur(sc_.astype(np.float32)/255,1.3);lin=lin*(1-sa[...,None]*.45)+(lin*1.35+np.array([.05,.05,.07],np.float32))*sa[...,None]*.45;h+=sa*.8
# the hair of the two joined heads broke off in a straight line at the nape, with pale tufts and dots on the neck above it. There the neck is made anew from the clean skin beside it, and the hair ends in single strands
if not m1:
    u_,v__=np.meshgrid((np.arange(S)+.5)/S,(np.arange(S)+.5)/S);e_=np.minimum(u_,.5-u_);rg=(u_<.5)&(v__>.57)&(v__<.72);str_=cv2.GaussianBlur(rng.normal(size=(S,S)).astype(np.float32),(0,0),1.3,sigmaY=26);str_/=str_.std();line=.679+.35*np.clip(e_-.035,0,1)+.0035*up(noise(5))+.0042*str_
    zone=rg&(e_<.074);bad=(zone*st(line+.0025,line-.0025,v__)*st(.074,.062,e_)*st(.578,.592,v__)).astype(np.float32) # 1: skin again
    hairy=cv2.dilate(((cv2.resize(m[...,0],(S,S))>.7)&(up(head)>.2)).astype(np.uint8),np.ones((25,25),np.uint8))>0;dirt=(zone|(rg&hairy)|((v__>.66)&(e_<.12)&(u_<.5)));good=((~dirt)&(up(okm)>.9)).astype(np.float32);sg=S*.012
    fillc=lambda a,s_:(blur(a*good[...,None],s_)+1e-4*blur(a*good[...,None],s_*4))/(blur(good,s_)+1e-4*blur(good,s_*4)+1e-9)[...,None];low=blur(fillc(lin,sg),sg*1.3);sw=lin[int(.60*S):int(.69*S),int(.075*S):int(.125*S)];sw=np.clip(sw/blur(sw,9),.8,1.2);tile_=np.concatenate([np.concatenate([sw,sw[:,::-1]],1),np.concatenate([sw[::-1],sw[::-1,::-1]],1)],0)
    yy,xx=np.mgrid[0:S,0:S];grain=tile_[yy%tile_.shape[0],xx%tile_.shape[1]];lin=lin*(1-bad[...,None])+(low*grain)*bad[...,None];tn=st(.585,.612,v__)*st(.17,.10,e_)*(u_<.5)*st(.72,.70,v__)*np.maximum(np.clip(1-cv2.resize(m[...,0],(S,S))*1.3,0,1),bad)*.30;lin=lin*np.exp(-tn[...,None]*np.array([1.25,1.1,.8],np.float32)) # the nape is as brown as the back below it
    n=n*(1-bad[...,None])+np.array([1.,.5,.5],np.float32)*bad[...,None];h=h*(1-bad);k2=m.shape[0];b2=cv2.resize(bad,(k2,k2),interpolation=cv2.INTER_AREA)[...,None];g2=cv2.resize(good,(k2,k2),interpolation=cv2.INTER_AREA);ml=(blur(m*g2[...,None],k2*.012)+1e-4*blur(m*g2[...,None],k2*.05))/(blur(g2,k2*.012)+1e-4*blur(g2,k2*.05)+1e-9)[...,None];m=m*(1-b2)+ml*b2
# ---- write: the new heights go into the normals
gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=3)/8;gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=3)/8;v=n[...,::-1]*2-1;v[...,0]-=gx*1.1;v[...,1]+=gy*1.1;v/=np.linalg.norm(v,axis=2,keepdims=True);ms=cv2.resize(sa*.12+ha*.10,(m.shape[1],m.shape[0]),interpolation=cv2.INTER_AREA);m[...,1]=np.clip(m[...,1]+ms-cv2.resize(vein,(m.shape[1],m.shape[0]))*.02,0,1)
# the maps of hidden parts and slow surfaces need no 4096: NS gives the size of the normals
NS=int(sys.argv[5]) if len(sys.argv)>5 else S;w=lambda k,x,q:cv2.imwrite(f'{O}/skin_{name}_{k}.webp',np.clip(x*255+.5,0,255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,q]);w('c',np.clip(lin,0,1)**(1/2.2),90);vv=v[...,::-1]*.5+.5;w('n',vv if NS==S else cv2.resize(vv,(NS,NS),interpolation=cv2.INTER_AREA),92);w('m',m,85)
