# Packs all figures into one file of shapes and two sets of pictures.
import pickle,json,numpy as np,sys
from PIL import Image
NAMES=['toga1','toga2','palla','ceres','minerva','apollo','hercules','jupiter'];out=sys.argv[1]
B=bytearray();meta=[]
for lod,size in((0,1024),(1,512)):
    N=np.zeros((size*2,size*4,3));C=np.zeros((size*2,size*4,3));A=np.zeros((size*2,size*4,3))
    for k,n in enumerate(NAMES):
        r=pickle.load(open(f'out_{n}.pkl','rb'))[lod];x,y=k%4,k//4;s=np.s_[y*size:(y+1)*size,x*size:(x+1)*size];N[s]=r['N'];C[s]=r['C'][...,:3];A[s]=np.stack([r['C'][...,3],r['M'],0*r['M']],-1)
        uv=(r['uv']+[x,y])/[4,2];V=len(r['v']);lo=np.array([-1.,-.2,-1.]);p=np.round((r['v']-lo)/3.*65535).clip(0,65535).astype('<u2');q=np.zeros((V,8),'<u2');q[:,:3]=p;q[:,3]=65535;q[:,4:6]=np.round(uv*65535).clip(0,65535);nn=np.round(np.c_[r['n'],np.zeros(V)]*127).astype('i1');q[:,6:8]=np.frombuffer(nn.tobytes(),'<u2').reshape(-1,2)
        o=len(B);B+=q.tobytes();i=len(B);B+=r['f'].astype('<u2').tobytes();B+=b'\0'*(-len(B)%4);meta.append(dict(name=n,lod=lod,at=o,n=V,index=i,count=int(r['f'].size)))
    for im,t,qv in((N,'n',90),(C,'c',88),(A,'a',86)): Image.fromarray((im*255+.5).clip(0,255).astype(np.uint8)).save(f'{out}/statue{lod}_{t}.jpg',quality={'n':82,'c':86,'a':80}[t],subsampling=0 if t=='n' else 2,optimize=True)
h=json.dumps(meta).encode();h+=b' '*(-len(h)%4);open(f'{out}/statues.bin','wb').write(np.array([len(h)],'<u4').tobytes()+h+bytes(B));print(len(B),[m['count']//3 for m in meta])
