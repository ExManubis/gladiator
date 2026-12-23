# faces.py snap45 json out : seeds whose altered face stays inside what men look like
import sys,re,numpy as np,os
HERE=os.path.dirname(os.path.abspath(__file__)); arg=sys.argv; src=open(os.path.join(HERE,'body.py')).read().split('# ---- another man')[0]
D0=arg[2]; sys.argv=['body.py',arg[1],'x','r',D0]; sys.path.insert(0,HERE); exec(src)
hw=np.clip(w[:,names.index('head')]+w[:,names.index('jaw')]+w[:,names.index('eye_l')]+w[:,names.index('eye_r')],0,1);SV=l['shape_vectors'].astype(float);c_=hw>.99;sm=hw*hw*(3-2*hw)
hb=b[c_];ey=np.mean([b[(R[q][1]==3)&(b[:,2]>11)].mean(0) for q in 'lr'],0)
mid=np.where(c_&(abs(b[:,0])<.6)&(b[:,2]>ey[2]-2))[0]; pr=b[mid]
chin=mid[np.argmin(pr[:,1]+abs(pr[:,2]-(ey[2]-.5))*.6)]; nose=mid[np.argmax(np.where((pr[:,1]<ey[1]+1)&(pr[:,1]>ey[1]-6),pr[:,2],-99))]
top=np.argmax(np.where(c_,b[:,1],-99)); lipy=b[np.unique(F[R['m'][0]])].mean(0)[1]; lips=mid[np.argmin(abs(pr[:,1]-lipy)+abs(pr[:,2]-pr[(abs(pr[:,1]-lipy)<.7),2].max()))]
br=mid[np.argmin(abs(pr[:,1]-ey[1]-1.6)+.5*abs(pr[:,2]-ey[2]))]
near=lambda x,y,z:np.where(c_)[0][np.argmin(np.linalg.norm((hb-[x,y,z])*[.6,1,.7],axis=1))]
gl,gr=[near(sg*9,lipy,2.) for sg in(1,-1)];zl,zr=[near(sg*9,ey[1]-1.5,6) for sg in(1,-1)]
sub=near(0,(b[nose][1]+lipy)/2,20)
print('landmarks',*(b[i].round(1).tolist() for i in(top,br,nose,sub,lips,chin,gl,zl)),flush=True)
def meas(v): e=np.mean([v[(R[q][1]==3)&(b[:,2]>11)].mean(0) for q in 'lr'],0); return np.array([e[1]-v[chin][1],v[top][1]-e[1],v[nose][2]-e[2],e[1]-v[nose][1],v[lips][1]-v[chin][1],v[nose][1]-v[lips][1],v[gl][0]-v[gr][0],v[zl][0]-v[zr][0],v[chin][2]-e[2],v[lips][2]-e[2],v[br][2]-e[2]])
N=['eye-chin','eye-top','nose out','eye-nose','lip-chin','nose-lip','jaw w','cheek w','chin z','lip z','brow z']
m0=meas(b);print('average',dict(zip(N,m0.round(2))));print('scan   ',dict(zip(N,meas(v).round(2))))
lim=np.array([.9,1.3,.55,.5,.6,.45,1.0,.9,.9,.7,.5]); res=[]
for face in(.8,1.,1.2):
  for sd in range(400):
    rng=np.random.default_rng(sd);dI=np.zeros(45);dI[20:40]=rng.normal(0,face,20);dv=np.tensordot(dI,SV[:45],1);dh=dv-dv[c_].mean(0);nv=v+dh*sm[:,None];d=(meas(nv)-m0)/lim;f_=c_&(b[:,2]>5)&(b[:,1]<ey[1]+5);chg=np.linalg.norm(dh[f_],axis=1).mean();res.append(((d**2).mean(),chg,face,sd,meas(nv)))
for a in [x for x in ((5,.9),(21,1.4),(33,1.5),(12,1.2),(3,1.),(4,1.),(8,1.4),(47,1.4))]:
    rng=np.random.default_rng(a[0]);dI=np.zeros(45);dI[20:40]=rng.normal(0,a[1],20);dv=np.tensordot(dI,SV[:45],1);dh=dv-dv[c_].mean(0);print('now',a,'odd',(((meas(v+dh*sm[:,None])-m0)/lim)**2).mean().round(2),'change',np.linalg.norm(dh[f_],axis=1).mean().round(2),meas(v+dh*sm[:,None]).round(1))
res=[r_ for r_ in res if r_[1]>.42];res.sort(key=lambda r_:r_[0])
for r_ in res[:14]: print('best',r_[2:4],'odd',r_[0].round(2),'change',r_[1].round(2),r_[4].round(1))
