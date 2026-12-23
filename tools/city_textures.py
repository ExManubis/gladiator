"""Makes the city textures in assets/city. Run: python3 tools/city_textures.py <folder with Poly Haven maps> <folder with twig maps>
A third argument lists the pictures to write, for example plaster,roof.
Sources (all CC0, Poly Haven): red_plaster_weathered, rough_plaster_broken, clay_roof_tiles_02, plastered_wall, withered_grass, sparse_grass, weathered_brown_planks, grass_path_2 (Diffuse, nor_gl),
pine_tree_01 twig, fir_tree_01 twig, island_tree_01 leaves. Everything else is painted here."""
import numpy as np, os, sys
from PIL import Image, ImageFilter
S=1024; PX,TR=sys.argv[1:3]; ONLY=sys.argv[3].split(',') if len(sys.argv)>3 else None; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets','city'); os.makedirs(OUT,exist_ok=True); rng=np.random.default_rng(96)
def noise(beta=1.0,sx=1.0,sy=1.0,lo=0):
    f=np.fft.fft2(rng.standard_normal((S,S))); y,x=np.meshgrid(np.fft.fftfreq(S)*S*sy,np.fft.fftfreq(S)*S*sx,indexing='ij')
    r=np.sqrt(x*x+y*y); r[0,0]=1; a=r**-beta; a[r<lo]=0; a[0,0]=0; n=np.real(np.fft.ifft2(f*a)); return (n-n.mean())/n.std()
def step(a,b,v): t=np.clip((v-a)/(b-a),0,1); return t*t*(3-2*t)
Y,X=np.meshgrid((np.arange(S)+.5)/S,(np.arange(S)+.5)/S,indexing='ij')
def jpg(name,a,q=84):
    if ONLY is None or name.replace('_n','') in ONLY: Image.fromarray(np.uint8(np.clip(a,0,1)*255)).save(f'{OUT}/{name}.jpg',quality=q)
