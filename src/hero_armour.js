import { garments, fittings, waistSurface } from './hero_waist.js';
// The quilt and outer bronze sheets are the first UV islands made by
// manica(), greave(), breastplate() and galerus() in kit_body.py.
import * as T from 'three/webgpu';
import {attribute, float, mix, mx_noise_float, vec3, uv} from 'three/tsl';

const styles = {
  murmillo:[0x68351f,0xc79551,1.00], secutor:[0x442d22,0xae8451,.92],
  thraex:[0x78391f,0xd89948,.98], hoplomachus:[0x543228,0xc8a258,1.03],
  provocator:[0x59251c,0xc09865,1.06], retiarius:[0x523322,0xa67b48,.94]
};
export const hasArmour = kind => Object.hasOwn(styles,kind);

function islands(g) {
  const count=g.attributes.position.count, parent=new Uint32Array(count);
  for(let i=0;i<count;i++) parent[i]=i;
  function find(i) {
    while(i!==parent[i]) {parent[i]=parent[parent[i]];i=parent[i]}
    return i;
  }
  const I=g.index.array;
  for(let i=0;i<I.length;i+=3) {
    const a=find(I[i]);
    parent[find(I[i+1])]=a; parent[find(I[i+2])]=a;
  }
  const parts=new Map();
  for(let i=0;i<count;i++){
    const id=find(i);
    if(!parts.has(id))parts.set(id,{verts:[],faces:[]});
    parts.get(id).verts.push(i);
  }
  for(let i=0;i<I.length;i+=3)parts.get(find(I[i])).faces.push(i);
  return {first:parts.get(find(I[0])),parts};
}

// Distance to the hammered edge, measured on the developed plate.
function plate(g,faces,verts,mask) {
  const edges=new Set(), I=g.index.array,U=g.attributes.uv;
  for(const f of faces) for(let j=0;j<3;j++) {
    const a=I[f+j],b=I[f+(j+1)%3], k=Math.min(a,b)*65536+Math.max(a,b);
    if(edges.has(k))edges.delete(k);else edges.add(k);
  }
  const border=[];
  for(const k of edges) {
    const a=Math.floor(k/65536),b=k%65536,x=U.getX(a),y=U.getY(a),dx=U.getX(b)-x,dy=U.getY(b)-y;
    border.push([x,y,dx,dy,1/Math.max(1e-12,dx*dx+dy*dy)]);
  }
  for(const i of verts) {
    let d=1;
    const u=U.getX(i),v=U.getY(i);
    for(let j=0;j<border.length;j++) {
      const e=border[j],x=u-e[0],y=v-e[1],t=Math.min(1,Math.max(0,(x*e[2]+y*e[3])*e[4]));
      d=Math.min(d,(x-t*e[2])**2+(y-t*e[3])**2);
    }
    mask[3*i+1]=1; mask[3*i+2]=Math.sqrt(d);
  }
}

