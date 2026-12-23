import os,json,numpy as np
def gltf(a):
    d=os.environ.get('STATUES_DL','/tmp/statues/dl')+'/ph/'+a+'/';g=json.load(open(d+a+'.gltf'));B=open(d+a+'.bin','rb').read()
    def acc(i):
        c=g['accessors'][i];v=g['bufferViews'][c['bufferView']];t={5126:np.float32,5123:np.uint16,5125:np.uint32}[c['componentType']];k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[c['type']];return np.frombuffer(B,t,c['count']*k,v.get('byteOffset',0)+c.get('byteOffset',0)).reshape(-1,k)
    p=g['meshes'][0]['primitives'][0];return acc(p['attributes']['POSITION']).astype(float),acc(p['indices']).reshape(-1,3).astype(np.int64),acc(p['attributes']['TEXCOORD_0']).astype(float),d
if __name__=='__main__':
    import fast
    v,t,uv,d=gltf('marble_bust_01');u,ix=np.unique(np.round(v,6),axis=0,return_inverse=True);t=ix.reshape(-1)[t];print(u.min(0),u.max(0));fast.view([(u,t,(.7,.7,.7))],'bust.png',az=(0,30,90),res=(500,700),top=.53,bottom=.0)
