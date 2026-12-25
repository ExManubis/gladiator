// The folded subligaculum, broad belt and leg padding follow kit_body.py.
// Trim colours and fastenings are reconstructions (docs/KIT.md).
import * as T from 'three/webgpu';
import {attribute,mix,vec3} from 'three/tsl';

// Spacing of the nine bronze plaques in fractions of a full turn,
// measured from the corner nails on each fitted belt.
const finish={
  murmillo:[.0600,0x743c21,0xc58a44,[.46,.137,.064]],
  thraex:[.0619,0x652817,0xd09b52,[.34,.117,.052]],
  hoplomachus:[.0619,0x573322,0xbb9255,[.16,.22,.21]],
  provocator:[.064,0x713720,0xcd904d,[.43,.123,.103]],
  secutor:[.064,0x482818,0xb88548,[.23,.16,.12]],
  retiarius:[.0678,0x57311d,0xb5824a,[.13,.24,.23]]
};

// Record coordinates before the cloth simulation replaces the original skin
// weights. UV rectangles can turn a quarter turn in the packed atlas.
export function garments(g,parts){
  const {position:p,uv}=g.attributes, data=new Float32Array(p.count*3);
  g.setAttribute('garment',new T.BufferAttribute(data,3));
  if(!parts)return;
  let belt;
  for(const part of parts){
    const {verts}=part;
    if(verts.length<30)continue;
    let x0=1,x1=-1,y0=2,y1=-1,u0=1,v0=1,u1=0,v1=0;
    for(const i of verts){
      x0=Math.min(x0,p.getX(i));x1=Math.max(x1,p.getX(i));
      y0=Math.min(y0,p.getY(i));y1=Math.max(y1,p.getY(i));
      u0=Math.min(u0,uv.getX(i));u1=Math.max(u1,uv.getX(i));
      v0=Math.min(v0,uv.getY(i));v1=Math.max(v1,uv.getY(i));
    }
    const w=x1-x0,h=y1-y0,du=u1-u0,dv=v1-v0;
    if(!du||!dv||y0>.99||x0<-.28||x1>.28)continue;
    let type=0;
    if(y0>.8 && w>.33 && h>.09 && h<.13){
      type=1;
      if(du>.97 && !belt)belt=part;
    }else if(y0>.6 && y0<.8 && h>.19 && w>.09)type=w>.32?2:3;
    else if(y0<.25 && h>.1 && w>.09)type=h<.3?4:5;
    if(!type)continue;
    let a=0,b=0;
    for(const i of verts){
      const dy=p.getY(i)-(y0+y1)/2;
      a+=dy*((uv.getX(i)-u0)/du-.5);
      b+=dy*((uv.getY(i)-v0)/dv-.5);
    }
    const turn=Math.abs(a)>Math.abs(b),flip=(turn?a:b)<0;
    for(const i of verts){
      const u=(uv.getX(i)-u0)/du,v=(uv.getY(i)-v0)/dv;
      data[3*i]=turn?v:u;
      data[3*i+1]=flip?1-(turn?u:v):turn?u:v;
      data[3*i+2]=type;
    }
  }
  return belt;
}