// Sample the fitted sleeve or belt. Each stitch inherits the skin influences
// of the triangle under it, including the forearm twist bones.
function bindings(o,faces,verts,mask,kind,far,inPlace,belt=false) {
  const [leather,brass]=styles[kind], g=o.geometry, I=g.index.array;
  const {position:P,normal:N,uv:U,skinIndex:J,skinWeight:W}=g.attributes;
  let u0=1,v0=1,u1=0,v1=0;
  for(const i of verts) {
    u0=Math.min(u0,U.getX(i));u1=Math.max(u1,U.getX(i));
    v0=Math.min(v0,U.getY(i));v1=Math.max(v1,U.getY(i));
  }
  const du=u1-u0,dv=v1-v0;
  // The atlas runs from the hand flap to the shoulder. The join is
  // on the inner forearm. Leave the elbow fold free to compress.
  const bands=[[.143,.035],[.246,.025],[.668,.031],[.797,.04]];
  if(!belt) for(const i of verts) {
    const x=(U.getX(i)-u0)/du;
    mask[3*i]=1;
    mask[3*i+2]=x;
    for(const [at,width] of bands) {
      const d=Math.abs(x-at);
      if(d<width*.68) {
        const p=new T.Vector3().fromBufferAttribute(P,i);
        p.addScaledVector(new T.Vector3().fromBufferAttribute(N,i),-.00155*(1-d/(width*.68)));
        P.setXYZ(i,p.x,p.y,p.z);
      }
    }
  }
  const grid=Array.from({length:32*16},()=>[]);
  const bin=(x,n)=>Math.max(0,Math.min(n-1,Math.floor(x*n)));
  for(const f of faces) {
    const a=I[f],b=I[f+1],c=I[f+2],x=(U.getX(a)-u0)/du,y=(U.getY(a)-v0)/dv;
    const bx=(U.getX(b)-u0)/du,by=(U.getY(b)-v0)/dv,cx=(U.getX(c)-u0)/du,cy=(U.getY(c)-v0)/dv;
    const det=(bx-x)*(cy-y)-(by-y)*(cx-x);
    if(Math.abs(det)<1e-10)continue;
    const tri={a,b,c,x,y,bx,by,cx,cy,det};
    for(let j=bin(Math.min(x,bx,cx),32);j<=bin(Math.max(x,bx,cx),32);j++)
      for(let k=bin(Math.min(y,by,cy),16);k<=bin(Math.max(y,by,cy),16);k++)grid[32*k+j].push(tri);
  }
  const pos=[], normals=[], joints=[], weights=[], colors=[], idx=[], metal=[];
  const point=new T.Vector3(),normal=new T.Vector3(),tmp=new T.Vector3(),color=new T.Color();
  function sample(x,y,z,tint,light,alloy) {
    for(const t of grid[32*bin(y,16)+bin(x,32)]) {
      const b=((x-t.x)*(t.cy-t.y)-(y-t.y)*(t.cx-t.x))/t.det;
      const c=((y-t.y)*(t.bx-t.x)-(x-t.x)*(t.by-t.y))/t.det;
      if(Math.min(b,c,1-b-c)<-1e-5)continue;
      point.setScalar(0);normal.setScalar(0);
      const mix=new Map();
      for(const [i,w] of [[t.a,1-b-c],[t.b,b],[t.c,c]]) {
        point.addScaledVector(tmp.fromBufferAttribute(P,i),w);
        normal.addScaledVector(tmp.fromBufferAttribute(N,i),w);
        for(let l=0;l<4;l++) {
          const bone=J.getComponent(i,l),weight=w*W.getComponent(i,l);
          if(weight>0)mix.set(bone,(mix.get(bone)||0)+weight);
        }
      }
      const top=[...mix].sort((a,b)=>b[1]-a[1]).slice(0,4);
      const sum=top.reduce((s,p)=>s+p[1],0);
      for(let j=0;j<4;j++) {joints.push(top[j]?.[0]??0);weights.push((top[j]?.[1]??0)/sum)}
      point.addScaledVector(normal.normalize(),z).toArray(pos,pos.length);
      normal.toArray(normals,normals.length);
      color.setHex(tint).multiplyScalar(light).toArray(colors,colors.length);
      metal.push(alloy);
      return metal.length-1;
    }
    return -1;
  }
  function patch(rows,cols,fn) {
    let last=[];
    for(let j=0;j<=rows;j++) {
      const row=[];
      for(let i=0;i<=cols;i++) {
        const d=row[i]=fn(j/rows,i/cols);
        if(!i||!j)continue;
        const a=last[i-1],b=last[i],c=row[i-1];
        if(Math.min(a,b,c,d)>=0)idx.push(a,b,c,b,d,c);
      }
      last=row;
    }
  }
  if(belt) fittings(kind,far,sample,patch);
  else for(const [centre,width] of bands) {
    const centreAt=y=>centre+.003*Math.sin(6.283*y+centre*18);
    patch(far?32:80,6,(y,t)=>{
      const x=centreAt(y)+(t-.5)*width;
      const lift=[.0003,.0034,.004,.0043,.004,.0034,.0003][Math.round(6*t)];
      return sample(x,y,lift,leather,(.42+.7*Math.sin(Math.PI*t)+.18*Math.cos(12*t))*(.94+.13*Math.cos(y*18)),0);
    });
    if(!far) for(const side of [-1,1]) for(let i=0;i<32;i++) {
      patch(3,2,(u,v)=>{
        const y=(i+.18+.6*u)/32;
        return sample(centreAt(y)+width*side*.305+.0024*(v-.5),y,.0037+.0008*Math.sin(Math.PI*u),0xd3ab72,.88,.02);
      });
    }
    for(const y of [.12,.36,.64,.88]) patch(far?6:12,4,(a,t)=>{
      const r=t*.0046;
      return sample(centreAt(y)+r*Math.cos(2*Math.PI*a)*1.8,y+r*Math.sin(2*Math.PI*a)*3.35,
        .004+.0028*Math.sqrt(1-t*t),brass,1.35-.98*t*t,.83);
    });
  }
  const geo=new T.BufferGeometry();
  for(const [name,data,size] of [['position',pos,3],['normal',normals,3],['skinWeight',weights,4],['hideColor',colors,3],['stud',metal,1]])
    geo.setAttribute(name,new T.Float32BufferAttribute(data,size));
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  geo.setIndex(idx);
  const k=new T.MeshStandardNodeMaterial({side:T.DoubleSide});
  const rubbed=mx_noise_float(attribute('position','vec3').mul(vec3(350,620,470)));
  const base=attribute('hideColor','vec3').mul(rubbed.mul(.33).add(1)),alloy=attribute('stud','float'),rough=float(.57).sub(alloy.mul(.25));
  k.colorNode=base;k.metalnessNode=alloy;k.roughnessNode=rough;
  const trim=new T.SkinnedMesh(geo,inPlace(k,base,{rough,metal:alloy}));
  trim.name=belt?'belt trim':'manica ties';trim.parent=o.parent;trim.skeleton=o.skeleton;
  return trim;
}

