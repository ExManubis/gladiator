// The cap, brim and visor are separate connected sheets in kit_helmet.py.
// Work in head coordinates so atlas packing and the two mesh scales don't
// change the width of the turned edge or the spacing of the stitches.
import * as T from 'three/webgpu';
import {attribute,mix,mx_noise_float,vec3,uv} from 'three/tsl';

const finishes = {
  murmillo: [1,.81,.62], thraex: [1,.75,.53], hoplomachus: [.91,.84,.69],
  provocator: [.96,.79,.64], secutor: [.84,.79,.69]
};

export function fitHelmet(root,kind,far,inPlace) {
  const shell=root.getObjectByName('helmet');
  if(!shell || !finishes[kind]) return;
  const mesh=shell.getObjectByName('helmet_q')?.children.find(m=>m.name==='helmet');
  if(!mesh)return;
  const g=mesh.geometry, P=g.attributes.position, I=g.index.array;
  const parent=Int32Array.from({length:P.count},(_,i)=>i);
  function find(i){
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
    return i;
  }
  for(let f=0;f<I.length;f+=3){
    const a=find(I[f]);
    parent[find(I[f+1])]=a;parent[find(I[f+2])]=a;
  }
  const pieces=new Map(), pts=[], frame=mesh.parent.matrix;
  for(let i=0;i<P.count;i++){
    const p=pts[i]=new T.Vector3().fromBufferAttribute(P,i).applyMatrix4(frame);
    const key=find(i);
    if(!pieces.has(key))pieces.set(key,{bounds:new T.Box3(),vertices:[],edges:new Set()});
    const part=pieces.get(key);
    part.bounds.expandByPoint(p);part.vertices.push(i);
  }
  const n=P.count, info=new Float32Array(n*3);
  for(let f=0;f<I.length;f+=3){
    const {edges}=pieces.get(find(I[f]));
    for(let j=0;j<3;j++){
      const a=I[f+j],b=I[f+(j+1)%3],e=Math.min(a,b)*n+Math.max(a,b);
      if(edges.has(e))edges.delete(e);else edges.add(e);
    }
  }
  let cap;
  const studs=[];
  for(const part of pieces.values()){
    const {bounds:b,vertices,edges}=part, size=b.getSize(new T.Vector3());
    // The two cap faces sit inside the bronze dome. Select the smaller
    // of them for the binding, right at the opening.
    const linen=size.x>.18 && size.x<.218 && b.max.y>.20 && b.min.y>.025;
    const grille=size.x>.07 && size.x<.094 && b.min.z>.067 && size.y>.068 && size.y<.09;
    const hinge=b.min.z>-.06 && b.max.z<-.004 && b.max.y<.09 && Math.abs(b.min.x)>.09;
    if(hinge && size.y>.003 && size.y<.0055 && size.z>.003 && size.z<.006){
      const c=b.getCenter(new T.Vector3());
      c.x=Math.sign(c.x)*(Math.max(Math.abs(b.min.x),Math.abs(b.max.x))-.0008);
      studs.push(c);
    }
    const bead=size.x<.015 || size.y<.009 || hinge;
    if(linen && (!cap || size.x<cap.width))cap={edges,width:size.x};
    for(const i of vertices){
      info[i*3]=linen?1:0;
      info[i*3+1]=bead ? 1 : grille ? .55 : 0;
      info[i*3+2]=hinge?1:0;
    }
    if(!linen)for(const e of edges)for(const i of [Math.floor(e/n),e%n])
      info[i*3+1]=Math.max(info[i*3+1],grille?1:.45);
  }
  g.setAttribute('chasing',new T.BufferAttribute(info,3));
  if(!cap)return;
  const centre=new T.Vector3(0,.115,-.012);
  const lip=[...new Set([...cap.edges].flatMap(e=>[Math.floor(e/n),e%n]))].map(i=>pts[i]);
  const angle=p=>Math.atan2(p.x,p.z-centre.z);
  lip.sort((a,b)=>angle(a)-angle(b));
  const path=new T.CatmullRomCurve3(lip,true);
  const xyz=[],rgb=[],idx=[];
  const color=new T.Color(),count=far?64:160;
  function strip(rows,cols,fn){
    for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
      const [p,c,l]=fn(i/rows,j/cols);
      p.toArray(xyz,xyz.length);color.setHex(c).multiplyScalar(l).toArray(rgb,rgb.length);
      const d=xyz.length/3-1,a=d-cols-2;
      if(i&&j)idx.push(a,a+1,d,a,d,d-1);
    }
  }
  function at(u){
    const p=path.getPointAt(u),t=path.getTangentAt(u);
    const r=centre.clone().sub(p);r.addScaledVector(t,-t.dot(r)).normalize();
    return [p,r,t.cross(r).normalize()];
  }
  // Folded hide enclosing the edge of the quilt. Pale running stitches
  // follow the inner face and stay clear of the separate entrance ties.
  const hide=kind==='secutor'?0x543324:kind==='thraex'?0x813922:0x703e25;
  strip(count,12,(u,v)=>{
    const [p,r,s]=at(u),a=v*2*Math.PI;
    return [p.addScaledVector(r,.002+.006*Math.cos(a)).addScaledVector(s,.011*Math.sin(a)),
      hide,(.82+.14*Math.sin(107*u))*(.74+.28*Math.cos(4*a))];
  });
  if(!far)for(let i=0;i<80;i++)for(const side of [-1,1]){
    strip(3,4,(u,v)=>{
      const [p,r,s]=at((i+.14+u*.64)/80),a=v*2*Math.PI;
      return [p.addScaledVector(r,.007+.0009*Math.cos(a)+.00045*Math.sin(Math.PI*u))
        .addScaledVector(s,side*.0055+.0008*Math.sin(a)),0xd7b37a,1];
    });
  }
  const bronzeStart=xyz.length/3;
  // Peened heads on the hinge leaves. The stem stays buried in the leaf.
  for(const c of studs){
    const side=Math.sign(c.x);
    strip(5,far?6:14,(u,v)=>{
      const a=v*2*Math.PI*side, radius=.00315*Math.sin(u*Math.PI*.56);
      const h=.00235*Math.cos(u*Math.PI*.56);
      const p=c.clone().add(new T.Vector3(side*h, radius*Math.sin(a),radius*Math.cos(a)));
      return [p,0xc58b49,(1-.52*u)*(.94+.09*Math.sin(4*a))];
    });
  }
  const trim=new T.BufferGeometry();
  trim.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  trim.setAttribute('leather',new T.Float32BufferAttribute(rgb,3));
  trim.setIndex(idx);trim.computeVertexNormals();
  const alloy=new Float32Array(xyz.length/3);
  alloy.fill(.84,bronzeStart);
  trim.setAttribute('alloy',new T.Float32BufferAttribute(alloy,1));
  const mat=new T.MeshStandardNodeMaterial({side:T.DoubleSide,roughness:.78});
  const grain=mx_noise_float(attribute('position','vec3').mul(550));
  mat.colorNode=attribute('leather','vec3').mul(grain.mul(.29).add(1));
  const metal=mat.metalnessNode=attribute('alloy','float');
  const rough=mat.roughnessNode=metal.mul(-.53).add(.78);
  const roll=new T.Mesh(trim,inPlace(mat,mat.colorNode,{rough,metal}));
  roll.name='cap binding';shell.add(roll);
}

