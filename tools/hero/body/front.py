# front.py: straight views of a scan or of the rig, one pixel = a fixed number of cm, to pick face landmarks by eye.
import numpy as np,cv2,glob
from PIL import Image
from embreex import rtcore_scene as rs
from embreex.mesh_construction import TriangleMesh
from fit import normals,uvload
Image.MAX_IMAGE_PIXELS=None
def view(V,F,cx,cy,w,h,s,col=None,zmax=60):
    sc=rs.EmbreeScene();TriangleMesh(sc,V[F].astype(np.float32));xs=cx+(np.arange(int(w/s))-w/s/2)*s;ys=cy-(np.arange(int(h/s))-h/s/2)*s;X,Y=np.meshgrid(xs,ys);o=np.stack([X.ravel(),Y.ravel(),np.full(X.size,zmax)],1).astype(np.float32);d=np.tile(np.float32([[0,0,-1]]),(len(o),1));q=sc.run(o,d,output=1);ok=q['primID']>=0;g=q['primID'][ok];ww=np.c_[1-q['u'][ok]-q['v'][ok],q['u'][ok],q['v'][ok]];im=np.zeros((len(o),3),np.float32)
    im[ok]=col(g,ww) if col else (.25+.75*np.clip(np.einsum('ij,ijk->ik',ww,normals(V.astype(float),F)[F[g]])@np.array([.4,.6,.7]),0,1))[:,None]*200
    z=np.full(len(o),np.nan);z[ok]=zmax-q['tfar'][ok];return im.reshape(X.shape+(3,)).astype(np.uint8),z.reshape(X.shape)
def scan(d):
    obj=glob.glob(d+'/*.obj')[0];q=uvload(obj);tex=np.asarray(Image.open(glob.glob(d+'/*diffuse.png')[0]).convert('RGB'));H,W=tex.shape[:2];U,FU=q['U'],q['FU']
    def col(g,w): uv=np.einsum('ij,ijk->ik',w,U[FU[g]]);return tex[np.clip(((1-uv[:,1])*H).astype(int),0,H-1),np.clip((uv[:,0]*W).astype(int),0,W-1)]
    return q['V'].astype(float),q['F'],col
if __name__=='__main__':
    import sys
    V,F,col=scan(sys.argv[1]);cx,cy=float(sys.argv[2]),float(sys.argv[3]);im,_=view(V,F,cx,cy,16,16,.016,col);cv2.imwrite('/tmp/c/f_scan.png',im[:,:,::-1])
    l=np.load('/home/user/src-body/mhr-a/assets/lod1.npz');v=np.load(sys.argv[4])['v'];im,_=view(v,l['faces'],cx,cy,16,16,.016);im=im.copy();n=normals(v,l['faces'])
    for f in l['faces']:
        p=v[f]
        if (n[f][:,2]>.05).all() and abs(p[:,0]-cx).max()<8 and abs(p[:,1]-cy).max()<8: cv2.polylines(im,[np.int32(np.stack([(p[:,0]-cx)/.016+500,(cy-p[:,1])/.016+500],1))],True,(60,140,60))
    cv2.imwrite('/tmp/c/f_rig.png',im)