// The belt was fitted 15 to 45 mm off the skin and stood open like a hoop.
// Draw belt, straps and the cloth beneath it in to the waist, most at the
// sides. Metres off the radius at the upper rim (front, side, back) and at
// the lower rim. tools/hero/body/compose.py brings the flesh out to meet it.
const CINCH={
  murmillo:[.004,.008,.008,.006],
  thraex:[.006,.011,.010,.006],hoplomachus:[.006,.011,.010,.006],
  secutor:[.004,.022,.012,.007],provocator:[.004,.022,.012,.007],
  retiarius:[.004,.026,.016,.007]
};
const soft=(a,b,x)=>T.MathUtils.smoothstep((x-a)/(b-a),0,1);
export function cinch(root,kind){
  const set=CINCH[kind];
  if(!set)return;
  const [front,side,back,low]=set,p=new T.Vector3(),q=new T.Vector3();
  const pelvis=root.userData.bones?.findIndex(b=>b.name==='pelvis');
  let lo=0,hi=0,cz=0;
  const move=v=>{
    if(v.y<lo-.11 || v.y>hi+.09 || Math.abs(v.x)>.32)return false;
    const x=v.x,z=v.z-cz,r=Math.hypot(x,z)||1,s=x/r,c=z/r;
    const rim=side*s*s+(c>0?front:back)*c*c;
    const t=Math.min(1.15,(v.y-lo)/(hi-lo));
    const k=(t>0?low+(rim-low)*t:low*soft(lo-.11,lo,v.y))
      *soft(.32,.29,Math.abs(x))*soft(hi+.09,hi+.035,v.y);
    v.x-=s*k;v.z-=c*k;
    return true;
  };
  const meshes=[];
  root.traverse(o=>{if(o.isSkinnedMesh && o.name==='worn')meshes.push(o);});
  for(const o of meshes){
    const P=o.geometry.attributes.position,I=o.geometry.index.array,n=P.count;
    const at=new Float32Array(n*3);
    for(let i=0;i<n;i++)o.applyBoneTransform(i,p.fromBufferAttribute(P,i)).toArray(at,3*i);
    if(!hi){
      // the belt: a closed ring at the hips, 9 to 13 cm high
      const up=Int32Array.from({length:n},(_,i)=>i),top=i=>{while(up[i]!==i)i=up[i]=up[up[i]];return i;};
      for(let f=0;f<I.length;f+=3){const r=top(I[f]);up[top(I[f+1])]=r;up[top(I[f+2])]=r;}
      const box=new Map();
      for(let i=0;i<n;i++){
        const r=top(i);
        if(!box.has(r))box.set(r,new T.Box3());
        box.get(r).expandByPoint(p.fromArray(at,3*i));
      }
      let best=null;
      for(const b of box.values()){
        const h=b.max.y-b.min.y;
        if(b.min.y>.8 && b.max.x-b.min.x>.33 && h>.09 && h<.13 && (!best || b.max.x>best.max.x))best=b;
      }
      if(!best)return;
      lo=best.min.y;hi=best.max.y;cz=(best.min.z+best.max.z)/2;
    }
    // The packed points share one scale and offset, whatever bone holds them.
    const m=new T.Matrix4().multiplyMatrices(o.skeleton.bones[pelvis].matrixWorld,o.skeleton.boneInverses[pelvis]).invert();
    for(let i=0;i<n;i++)if(move(p.fromArray(at,3*i))){
      q.copy(p).applyMatrix4(m);
      P.setXYZ(i,q.x,q.y,q.z);
    }
  }
  // The dagger behind the belt goes with it.
  root.traverse(o=>{
    if(!hi || o.name!=='dagger')return;
    const box=new T.Box3().setFromObject(o);
    p.set((box.min.x+box.max.x)/2,hi-.03,(box.min.z+box.max.z)/2);
    q.copy(p);
    if(move(q))for(const c of o.children)c.position.add(p.copy(q).sub(p));
  });
}

export function fittings(kind,far,sample,patch){
  const [step,hide,bronze]=finish[kind];
  const arch=t=>Math.sin(t*Math.PI);
  // Raised rolled leather above and below the plate row.
  for(const side of [-1,1]){
    patch(far?104:224,5,(u,v)=>sample(u,.5+side*(.485-.045*v),.0004+.002*arch(v),hide,.61+.76*arch(v),0));
    // Both straps fold back through keepers beside the buckle.
    for(const x of [.876,.973]){
      patch(8,5,(u,v)=>sample(x+.009*(v-.5),.5+side*.268+.244*(u-.5),
        .0007+.005*Math.min(1,arch(u)*4)+.0009*arch(v),hide,.48+.8*arch(v),.03));
    }
  }
  if(far)return;
  // A rounded bead follows the existing plaque rims. Keep the relief clear.
  for(let j=-4;j<=4;j++){
    const x=.5+j*step;
    for(const sign of [-1,1]){
      patch(12,4,(u,v)=>sample(x+sign*step*(.439+.029*(v-.5)),.09+.82*u,
        .001+.0021*arch(v),bronze,.42+arch(v),.82));
      patch(9,4,(u,v)=>sample(x+step*.884*(u-.5),.5+sign*(.41+.022*(v-.5)),
        .001+.0021*arch(v),bronze,.42+arch(v),.82));
    }
  }
  for(const side of [-1,1]) for(let i=0;i<4;i++){
    const x=.946+.009*i;
    patch(10,4,(u,v)=>sample(x+.0025*v*Math.cos(u*2*Math.PI),.5+side*.268+.024*v*Math.sin(u*2*Math.PI),
      .00355+.00055*v,0x885230,.15+v**4,.06));
  }
}

