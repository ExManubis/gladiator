// The mouth is one skinned draw. Stitch the lining to the actual lip
// boundary, then set the dental arches inside it in the same rig space.
// A call, strain and grimace use the existing facial expression channels.
import * as THREE from 'three/webgpu';
import { mouthSeam } from './hero_anatomy.js';

const clamp = x => Math.max(0,Math.min(1,x));

// Contract the corners as a man calls out. Lift the upper lip above
// the incisors and roll it forward. The lower lip follows the jaw.
export function callShape(H, pos, lip, d) {
  const count = (lip.length-1)/2;
  let left=Infinity, right=-Infinity, y=0, z=-Infinity;
  for (let i=0; i<count; i++) {
    const j=3*lip[i];
    left=Math.min(left,pos[j]); right=Math.max(right,pos[j]);
    y+=pos[j+1]; z=Math.max(z,pos[j+2]);
  }
  y/=count;
  const mid=(left+right)*.5, scale=(right-left)/48;
  for (let i=0; i<pos.length; i+=3) {
    const x=(pos[i]-mid)/scale, h=(pos[i+1]-y)/scale, f=(pos[i+2]-z)/scale;
    if (Math.abs(x)>46 || Math.abs(h)>35 || f<-40 || f>10) continue;
    const edge=clamp((f+39)/16)*clamp((36-Math.abs(h))/17)*clamp((46-Math.abs(x))/15);
    const mouth=Math.exp(-(h*h/225+x*x/1156))*edge;
    const side=clamp(Math.abs(x)/27);
    const up=clamp(1+d[i+1]/(.012*H.eyeScale));
    d[i]-=x*.334*mouth*scale;
    d[i+1]+=(3.43*up-1.06*(1-up))*(1-side*side)*mouth*scale;
    d[i+2]+=(3.2+1.94*side)*mouth*scale;
  }
}

