# Fine shape of one strip of awning: cloth tied to two ropes every 1.5 m, settled under its own weight, turned into a repeating normal picture.
import sys;sys.path.insert(0,'.');from sim import *
from scipy import ndimage
from PIL import Image
W,L,T=2.0,7.5,1.5;out=[]
class E(Field): pass
f=Field(lo=(-1.3,-.9,-.3),hi=(1.3,.5,8));f.d[:]=.4
for sd in(1,2):
    nu,nv=72,251;r=np.random.default_rng(sd);u=np.linspace(0,1,nu);v=np.linspace(0,L,nv);U,Vv=np.meshgrid(u,v,indexing='ij');n=ndimage.gaussian_filter(r.normal(size=(nu,nv)),(5,9));n/=n.std();s=.13*W*4*U*(1-U);P=np.stack([(U-.5)*W,-s+.02*n*4*U*(1-U),Vv],-1)
    du=np.full((nu-1,nv),W/(nu-1)*1.05);dv=np.full((nu,nv-1),L/(nv-1)*1.022);sag=.05*(1-np.cos(2*np.pi*v/T))/2;P[0,:,1]-=sag;P[-1,:,1]-=sag;per=int(round(T/(L/(nv-1))));pins=[i*nv+j for i in(0,nu-1) for j in range(nv) if j%per<2 or j in(0,nv-1)]+[i*nv+j for i in range(nu) for j in(0,nv-1)]
    Q=settle(P,nu,nv,f,pins,False,(du,dv),steps=420,iters=20,bend=.10,selfd=0,floor=-5,name='linen').reshape(nu,nv,3);out.append(Q[...,1])
    print('sag',Q[nu//2,:,1].min(),Q[nu//2,:,1].max())
pic=[];H=[]
for h in out:
    k=int(1.5/(L/250));m=h.mean(1,keepdims=True);h=h-ndimage.gaussian_filter1d(m,2,axis=0) ;a=h[:,:251-1-k].copy();w=np.linspace(0,1,k);w=w*w*(3-2*w);b=h[:,250-k:250];a[:,:k]=a[:,:k]*w+b*(1-w);H.append(a)
A=np.concatenate(H,0)  # two strips side by side, 4 m x 6 m
A=ndimage.zoom(A,(512/A.shape[0],1024/A.shape[1]),order=3,mode='nearest');A=ndimage.gaussian_filter(A,1.2,mode=('nearest','wrap'))
r=np.random.default_rng(9);cr=np.zeros((512,1024))
for k,(a,b,am) in enumerate(((5,16,.0022),(9,4,.0016),(3,6,.0010),(18,30,.006))): # creases left by folding and handling
    g=ndimage.gaussian_filter(r.normal(size=(512,1024)),(a,b),mode='wrap');g/=g.std();cr+=-am*np.minimum(abs(g),1.2)
A=A+cr
# sewn seams across the strip every 1.5 m of cloth, hem along both sides
y=np.arange(1024)/1024*6;x=(np.arange(512)%256)/256*2
seam=sum(np.exp(-((y-.75-1.5*i)/.012)**2) for i in range(4));seam2=sum(np.exp(-((y-.785-1.5*i)/.006)**2) for i in range(4));hem=np.exp(-((x-.07)/.01)**2)+np.exp(-((x-1.93)/.01)**2)
A=A+.004*seam[None]-.002*seam2[None]+.004*hem[:,None];gx=np.gradient(A,4/512,axis=0);gy=(np.roll(A,-1,1)-np.roll(A,1,1))/(2*6/1024)
print('slopes',gx.std(),gy.std());N=np.stack([-gx,-gy,np.ones_like(gx)],-1);N/=np.linalg.norm(N,axis=-1)[...,None]
thick=(1*((abs(y-.77-1.5*np.round((y-.77)/1.5))<.03))[None]|(((x<.07)|(x>1.93))[:,None])).astype(float);thick=ndimage.gaussian_filter(thick,.7)
r=np.random.default_rng(4);wv=ndimage.gaussian_filter(r.normal(size=(512,1024)),(.6,14),mode='wrap');wv2=ndimage.gaussian_filter(r.normal(size=(512,1024)),(14,.6),mode='wrap');st=ndimage.gaussian_filter(r.normal(size=(512,1024)),(40,60),mode='wrap');q=lambda a:a/a.std()
B=np.clip(.80+.022*q(wv)+.022*q(wv2)+.035*q(st),0,1)
im=lambda a:Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8).transpose(1,0,2)[::-1])
d=sys.argv[1]+'/';im(N*.5+.5).save(d+'linen_n.jpg',quality=88,subsampling=0);im(np.stack([B,thick,np.clip(.5+A*4,0,1)],-1)).save(d+'linen_m.jpg',quality=88,subsampling=0)
sh=np.clip(N@np.array([-.5,.3,.8]),0,1);Image.fromarray((sh.T[::-1]*255).astype(np.uint8)).save('linen.png')
