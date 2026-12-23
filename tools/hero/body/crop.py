# crop.py prefix out_prefix : the scalp that the cleaning step filled under the swimming cap gets close-cropped curly hair
import sys,numpy as np,cv2
p,o=sys.argv[1:3];rd=lambda q:cv2.imread(q+'.png').astype(np.float32)/255;c,n,m=rd(p+'_c'),rd(p+'_n'),rd(p+'_m');cap=np.load(p+'.npz')['cap'].astype(np.float32);S=len(c);rng=np.random.default_rng(2)
N=lambda s:(lambda a:a/a.std())(cv2.GaussianBlur(rng.normal(size=(S,S)).astype(np.float32),(0,0),s));curl=N(3.2)*.7+N(1.4)*.5+N(8)*.35;edge=cv2.GaussianBlur(cap,(0,0),S*.004);a=np.clip((edge-.42+curl*.09)/.22,0,1)[...,None]
col=np.array([.010,.013,.018],np.float32)*np.clip(1+curl*.45,.25,3)[...,None];lin=c**2.2*(1-a)+col*a;c=lin**(1/2.2);h=curl;gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=3)/8;gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=3)/8;nn=n[...,::-1]*2-1;nn[...,0]-=gx*1.3*a[...,0];nn[...,1]+=gy*1.3*a[...,0];nn/=np.linalg.norm(nn,axis=2,keepdims=True)
m[...,0]=np.minimum(m[...,0],.7)*(1-a[...,0])+a[...,0];m[...,1]=m[...,1]*(1-a[...,0])+.85*a[...,0];m[...,2]*=1-a[...,0]*np.clip(.35-curl*.2,0,.7)
w=lambda k,x,q:cv2.imwrite(f'{o}_{k}.webp',np.clip(x*255+.5,0,255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,q]);w('c',c,90);w('n',nn[...,::-1]*.5+.5,92);w('m',cv2.resize(m,(2048,2048),interpolation=cv2.INTER_AREA),85)