export function bronzeFinish(kind,col,ro,q,weave){
  const marks=attribute('chasing','vec3'), pad=marks.x, edge=marks.y, hinge=marks.z;
  const p=attribute('position','vec3');
  const blot=mx_noise_float(p.mul(9)).toVar(), grain=mx_noise_float(p.mul(119)).toVar();
  const dip=q.r.oneMinus().mul(.95).add(blot.mul(.48)).add(grain.mul(.14)).add(hinge.mul(.23));
  const patina=dip.smoothstep(.15,.64).mul(edge.mul(.55).oneMinus());
  const oxide=mix(vec3(.39,.21,.105),vec3(.105,.32,.28),dip.smoothstep(.38,.73));
  const warm=col.mul(vec3(...finishes[kind])).mul(.78).mul(grain.mul(.17).add(1));
  const brass=warm.mul(mix(vec3(1),oxide,patina)).mul(edge.mul(.66).add(1));
  // Crossed rows of thread along the recessed seams of the padded cap.
  const a=uv().x.add(uv().y).mul(320), b=uv().x.sub(uv().y).mul(320);
  const seam=t=>t.fract().sub(.5).abs().smoothstep(.012,.065).oneMinus();
  const dash=t=>t.mul(4).fract().smoothstep(.21,.42);
  const stitch=seam(a).mul(dash(b)).max(seam(b).mul(dash(a)));
  const cap=col.mul(vec3(.79,.66,.48)).mul(weave.a.sub(.5).mul(1.25).add(1))
    .mul(blot.mul(.24).add(.9)).mul(q.r.mul(.65).add(.35));
  return [mix(brass,mix(cap,vec3(.21,.112,.046),stitch.mul(.64)),pad),ro.add(.115).add(patina.mul(.22)).sub(edge.mul(.14)).clamp(.17,.95)];
}