export function finishArmour(root,kind,far,soft,inPlace) {
  root.traverse(o=>{
    if(!o.isMesh||o.name!=='worn')return;
    const g=o.geometry,mask=new Float32Array(g.attributes.position.count*3);
    const {first:{faces,verts},parts}=islands(g);
    const belt=garments(g,o.isSkinnedMesh?parts.values():null);
    if(belt)soft.push(bindings(o,belt.faces,belt.verts,mask,kind,far,inPlace,true));
    if(o.isSkinnedMesh) soft.push(bindings(o,faces,verts,mask,kind,far,inPlace));
    else plate(g,faces,verts,mask);
    g.setAttribute('armour',new T.BufferAttribute(mask,3));
  });
}

export function armourSurface(kind,col,ro,material,weave,metal) {
  const at=attribute('armour','vec3'), sleeve=at.x, plate=at.y;
  const patch=mx_noise_float(vec3(uv().mul(35),3)).toVar();
  const grit=mx_noise_float(vec3(uv().mul(440),7)).toVar();
  const linen=metal.oneMinus().mul(col.r.smoothstep(.22,.49));
  const contact=at.z.sub(.48).abs().smoothstep(.08,.27).oneMinus().mul(sleeve);
  const age=patch.mul(.25).add(.2).add(contact.mul(.27)).clamp(0,.64);
  const thread=weave.a.sub(.5).mul(.87).add(1);
  const cloth=col.mul(thread).mul(styles[kind][2]).mul(mix(vec3(1),vec3(.44,.33,.23),age));
  col=mix(col,cloth,linen.mul(sleeve.mul(.55).add(.45)));
  material.normalNode=mix(material.normalNode,weave.normal,linen.mul(.46)).normalize();
  const rim=at.z.smoothstep(.002,.018).oneMinus().mul(plate);
  const stain=patch.mul(.7).add(grit.mul(.3)).smoothstep(.03,.61).mul(plate);
  const bronze=col.mul(mix(vec3(.84,.72,.56),vec3(.29,.48,.43),stain)).mul(rim.mul(.52).add(1));
  col=mix(col,bronze,plate.mul(metal));
  ro=ro.add(stain.mul(.24)).sub(rim.mul(.15)).add(grit.mul(.05)).clamp(.17,.95);
  return waistSurface(kind,col,ro,metal,patch,grit,weave);
}