// Lay short tufts over the upper lip. Locate each root on a real skin
// triangle, then use its barycentric weights for the shape keys and
// jaw influence. The tip follows the skin just below the root.
function moustache(H,skin,mesh,body) {
  const black=body==='pro2' || body==='tuba', trimmed=body==='hop' || black, full=body==='sec';
  const {xyz,joints,weights,dye,morph,index,skull,mandible}=mesh;
  const {position,uv,skinIndex,skinWeight}=skin.attributes;
  const faces=skin.index.array, local=[], u=i=>uv.getX(i)*4096-1028, v=i=>uv.getY(i)*4096;
  for (let j=0; j<faces.length; j+=3) {
    const a=faces[j], b=faces[j+1], c=faces[j+2];
    if (v(a)<2800 || v(a)>3260 || Math.abs(u(a))>330) continue;
    const x=u(a), y=v(a), bx=u(b)-x, by=v(b)-y, cx=u(c)-x, cy=v(c)-y;
    const area=bx*cy-cx*by;
    if (Math.abs(area)>.001) local.push({a,b,c,x,y,bx,by,cx,cy,area});
  }
  const sample=(x,y)=>{
    for (const f of local) {
      const px=x-f.x, py=y-f.y;
      const b=(px*f.cy-py*f.cx)/f.area;
      if (b<0 || b>1) continue;
      const c=(py*f.bx-px*f.by)/f.area;
      if (c<0 || b+c>1) continue;
      const ids=[f.a,f.b,f.c], w=[1-b-c,b,c];
      const blend=(a,k)=>a[ids[0]*3+k]*w[0]+a[ids[1]*3+k]*w[1]+a[ids[2]*3+k]*w[2];
      const p=[0,1,2].map(k=>blend(position.array,k));
      const d=morph.map((_,m)=>[0,1,2].map(k=>blend(skin.morphAttributes.position[m].array,k)));
      let jaw=0;
      for (let i=0; i<3; i++) for (let t=0; t<4; t++) {
        const j=ids[i]*4+t;
        if (skinIndex.array[j]===mandible) jaw+=skinWeight.array[j]*w[i];
      }
      return {p,d,jaw};
    }
  };
  let seed=127;
  const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
  const bell=()=>rnd()+rnd()-1;
  const count=trimmed ? 269 : full ? 354 : 512;
  for (const sign of [-1,1]) for (let i=0; i<count; i++) {
    const s=(i+rnd())/count, x=1+s*(trimmed ? 177 : 181);
    if (s<.06 && rnd()>.37+s*10) continue;
    const row=rnd(), outer=s*s;
    const y=(trimmed ? 2992-37*outer+row*(59-36*outer) : 2989-29*outer+row*(78-53*outer))+11*bell()+3*Math.sin(s*42);
    const start=sample(sign*x,y), end=sample(sign*(x+14),2977-56*outer);
    if (!start || !end) continue;
    const clump=Math.sin(s*39+sign)+.4*Math.sin(s*79);
    const length=(black ? .00065 : trimmed ? .00081 : full ? .00099 : .001)*(3.46+7.86*row+3.89*outer)*(1+.35*bell()+.07*clump);
    const tilt=.065+.51*Math.sin(Math.PI*s)-.1*s+.52*bell()+.13*clump;
    const push=(black ? .00065 : trimmed ? .00078 : full ? .00094 : .001)*(2.6+row*3.44+1.53*bell());
    const turn=.001*(bell()*1.79+.52*clump);
    const curl=.001*bell()*1.24;
    const grey=rnd()<(full ? .085+.097*s : .17+.24*s);
    const colour=black ? [.011,.007,.004] : trimmed ? [.031,.019,.012] : grey ? [.221,.193,.162] : full ? [.024,.017,.012] : [.053,.038,.027];
    const radius=(trimmed ? .000072 : full ? .000091 : .000086)*(1+.35*bell())*(grey?.95:1);
    const tint=.96+.47*bell();
    for (let j=0; j<5; j++) {
      const t=j/4, arc=Math.sin(t*Math.PI), pull=t*.62;
      const w=radius*(.54+.52*arc-.36*t*t);
      const side=sign*(length*t*(tilt+.15*arc)+turn*arc+curl*(.26+.74*t)*t*Math.sin(7.43*t+.9*clump));
      const z=push*(t+.63*arc)-sign*side*.17*s-.00024+turn*t*.42;
      const reach=t*length;
      const shade=tint*(.86+.27*t+.12*arc);
      const jaw=start.jaw+(end.jaw-start.jaw)*pull;
      const first=xyz.length/3;
      for (const dx of [-w,w]) {
        xyz.push(start.p[0]+side+dx,start.p[1]-reach+sign*dx*tilt,start.p[2]+z);
        joints.push(skull,mandible,0,0);
        weights.push(1-jaw,jaw,0,0);
        dye.push(colour[0]*shade,colour[1]*shade,colour[2]*shade,1);
        for (let m=0; m<morph.length; m++) for (let k=0; k<3; k++) {
          const d=start.d[m][k];
          morph[m].push(d+(end.d[m][k]-d)*pull);
        }
      }
      if (j) index.push(first-2,first,first-1,first-1,first,first+1);
    }
  }
}

