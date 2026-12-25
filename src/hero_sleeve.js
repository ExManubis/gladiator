// The upper end of the arm guard lies on the shoulder. It was woven for a
// thinner arm and held by other bones than the skin beneath it, so in a
// thrust the skin stood out over the rim. Here it is laid on the arm it is
// worn on and moves as that skin does.
import { Matrix4, MathUtils, Vector3 } from 'three';

const SNUG=.0055;            // S  linen above the skin at the rim, metres
const SECTORS=32, ROWS=20, STEP=.015, START=-.06;
const HOLD=[.13,.23];        // along the arm: skin holds it up to here, its own weights after
const fade=(a,b,x)=>MathUtils.smoothstep((x-a)/(b-a),0,1);

// sleeves: skinned meshes of the kit, flesh: geometry of the naked body in
// its rest pose, names: its bones, side: 'l' or 'r'
export function layOnArm(sleeves,flesh,names,joint,side){
  const at=b=>new Vector3(...joint[names.indexOf(`${b}_${side}`)]);
  const a=at('upperarm'),axis=at('lowerarm').sub(a).normalize();
  const across=new Vector3(0,0,1).addScaledVector(axis,-axis.z).normalize(),up=axis.clone().cross(across);
  const place=v=>{
    const x=v.x-a.x,y=v.y-a.y,z=v.z-a.z,t=x*axis.x+y*axis.y+z*axis.z;
    const p=x*across.x+y*across.y+z*across.z,q=x*up.x+y*up.y+z*up.z;
    return [t,Math.atan2(q,p),Math.hypot(p,q)];
  };
  const {rest,normal,skinIndex,skinWeight}=flesh.attributes;
  const own=names.map(b=>b.endsWith(`_${side}`) && /^(upperarm|lowerarm)/.test(b));
  const cell=new Map(),SIZE=.02,key=(x,y,z)=>(Math.floor(x/SIZE)+500)*1e6+(Math.floor(y/SIZE)+500)*1e3+Math.floor(z/SIZE)+500;
  const p=new Vector3(),q=new Vector3(),n=new Vector3();
  for(let i=0;i<rest.count;i++){
    p.fromBufferAttribute(rest,i);
    const [t,,r]=place(p);
    if(t<-.10 || t>.32 || r>.16)continue;
    let s=0;
    for(let k=0;k<4;k++)if(own[skinIndex.getComponent(i,k)])s+=skinWeight.getComponent(i,k);
    if(s<(t<.02?.3:.5))continue;       // the ribs across the armpit
    const c=key(p.x,p.y,p.z);
    if(!cell.has(c))cell.set(c,[]);
    cell.get(c).push(i);
  }
  // The nearest points of the skin, each with its share.
  const near=v=>{
    const found=[];
    for(let R=1;R<4 && found.length<4;R++){
      found.length=0;
      for(let x=-R;x<=R;x++)for(let y=-R;y<=R;y++)for(let z=-R;z<=R;z++)
        for(const i of cell.get(key(v.x+x*SIZE,v.y+y*SIZE,v.z+z*SIZE))??[])found.push([p.fromBufferAttribute(rest,i).distanceToSquared(v),i]);
    }
    found.sort((x,y)=>x[0]-y[0]);
    return found.slice(0,6).map(([d,i])=>[1/(d+4e-6),i]);
  };
  // How far towards the ribs a point of the ring lies, 0 to 1.
  const ribs=new Vector3(side==='l'?-1:1,-.55,0);
  ribs.addScaledVector(axis,-ribs.dot(axis)).normalize();
  const pit=(v,t)=>{const o=v.sub(a).addScaledVector(axis,-t);return fade(-.35,.45,o.dot(ribs)/(o.length()||1));};
  const lots=[];
  const gap=new Float32Array(SECTORS*ROWS).fill(1);
  for(const o of sleeves){
    const P=o.geometry.attributes.position,list=[];
    for(let i=0;i<P.count;i++){
      const v=o.applyBoneTransform(i,new Vector3().fromBufferAttribute(P,i)),[t,turn,r]=place(v);
      if(t<START || t>HOLD[1]+.02 || r>.14)continue;
      const skin=near(v);
      if(!skin.length)continue;
      let all=0,d=0;
      n.set(0,0,0);
      for(const [w,j] of skin){
        q.fromBufferAttribute(normal,j);
        d+=w*p.fromBufferAttribute(rest,j).sub(v).negate().dot(q);
        n.addScaledVector(q,w);all+=w;
      }
      d/=all;n.normalize();
      const s=((turn/(2*Math.PI)+1)%1)*SECTORS,row=(t-START)/STEP;
      const c=Math.floor(row)*SECTORS+Math.floor(s)%SECTORS;
      gap[c]=Math.min(gap[c],d);
      list.push({i,v,t,s,row,skin,n:n.clone()});
    }
    lots.push([o,list]);
  }
  // One smooth field moves every layer alike: linen, straps and cords.
  let field=Float32Array.from(gap,g=>g===1?NaN:SNUG-g);
  for(let pass=0;pass<5;pass++){
    const next=field.slice();
    for(let r=0;r<ROWS;r++)for(let s=0;s<SECTORS;s++){
      let sum=0,k=0;
      for(const [dr,ds] of [[0,0],[0,1],[0,-1],[1,0],[-1,0]]){
        const f=field[(r+dr)*SECTORS+(s+ds+SECTORS)%SECTORS];
        if(r+dr<0 || r+dr>=ROWS || !(f===f))continue;
        const w=dr||ds?1:3;sum+=w*f;k+=w;
      }
      if(k)next[r*SECTORS+s]=sum/k;
    }
    // never less than what brings the lowest layer out of the skin
    for(let c=0;c<next.length;c++)if(gap[c]!==1)next[c]=Math.max(next[c],.0025-gap[c]);
    field=next;
  }
  const get=(r,s)=>{const f=field[MathUtils.clamp(r,0,ROWS-1)*SECTORS+(s+SECTORS)%SECTORS];return f===f?f:0;};
  const read=(row,s)=>{
    const r0=Math.floor(row-.5),s0=Math.floor(s-.5),fr=row-.5-r0,fs=s-.5-s0;
    return (get(r0,s0)*(1-fs)+get(r0,s0+1)*fs)*(1-fr)+(get(r0+1,s0)*(1-fs)+get(r0+1,s0+1)*fs)*fr;
  };
  for(const [o,list] of lots){
    const {position:P,skinIndex:J,skinWeight:W}=o.geometry.attributes,bones=o.skeleton.bones,inverse=o.skeleton.boneInverses;
    const map=names.map(b=>bones.findIndex(x=>x.name===b));
    // Packed points share one scale and offset, whatever bone holds them.
    const pack=new Matrix4().multiplyMatrices(bones[map[0]].matrixWorld,inverse[map[0]]).invert();
    const held=bones.map(b=>b.name.endsWith(`_${side}`) && /^(upperarm|lowerarm)/.test(b.name));
    for(const {i,v,t,s,row,skin,n} of list){
      const v0=v.clone();
      const keep=1-fade(HOLD[0],HOLD[1],t);
      v.addScaledVector(n,read(row,s)*(1-fade(.18,.25,t))).applyMatrix4(pack);
      P.setXYZ(i,v.x,v.y,v.z);
      const share=new Map(),add=(j,w)=>{if(w>0 && j>=0)share.set(j,(share.get(j)??0)+w);};
      const all=skin.reduce((x,y)=>x+y[0],0);
      for(let k=0;k<4;k++){
        add(J.getComponent(i,k),W.getComponent(i,k)*(1-keep));
        for(const [w,j] of skin)add(map[skinIndex.getComponent(j,k)],keep*w/all*skinWeight.getComponent(j,k));
      }
      // In the armpit the skin goes over to the ribs. The rim is a tied ring
      // and stays on the arm: there it takes no more than a small part.
      let arm=0,rest=0;
      for(const [j,w] of share)if(held[j])arm+=w;else rest+=w;
      const most=MathUtils.lerp(.5,.14,pit(v0,t))*(arm+rest);
      if(rest>most && arm)for(const [j,w] of share)share.set(j,held[j]?w*(arm+rest-most)/arm:w*most/rest);
      const best=[...share].sort((x,y)=>y[1]-x[1]).slice(0,4),sum=best.reduce((x,y)=>x+y[1],0);
      for(let k=0;k<4;k++){
        J.setComponent(i,k,best[k]?.[0]??0);
        W.setComponent(i,k,best[k]?best[k][1]/sum:0);
      }
    }
  }
}
