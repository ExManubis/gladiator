# compose.py body_prefix head_prefix out_prefix '{json}' : the head of one scan on the body of another, both in one tone. Same layout, so it is done in the picture.
# tan: r,g,b factors on the head's own skin. hair: colour (linear) or null to keep it. young: 0..1, takes back creases. k: how much of the body's own light and dark stays
import sys,json,numpy as np,cv2
b,h,o,q=sys.argv[1],sys.argv[2],sys.argv[3],json.loads(sys.argv[4]);rd=lambda p:cv2.imread(p+'.png')[...,::-1].astype(np.float32)/255;blur=lambda a,s:cv2.GaussianBlur(a,(0,0),s)
B,H=rd(b+'_c')**2.2,rd(h+'_c')**2.2;z=np.load(h+'.npz');S=len(B);hw=z['head'].astype(np.float32);ok=z['ok']&(hw>.05);ok=cv2.morphologyEx(ok.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((25,25),np.uint8));inside=np.zeros((S,S),bool);inside[int(S*.5):,:int(S*.503)]=1
v0=(np.arange(S)/S)[:,None]
# holes inside the head are already filled; only the edge at the collar counts
edge=((hw<.05)|((~z['ok'])&(hw<.75)))&inside;edge[int(S*.645):]=0;edge=cv2.morphologyEx(edge.astype(np.uint8),cv2.MORPH_OPEN,np.ones((5,5),np.uint8));d=cv2.distanceTransform((1-edge).astype(np.uint8),cv2.DIST_L2,5);a=np.clip((d-30)/(S*.03),0,1)*inside*((hw>.05)|(v0>.6));a=blur(a.astype(np.float32),9)[...,None];a=a*a*(3-2*a);a=np.where((v0[...,None]>.66)&inside[...,None],1,a)
u,v=np.meshgrid(np.arange(S)/S,np.arange(S)/S);sat=(H.max(2)-H.min(2))/np.maximum(H.max(2),.004)
hair=blur(((sat<.62)).astype(np.float32),6);out_face=1-np.clip(1-np.maximum(np.abs(u-.25)/.185,np.abs(v-.755)/.18)*1.0,0,1)*0;face=np.maximum(((u-.25)/.155)**2+((v-.76)/.175)**2,0);hair*=np.clip((face-.92)/.12,0,1)*(v>.55)*inside;hc=(hair>.5).astype(np.uint8);nn_,lab,st,_=cv2.connectedComponentsWithStats(hc);big=np.isin(lab,np.where(st[:,4]>S*S*.004)[0])&(hc>0);hair=blur(big.astype(np.float32),S*.0016);hair=np.clip((hair-.1)/.8,0,1)[...,None]
yg=q.get('young',0);lo=blur(H,S*.004);H=np.where(hair>.5,H,lo*(H/np.maximum(lo,1e-3))**(1-.35*yg));lo2=blur(H,S*.018);H=H*(1-hair)*1.0*((lo2/np.maximum(H,1e-3))**(0*yg))+H*hair if yg==0 else H
H=H*(np.array(q.get('tan',[1,1,1]),np.float32)*(1-hair)+hair)
if q.get('hair'): L=H.mean(2,keepdims=True);m=(L*hair).sum()/hair.sum();H=H*(1-hair)+np.array(q['hair'],np.float32)*np.clip(L/m,.15,2.6)**1.15*hair
band=(a[...,0]>.4)&(a[...,0]<.98)&(hair[...,0]<.05);T=np.exp(np.log(H[band]+1e-3).mean(0));sk=(B.mean(2)>.02);sk[int(S*.5):,:int(S*.5)]=0;mu=np.exp(np.log(B[sk]+1e-3).mean(0));print('body',mu,'->',T)
k=q.get('k',.55);r=(B+1e-3)/mu;l=r.mean(2,keepdims=True);C=T*np.clip(l,.05,4)**k*np.clip(r/l,.4,2.5)**(k*.8);out=C*(1-a)+H*a
sv=lambda n,x:cv2.imwrite(f'{o}_{n}.webp',np.clip(x[...,::-1]*255+.5,0,255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,dict(c=90,n=92,m=85)[n]])
sv('c',np.clip(out,0,1)**(1/2.2))
def n3(p): x=rd(p+'_n')*2-1;return x
NB,NH=n3(b),n3(h);NH[...,:2]*=(1-.4*yg*(1-hair));NN=NB*(1-a)+NH*a;NN/=np.linalg.norm(NN,axis=2,keepdims=True);sv('n',NN*.5+.5)
m=rd(b+'_m')*(1-a)+rd(h+'_m')*a;m[...,1]=m[...,1]*(1-hair[...,0])+.8*hair[...,0];m[...,2]=np.minimum(m[...,2],.7)*(1-hair[...,0])+hair[...,0];sv('m',cv2.resize(m,(2048,2048),interpolation=cv2.INTER_AREA))
cv2.imwrite('/tmp/c/comp.png',np.hstack([cv2.resize((np.clip(x,0,1)**(1/2.2)*255)[...,::-1],(700,700),interpolation=cv2.INTER_AREA) for x in(out,np.repeat(hair,3,2),np.repeat(a,3,2))]))