export function waistSurface(kind,col,ro,metal,patch,grit,weave){
  const t=attribute('garment','vec3'),x=t.x,y=t.y;
  const is=n=>t.z.sub(n).abs().lessThan(.5).select(1,0);
  const belt=is(1),wrap=is(2),flap=is(3),leg=is(4),pad=is(5);
  const ink=vec3(...finish[kind][3]);
  const noise=patch.mul(.36).add(grit.mul(.18)).toVar();
  const buckle=y.sub(.5).abs().sub(.268).abs().smoothstep(.085,.15).oneMinus().mul(x.sub(.927).abs().smoothstep(.065,.085).oneMinus());
  const edge=y.min(y.oneMinus());
  const rub=edge.smoothstep(.03,.13).oneMinus().add(buckle).clamp();
  const hide=col.mul(vec3(.82,.66,.54)).mul(rub.mul(.68).add(.85)).mul(noise.add(1));
  const oxide=mix(vec3(.89,.73,.53),vec3(.17,.33,.31),noise.smoothstep(.07,.38));
  col=mix(col,mix(hide,col.mul(oxide),metal),belt);
  ro=mix(ro,ro.add(.1).sub(rub.mul(.15)).add(noise.mul(.34)),belt);

  // The loose end is narrower and its side hems turn with it. Dye follows
  // the woven border through the folds, including the back of the cloth.
  const hem=y.min(x.min(x.oneMinus()).mul(2.2)).mul(flap).add(y.mul(wrap));
  const stripe=(mid,w)=>hem.sub(mid).abs().smoothstep(w,w+.006).oneMinus();
  const band=stripe(.064,.012).add(stripe(.106,.003)).add(stripe(.026,.003)).clamp();
  const seam=stripe(.043,.002).mul(x.mul(mix(195,22,flap)).fract().smoothstep(.2,.44));
  const pleat=x.mul(mix(136,16,flap)).add(y.mul(3)).add(patch.mul(.7)).sin();
  const low=hem.smoothstep(.01,.21).oneMinus();
  const thread=weave.a.sub(.5).mul(.84).add(1);
  const fabric=col.mul(mix(vec3(1),ink,band.mul(.92))).mul(thread)
    .mul(pleat.mul(.11).add(noise.mul(.5)).add(.87)).mul(low.mul(-.17).add(1)).mul(seam.mul(.4).add(1));
  col=mix(col,fabric,wrap.add(flap));

  // The exposed strips spiral round the calf. Quilting under a bronze
  // greave runs horizontally and has a dirtier seam at the ankle.
  const phase=y.mul(kind==='retiarius'?4.8:7.15).add(x).add(patch.mul(.052)).fract();
  const fold=phase.smoothstep(0,.1).mul(phase.smoothstep(.78,1).oneMinus());
  const selvedge=edge.sub(.044).abs().smoothstep(.009,.02).oneMinus();
  const dust=y.smoothstep(.02,.45).oneMinus().mul(.36).add(noise.mul(.57)).add(.15).clamp();
  const wool=col.mul(mix(vec3(1),vec3(.55,.35,.19),dust)).mul(thread)
    .mul(mix(vec3(1),ink,selvedge.mul(.77)));
  const overlap=fold.mul(.31).add(.66).add(phase.mul(.15));
  col=mix(col,wool.mul(mix(1,overlap,leg)),leg.add(pad));
  return [col,ro.clamp(.15,.98)];
}