// Short beard, laid in tufts down the cheeks and around the chin.
// Choose roots on surface triangles by area. Each lock inherits the
// local jaw and neck weights and all eight expression channels.
function shortBeard(H,skin,mesh,close) {
  const {xyz,joints,weights,dye,morph,index,skull,mandible}=mesh;
  const {position,normal,uv,skinIndex,skinWeight}=skin.attributes;
  const faces=skin.index.array, V=()=>new THREE.Vector3();
  const a=V(), b=V(), c=V(), surface=[], sums=[];
  const smooth=THREE.MathUtils.smoothstep;
  const amount=(x,y)=>{
    const cheek=smooth(2723+x*.73-y,0,139)*smooth(x,136,188);
    const chin=smooth(2671-y,0,87)*(1-smooth(x,180,254));
    const lip=smooth(2677-y,0,48)*(1-smooth(x,28,63));
    const side=smooth(x,446,537)*smooth(3243-y,0,155);
    const edge=2495+.0009*x*x;
    const jaw=smooth(y,edge,edge+95)*(1-smooth(x,524,603));
    return clamp((cheek+.85*chin+.49*lip+.78*side)*jaw);
  };
  let area=0;
  const u=i=>uv.getX(i)*4096-1028, v=i=>uv.getY(i)*4096;
  for (let j=0; j<faces.length; j+=3) {
    const i=faces[j], k=faces[j+1], l=faces[j+2];
    if (v(i)<2350 || v(i)>3380 || Math.abs(u(i))>696) continue;
    const density=amount(Math.abs((u(i)+u(k)+u(l))/3),(v(i)+v(k)+v(l))/3);
    if (density<.01) continue;
    a.fromBufferAttribute(position,i);
    b.fromBufferAttribute(position,k).sub(a);
    c.fromBufferAttribute(position,l).sub(a);
    area+=b.cross(c).length()*density;
    surface.push(j);
    sums.push(area);
  }
  if (!area) return;
  let seed=12783;
  const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
  const bell=()=>rnd()+rnd()-1;
  const p=V(), n=V(), along=V(), tilt=V(), wide=V(), tip=V();
  const neck=H.bones.indexOf('neck_02'), spine=H.bones.indexOf('spine_04');
  const rootBone=[skull,mandible,neck,spine];
  const share=new Float32Array(4), move=morph.map(V);
  const picks=close ? 1127 : 1597;
  for (let r=0,slot=0; r<picks; r++) {
    const at=area*(r+rnd())/picks;
    while (slot<sums.length-1 && sums[slot]<at) slot++;
    const j=surface[slot], h=Math.sqrt(rnd()), t=rnd();
    const w=[1-h,h*(1-t),h*t];
    p.setScalar(0); n.setScalar(0); share.fill(0);
    for (const q of move) q.setScalar(0);
    let s=0,y=0;
    for (let m=0; m<3; m++) {
      const i=faces[j+m];
      s+=w[m]*u(i); y+=w[m]*v(i);
      p.addScaledVector(a.fromBufferAttribute(position,i),w[m]);
      n.addScaledVector(a.fromBufferAttribute(normal,i),w[m]);
      for (let q=0; q<move.length; q++)
        move[q].addScaledVector(a.fromBufferAttribute(skin.morphAttributes.position[q],i),w[m]);
      for (let k=0; k<4; k++) {
        const part=rootBone.indexOf(skinIndex.getComponent(i,k));
        if (part>=0) share[part]+=skinWeight.getComponent(i,k)*w[m];
      }
    }
    const x=Math.abs(s), sign=s<0?-1:1, mask=amount(x,y);
    if (mask<.12 || n.z<-.47) continue;
    share[0]=1-share[1]-share[2]-share[3];
    n.normalize();
    const side=smooth(x,190,510), white=1-smooth(x,90,361);
    const roll=.92*Math.sin(s*.046+y*.018)+.57*Math.cos(s*.021-y*.042);
    const steel=!close && rnd()<.146+.38*white+.19*side+.12*bell();
    const colour=close ? [.011,.007,.004] : steel ? [.192,.178,.166] : [.033,.022,.015];
    const value=.93+.32*bell()+.07*roll;
    const length=(close ? .00064 : .001)*(5.06+2.65*white+.97*side)*(1+.49*bell()+.17*roll)*(.31+.69*mask);
    const lift=(close ? .00075 : .001)*(1.78+1.93*white+1.27*bell());
    const radius=.000089*(1+.39*bell())*(steel ? .61 : 1);
    const curl=.001*(1.58*roll+2.06*bell());
    along.set(sign*(.04+.48*bell()-.17*side),-1,.27*side+.36*bell());
    along.addScaledVector(n,-.64*n.dot(along)).normalize();
    wide.crossVectors(along,n).normalize();
    tilt.copy(wide).applyAxisAngle(along,.77*bell());
    for (let i=0; i<=3; i++) {
      const f=i/3, arc=Math.sin(f*Math.PI);
      tip.copy(p).addScaledVector(n, lift*(f+.58*arc)-.00032)
        .addScaledVector(along,f*length).addScaledVector(wide,curl*Math.sin(5.3*f)*f);
      const width=radius*(.68+.68*arc-.57*f*f), shade=value*(.57+.56*f+.13*arc);
      const first=xyz.length/3;
      for (const k of [-width,width]) {
        a.copy(tip).addScaledVector(tilt,k);
        xyz.push(a.x,a.y,a.z);
        joints.push(...rootBone);
        weights.push(share[0],share[1],share[2],share[3]);
        dye.push(colour[0]*shade,colour[1]*shade,colour[2]*shade,1);
        for (let m=0; m<move.length; m++) morph[m].push(move[m].x,move[m].y,move[m].z);
      }
      if (i) index.push(first-2,first,first-1,first-1,first,first+1);
    }
  }
}