def nrm(name,h,k):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k
    n=np.stack([-dx,dy,np.ones_like(h)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True); jpg(name+'_n',n*.5+.5,80)
def photo(n): return np.asarray(Image.open(f'{PX}/{n}_Diffuse.jpg').convert('RGB').resize((S,S)),float)/255
def photon(n,name):
    if ONLY is None or name in ONLY: Image.open(f'{PX}/{n}_nor_gl.jpg').convert('RGB').resize((S,S)).save(f'{OUT}/{name}_n.jpg',quality=80)
def tint(c,v): return np.array(c)[None,None,:]*v[...,None]
def mixc(a,b,t): return a*(1-t[...,None])+b*t[...,None]
grain=photo('withered_grass').mean(-1); grain=(grain-grain.mean())/grain.std()          # real mineral grain, reused on brick, tile and lava
# 0 plaster, 4 m: near white, tinted in the shader. Stains and hairline cracks.
p=photo('red_plaster_weathered'); p=p/p.mean((0,1)); g=p.mean(-1,keepdims=True); p=g*.75+p*.25; low=np.asarray(Image.fromarray(np.uint8(np.clip(g[...,0]*110,0,255))).resize((8,8),Image.BOX).resize((S,S),Image.BICUBIC),float)/110; p=p/(low[...,None]*.7+.3)
a=noise(1.5); cr=np.exp(-np.abs(noise(1.3))*70)*step(.4,1.5,noise(1.6)); v=.84+.03*a-.08*cr; c=np.clip(p,0,1.18)*v[...,None]*np.array([1,.985,.955]); jpg('plaster',c,88); nrm('plaster',a*.4+noise(.8)*.10-cr*.4+(p.mean(-1)-1)*3.5,.9)
# 10 old plaster with patches, 5 m, brought to an even brightness so that every wall colour can go over it
p=photo('rough_plaster_broken'); g=p.mean(-1); low=np.asarray(Image.fromarray(np.uint8(g*255)).resize((6,6),Image.BOX).resize((S,S),Image.BICUBIC),float)/255; m=p.mean((0,1)); c=p/m; c=c*.45+(g/g.mean())[...,None]*.55; c=c/(low/low.mean()*.6+.4)[...,None]; jpg('worn',c*.62,88); photon('rough_plaster_broken','worn')
# 1 thin Roman brick, 2.4 m: courses about 5.2 cm, bricks 20 to 40 cm
rows=46; row=np.floor(Y*rows).astype(int); fy=(Y*rows)%1; d=np.full((S,S),9.); idn=np.zeros((S,S)); hue=np.zeros((S,S))
for k in range(rows):
    m=row==k; e=[rng.uniform(0,.1)]
    while e[-1]<1+e[0]-.075: e.append(e[-1]+rng.uniform(.085,.165))
    e=np.array(e[:-1] if e[0]+1-e[-1]<.06 else e); xs=X[m]; dd=np.full(xs.shape,9.)
    for q in e: dd=np.minimum(dd,np.abs(((xs-q+.5)%1)-.5))
    ix=(np.searchsorted(np.sort(e%1),xs)%len(e)); d[m]=dd; idn[m]=rng.uniform(0,1,len(e))[ix]; hue[m]=rng.uniform(0,1,len(e))[ix]
g=noise(.7); face=step(.10,.26,np.minimum(fy,1-fy)+g*.02)*step(.0012,.0035,d+g*.0004)
col=mixc(tint([.66,.45,.35],np.ones((S,S))),tint([.72,.58,.43],np.ones((S,S))),step(.55,1,hue)); col=mixc(col,tint([.54,.36,.30],np.ones((S,S))),step(.8,1,1-hue)*.6)
v=.88+.17*(idn-.5)+.05*noise(1.2)+.05*grain+.03*g; mort=tint([.72,.67,.58],.86+.06*noise(1)+.05*grain); jpg('brick',mixc(mort,col*v[...,None],face)); nrm('brick',face*1.4+idn*.3+grain*.10,1.0)
# 2 flat tiles and half-round cover tiles, 3.6 m x 3.6 m: 8 across, 7 courses; the slope runs down the picture
jit=rng.uniform(-.09,.09,(8,)); u=(X*8)%1; tc=np.floor(X*8).astype(int); half=np.floor(((X*8+.5)%8)).astype(int)
x0=np.abs(u-.5)/.215; cov=x0<1; off=np.where(cov,rng.uniform(-.42,.42,8)[tc],rng.uniform(-.10,.10,8)[half]); Yj=(Y*7+off)%7; w=Yj%1; tr=np.floor(Yj).astype(int)
q1=rng.uniform(0,1,(7,8))[tr,tc]; q2=rng.uniform(0,1,(7,8))[tr,half]; h1=rng.uniform(0,1,(7,8))[tr,half]; h3=rng.uniform(0,1,(7,8))[tr,tc]
wide=.205+.022*w; x=np.abs(u-.5+.012*np.sin(tr*2.1+tc))/wide; cov=x<1; ch=np.sqrt(np.clip(1-x*x,0,1)); hue=np.where(cov,h3,h1); qq=np.where(cov,q1,q2)
rim=step(.86,.94,np.abs(u-.5)*2); ht=np.where(cov,.55+ch*1.0,rim*.45)+w*.45+noise(1.1)*.05
real=photo('clay_roof_tiles_02'); pg=real.mean(-1); pg=np.clip(pg/pg.mean(),.45,1.6); fine=pg/np.clip(np.asarray(Image.fromarray(np.uint8(pg*150)).filter(ImageFilter.GaussianBlur(22)),float)/150,.4,2)
b=mixc(tint([.70,.50,.39],np.ones((S,S))),tint([.74,.59,.46],np.ones((S,S))),step(.4,1,hue)*.9); b=mixc(b,tint([.58,.42,.34],np.ones((S,S))),step(.62,1,1-hue)*.8); b=mixc(b,tint([.69,.43,.31],np.ones((S,S))),step(.8,.95,(hue*7.3)%1)*.5)
li=step(.5,1.7,noise(1.15)+.5*grain); v=(.88+.16*(qq-.5)+.06*noise(1.1)+.07*grain)*(.72+.28*np.clip(fine,.5,1.4)); occ=np.where(cov,.66+.34*ch,.46+.54*step(1,1.7,x)); lap=1-.5*step(.94,.985,w)-.14*step(.10,0,w)
c=b*(v*occ*lap)[...,None]; c=mixc(c,tint([.47,.45,.38],(.85+.2*grain*.4)*occ*lap),li*.5); jpg('roof',c,86); nrm('roof',ht*6,.9)
# 3 timber, 2.4 m, grain along u
c=photo('weathered_brown_planks'); jpg('timber',c*1.25); photon('weathered_brown_planks','timber')
# 4, 5, 9 squared stone
def blocks(rows,cols,joint,jit=.16):
    row=np.floor(Y*rows).astype(int); mask=np.full((S,S),9.); rnd=np.zeros((S,S)); f=(Y*rows)%1; dy=np.minimum(f,1-f)/rows
    for k in range(rows):
        m=row==k; e=np.sort(((np.arange(cols)+.5*(k%2)+rng.uniform(-jit,jit,cols))/cols)%1); xs=X[m]; dd=np.full(xs.shape,9.)
        for q in e: dd=np.minimum(dd,np.abs(((xs-q+.5)%1)-.5))
        mask[m]=dd; rnd[m]=rng.uniform(0,1,cols)[np.searchsorted(e,xs)%cols]
    return step(joint*.35,joint,np.minimum(dy,mask)),rnd
m,i=blocks(8,4,.0022); band=noise(1.1,1.6,.12,2); pores=step(1.5,2.3,noise(.7,1.3,.3,8)+.35*band); v=.86+.09*(i-.5)+.03*band+.025*noise(1.3)+.02*grain-.17*pores
c=tint([.95,.885,.775],v); c*=(.72+.28*m)[...,None]; jpg('ashlar',c); nrm('ashlar',m*1.1-pores*.5+noise(1)*.06+i*.2,1.2)
m,i=blocks(6,3,.0014,.02); w=noise(1.7); ve=np.exp(-np.abs(noise(1.7,.7,1.5)+.6*w)*7)*step(-.3,1.2,noise(1.7)); v=.90+.04*(i-.5)+.02*w-.10*ve; c=tint([.97,.955,.925],v); c*=(.8+.2*m)[...,None]; jpg('marble',c); nrm('marble',m*.8+w*.03,.9)
m,i=blocks(8,5,.004); a=noise(.9); s=step(1.4,2.2,noise(.5)); v=.9+.22*(i-.5)+.08*a+.05*grain-.2*s; c=tint([.62,.52,.40],v); c*=(.55+.45*m)[...,None]; jpg('tuff',c); nrm('tuff',m*1.3+a*.16-s*.3+i*.3,1.3)
# 6 basalt street, 4.8 m: large many-sided blocks, worn smooth, tight joints
n=8; px=(np.arange(n)[None,:]+.5*(np.arange(n)[:,None]%2)+rng.uniform(-.36,.36,(n,n)))/n; py=(np.arange(n)[:,None]+.5+rng.uniform(-.34,.34,(n,n)))/n; P=np.stack([px.ravel()%1,py.ravel()%1],-1); D=[];wx=X+noise(1.6)*.0016; wy=Y+noise(1.6)*.0016
for q in P: dx=np.abs(((wx-q[0]+.5)%1)-.5); dy=np.abs(((wy-q[1]+.5)%1)-.5); D.append(np.hypot(dx,dy))
D=np.array(D); o=np.argsort(D,0)[:2]; f1=np.take_along_axis(D,o[:1],0)[0]; f2=np.take_along_axis(D,o[1:2],0)[0]; e=(f2-f1)
i=rng.uniform(0,1,len(P))[o[0]]; hu=rng.uniform(0,1,len(P))[o[0]]; sx=rng.uniform(-1,1,len(P))[o[0]]; sy=rng.uniform(-1,1,len(P))[o[0]]; face=step(.0025,.0085,e+noise(.8)*.0007); dome=step(0,.045,e)
gx=(((wx-P[o[0],0]+.5)%1)-.5); gy=(((wy-P[o[0],1]+.5)%1)-.5); v=.86+.26*(i-.5)+.06*noise(1.2)+.07*grain+.10*dome; c=mixc(tint([.37,.365,.36],v),tint([.41,.385,.35],v),hu)
dirt=tint([.47,.42,.34],.75+.08*noise(1)+.07*grain); c=mixc(dirt*.72,c,face); dust=step(.2,1.8,noise(1.5))*.35; c=mixc(c,dirt*1.15,dust); jpg('basalt',c); nrm('basalt',face*1.3+dome*2.2+(gx*sx+gy*sy)*16+noise(1.1)*.10+grain*.05,.95)
# 7 trodden earth, 8 dry grass
c=photo('withered_grass')*.6+photo('grass_path_2')*.4; jpg('earth',c*1.02*np.array([1.02,.99,.93])); photon('withered_grass','earth')
c=photo('sparse_grass'); g=c.mean(-1); g=g/g.mean(); c=mixc(tint([.36,.37,.20],g**1.3),np.clip(c*1.5,0,1),np.full((S,S),.22)); c=mixc(c,photo('withered_grass')*np.array([.80,.80,.60]),step(-.6,1.2,noise(1.5))*.6); jpg('grass',c); photon('sparse_grass','grass')
# leaf cards: stone pine (two), cypress, laurel, on one 1024 sheet
def cut(n,box,a='alpha'):
    k={'pine':('pine_tree_01_twig_diff.jpg','pine_tree_01_twig_alpha.png'),'fir':('fir_tree_01_twig_diff.jpg','fir_tree_01_twig_alpha.png'),'leaf':('island_tree_01_leaves_diff.jpg','island_tree_01_leaves_alpha.png')}[n]
    d=Image.open(f'{TR}/{k[0]}').convert('RGB'); s=d.size[0]/400; b=tuple(int(v*s) for v in box); al=Image.open(f'{TR}/{k[1]}').convert('L').resize(d.size); d.putalpha(al); return d.crop(b)
def paste(W,t,cx,cy,size,ang,gain):
    k=size/max(t.size); q=t.resize((max(1,int(t.size[0]*k)),max(1,int(t.size[1]*k))),Image.LANCZOS); a=np.asarray(q,float).copy(); a[...,:3]=np.clip(a[...,:3]*np.array(gain),0,255); a[...,3]=np.clip(a[...,3]*1.3,0,255); q=Image.fromarray(np.uint8(a)).rotate(ang,expand=True,resample=Image.BICUBIC); W.alpha_composite(q,(int(cx-q.size[0]/2),int(cy-q.size[1]/2)))
pine=cut('pine',(16,14,88,180)); firs=[cut('fir',b) for b in [(77,15,172,125),(262,15,376,148),(125,160,255,310),(255,183,382,332)]]; lv=[cut('leaf',b) for b in [(6,8,60,160),(66,8,134,158),(142,8,196,146),(206,10,262,146),(86,230,150,396)]]
sheet=Image.new('RGBA',(1024,1024),(0,0,0,0))
for t in range(2):
    W=Image.new('RGBA',(512,512),(0,0,0,0))
    for L in range(3):
        for j in range(16 if L<2 else 9):
            a=rng.uniform(0,360); r=rng.uniform(60,165)*(1-.25*L); s=.62+.26*L; g=rng.uniform(.85,1.15)*s; paste(W,pine,256+r*np.sin(np.radians(a)),256-r*np.cos(np.radians(a)),rng.uniform(120,175),-a+rng.uniform(-25,25),(1.25*g,1.45*g,.85*g))
    sheet.paste(W,(512*t,0))
W=Image.new('RGBA',(512,512),(0,0,0,0))
for j in range(120): yy=rng.uniform(90,440); hw=165*(1-.35*abs(yy-260)/260); g=rng.uniform(.5,.95)*(1.0 if j>50 else .6); paste(W,firs[rng.integers(4)],256+rng.uniform(-hw,hw),yy,rng.uniform(95,135),rng.uniform(-26,26),(.80*g,.98*g,.66*g))
sheet.paste(W,(0,512)); W=Image.new('RGBA',(512,512),(0,0,0,0))
for j in range(210): a=rng.uniform(0,360); r=np.sqrt(rng.uniform(0,1))*195; g=rng.uniform(.55,1.05)*(.55+.45*j/210); paste(W,lv[rng.integers(5)],256+r*np.cos(np.radians(a)),256+r*np.sin(np.radians(a)),rng.uniform(58,84),rng.uniform(0,360),(.62*g,1.0*g,.85*g))
sheet.paste(W,(512,512)); a=np.asarray(sheet,float)/255; al=a[...,3]; c=a[...,:3]*al[...,None]; w=al.copy()
for k in (2,4,8,16,40): # bleed the colour outwards so that small mipmaps do not go dark
    bc=np.stack([np.asarray(Image.fromarray(np.uint8(np.clip(c[...,z],0,1)*255)).filter(ImageFilter.GaussianBlur(k)),float)/255 for z in range(3)],-1); bw=np.asarray(Image.fromarray(np.uint8(np.clip(w,0,1)*255)).filter(ImageFilter.GaussianBlur(k)),float)/255
    f=(1-w)[...,None]; c=c+f*bc; w=np.minimum(1,w+(1-w)*bw)
jpg('leaves',c/np.maximum(w,.02)[...,None],86); jpg('leaves_a',al,80)