export function makeMouth(H, skin, shared, like, lining, body) {
  const { position, skinIndex, skinWeight, uv } = skin.attributes;
  const xyz = [...lining], joints = [], weights = [], dye = [];
  const ring = (like.length-1)/2;
  const index = [...mouthSeam(H,position.array,skin.index.array,shared,like,lining)];
  const morph = H.morphs.map(()=>[]);
  const shout = H.morphs.indexOf('shout');
  const skull = H.bones.indexOf('head'), mandible = H.bones.indexOf('jaw');

  // Measure the opening after the character sculpt and neutral pose.
  // The upper and lower halves of the cut have separate UV islands.
  let lo=Infinity, hi=-Infinity, y=0, z=0, count=0;
  for (let i=0; i<ring; i++) {
    const x = lining[i*3];
    lo=Math.min(lo,x); hi=Math.max(hi,x);
  }
  const cx=(lo+hi)/2, scale=(hi-lo)/48;
  for (let i=0; i<ring; i++) {
    if (Math.abs(lining[i*3]-cx)<6*scale) {
      y+=lining[i*3+1]; z+=lining[i*3+2]; count++;
    }
  }
  y/=count; z/=count;

  for (let i=0; i<like.length; i++) {
    const id=like[i], inner=i>=ring && i<2*ring;
    const lip=i%ring, side=(lining[lip*3]-cx)/scale;
    const up = uv.getY(like[lip])>2840/4096;
    if (inner) {
      // A widening pouch leaves space behind the lip for the teeth.
      // The gum and floor tuck behind both rows.
      xyz[3*i]=cx+side*scale*.94;
      xyz[3*i+1]=y+scale*(up?11:-12);
      xyz[3*i+2]=z-scale*(23+side*side*.014);
    } else if (i===2*ring) {
      xyz[3*i]=cx; xyz[3*i+1]=y; xyz[3*i+2]=z-49*scale;
    } else {
      xyz[3*i]=lining[3*i]; xyz[3*i+1]=lining[3*i+1]; xyz[3*i+2]=lining[3*i+2];
    }
    for (let c=0; c<4; c++) {
      joints.push(skinIndex.array[4*id+c]);
      weights.push(skinWeight.array[4*id+c]);
    }
    for (let m=0; m<morph.length; m++) {
      const d=skin.morphAttributes.position[m].array;
      if (i===2*ring) morph[m].push(0,0,0);
      else morph[m].push(d[3*id],d[3*id+1],d[3*id+2]);
    }
    if (i<ring) dye.push(.069,.016,.013,0);
    else dye.push(.007,.0015,.0013,0);
  }

  // Local modelling axes in millimetres. Positive Y points up, Z points
  // out. The lower jaw swings back about the hinge at the base of the ear.
  const hinge = H.joint[mandible];
  const cy=(hinge[1]-y)/scale, cz=(hinge[2]-z)/scale;
  const theta=.263, c=Math.cos(theta), s=Math.sin(theta);
  function vertex(x,h,d,lower,rgb,shade) {
    xyz.push(cx+x*scale,y+h*scale,z+d*scale);
    joints.push(lower?mandible:skull,0,0,0); weights.push(1,0,0,0);
    dye.push(rgb[0]*shade,rgb[1]*shade,rgb[2]*shade,0);
    for (let m=0; m<morph.length; m++) {
      if (lower && m===shout) {
        const dh=(h-cy)*(c-1)-(d-cz)*s-2.6;
        const dz=(h-cy)*s+(d-cz)*(c-1)-4.65;
        morph[m].push(0,scale*dh,scale*dz);
      } else morph[m].push(0,0,0);
    }
  }
  function strip(i,j,n) {
    for (let k=0; k<n; k++) {
      const l=(k+1)%n;
      index.push(i+k,i+l,j+k,j+k,i+l,j+l);
    }
  }

  // Two incisors, a canine and a premolar on each side. The incisors
  // have broad nearly flat faces. The canines come down to a point.
  const enamel=[.231,.194,.164];
  const outline=[[-.99,-.48],[-.99,.23],[-.84,.77],[-.59,.94],
    [0,1],[.59,.94],[.84,.77],[.99,.23],[.99,-.48],[.67,-.93],[0,-1],[-.67,-.93]];
  for (const lower of [false,true]) for (const sign of [-1,1]) {
    const radius=lower ? 18.5 : 20.8;
    const widths=lower?[5.3,5.9,6.6,6.5]:[8.1,6.55,7.2,6.5];
    let length=0;
    for (let n=0; n<widths.length; n++) {
      const w=widths[n], a=sign*(length+w*.5)/radius;
      length+=w;
      const dx=Math.cos(a), dz=-Math.sin(a), rear=1-Math.cos(a);
      const depth = -(lower ? 10.1 : 8.67)-radius*rear;
      const offset=sign*(n===1 ? .23 : .14);
      const edge=(lower ? -1.74 : -2.96)+(n===1 ? .52 : 0)-rear*.47+offset;
      const height=(lower?-9.2:10.4)*(n===1 ? .84 : 1);
      const base=xyz.length/3, steps=outline.length;
      const shade=(lower ? .96 : 1.04)*(1-.21*n)*(.99+sign*.026);
      for (const [t,f,thickness,surface] of [[0,.82,.22,.93],[.085,.99,.53,1.1],
        [.4,1,.84,1],[.78,.92,1,.61],[1,.74,.92,.28]]) {
        for (const [u,v] of outline) {
          const cross=u*w*.493*f+offset*(1-t)*.63;
          const bump=v*thickness*(lower?1.7:2.06)-t*.64;
          const fall=(n===2?1.32:.47)*u*u*(1-t)+.28*offset*u;
          const tilt=.23*sign*u*(n===1?-1:1);
          const bevel=clamp(t*1.78+.045);
          const light=clamp(1.06-u*u*.31)*(.62+.38*v)*(1-.63*bevel);
          vertex(radius*Math.sin(a)+cross*dx-bump*dz,
            edge+t*height+(lower?-1:1)*fall+sign*.12*u,
            depth+cross*dz+bump*dx+tilt,lower,enamel,shade*surface*light);
        }
      }
      for (let row=0; row<4; row++) strip(base+row*steps,base+(row+1)*steps,steps);
      for (let k=1; k<steps-1; k++) index.push(base,base+k+1,base+k);
    }
  }
  // The tongue curves into a shallow channel at the centre, with a
  // rounder tip behind the lower incisors. The root falls into shadow.
  const root=xyz.length/3, span=16, depth=9;
  for (let row=0; row<=depth; row++) {
    const t=row/depth, swell=Math.sin(Math.PI*t)**.5;
    for (let j=0; j<span; j++) {
      const angle=Math.PI*2*j/span, u=Math.cos(angle), up=Math.sin(angle);
      const height=-7.15+t*3.77+up*swell*7.7-1.51*Math.exp(-u*u*22);
      const fleck=.92+.15*Math.sin(j*21.99+row*12.3);
      const brightness=(.45+.42*Math.max(up,0))*(1-t*.84)*(1-.28*Math.exp(-u*u*42));
      vertex(16.8*u*swell,height,-14.5-t*27,true,[.205,.065,.052],brightness*fleck);
    }
    if (row) strip(root+(row-1)*span,root+row*span,span);
  }
  const lined=index.length;
  const mesh={xyz,joints,weights,dye,morph,index,skull,mandible};
  if (body==='tuba' || body==='att' || body==='hop' || body==='sec' || body==='pro2') moustache(H,skin,mesh,body);
  if (body==='sec' || body==='pro2') shortBeard(H,skin,mesh,body==='pro2');
  const g=new THREE.BufferGeometry(), vec3=a=>new THREE.Float32BufferAttribute(a,3);
  g.setAttribute('position',vec3(xyz));
  g.setAttribute('inside',new THREE.Float32BufferAttribute(dye,4));
  g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joints,4));
  g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  g.setIndex(index);
  g.computeVertexNormals();
  g.morphAttributes.position=morph.map(vec3);
  g.morphTargetsRelative=true;
  // Skip the individual hairs behind a closed visor or well beyond
  // speaking distance. Teeth and lips keep the same expression.
  if (lined===index.length) return {near:g,far:g};
  const far=new THREE.BufferGeometry();
  for (const [k,v] of Object.entries(g.attributes)) far.setAttribute(k,v);
  far.setIndex(g.index);
  far.setDrawRange(0,lined);
  far.morphAttributes=g.morphAttributes;
  far.morphTargetsRelative=true;
  return {near:g,far};
}
