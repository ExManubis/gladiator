// Shield fittings in the grip frame used in hero.js. Dimensions follow
// kit_arms.py and docs/KIT.md. Stitching, repairs and tooling are inferred.
import * as T from 'three/webgpu';
import {attribute, texture, mix, vec3, float, normalViewGeometry, mx_noise_float} from 'three/tsl';

const specs = {
  murmillo:[.40,.51,.50,13], secutor:[.40,.51,.50,41],
  provocator:[.36,.43,.46,71], thraex:[.33,.275,.34,97],
  hoplomachus:[.185,.185,0,145]
};
const {sin,cos,PI,hypot}=Math;
const tau=2*PI;
const plates=new Map();

// A small single-channel wear mask for each painted device. Project in
// developed board space so that the slash follows the curvature at the rim.
function scuffs(kind) {
  if (plates.has(kind)) return plates.get(kind);
  const [w,h,,seed]=specs[kind], size=1024;
  let state=seed;
  const random=()=> (state=Math.imul(state,1664525)+1013904223>>>0)/4294967296;
  const pixels=new Uint8Array(size*size);
  function stroke(x,y,dx,dy,width,value) {
    const n=Math.ceil(hypot(dx,dy)*1700);
    for(let i=0;i<n;i++) {
      const t=i/n, r=width*(.4+random())*sin(PI*t);
      const u=Math.round((.5+.5*(x+t*dx)/w)*size),v=Math.round((.5+.5*(y+t*dy)/h)*size);
      for(let j=-Math.floor(r);j<=r;j++) for(let k=-Math.floor(r);k<=r;k++) {
        if(j*j+k*k>r*r || u+k<0 || u+k>=size || v+j<0 || v+j>=size) continue;
        const a=(v+j)*size+u+k;
        pixels[a]=Math.max(pixels[a],value);
      }
    }
  }
  for(let i=0;i<24;i++) {
    const x=(random()-.5)*2*w, y=(random()-.36)*2*h;
    const dx=(random()-.5)*.24,dy=-.02-random()*.16;
    stroke(x,y,dx,dy,2.4,132);
    stroke(x,y,dx,dy,1.1,255);
    stroke(x+.005,y,dx*.88,dy*.88,.65,95);
  }
  for(let i=0;i<110;i++) {
    const x=(random()>.5?1:-1)*w*(.94+.06*random()), y=(random()*2-1)*h;
    stroke(x,y,(random()-.5)*.05,.006+random()*.04,3,118);
  }
  const map=new T.DataTexture(pixels,size,size,T.RedFormat);
  map.generateMipmaps=true; map.minFilter=T.LinearMipmapLinearFilter; map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  plates.set(kind,map);
  return map;
}

// Called inside the existing kit shader, before arena light, dust and blood.
export function shieldFinish(kind,board,k,col,rough,metal) {
  const pos=attribute('shieldFace','vec4'), uv=pos.xy, back=pos.z;
  const grain=mx_noise_float(vec3(uv.mul(board?145:83),specs[kind][3])).toVar();
  const patch=mx_noise_float(vec3(uv.mul(11),specs[kind][3])).toVar();
  const wear=texture(scuffs(kind),uv).r.mul(back.oneMinus()).toVar();
  const bronze=metal.smoothstep(.35,.8);
  const oxide=patch.mul(.65).add(grain.mul(.35)).smoothstep(.15,.64).mul(bronze);
  const tone=patch.mul(.21).add(grain.mul(.12)).add(1).mul(pos.w);
  if (kind==='hoplomachus') {
    // The bright repoussé on the outer face must not repeat under the fist.
    col=mix(col,vec3(.36,.19,.075).mul(grain.mul(.12).add(1)),back);
    k.normalNode=mix(k.normalNode,normalViewGeometry,back).normalize();
    rough=mix(rough,float(.55),back);
  }
  col=col.mul(tone).mul(mix(vec3(1),vec3(.36,.66,.72),oxide.mul(.87)));
  const chip=mix(vec3(.48,.26,.092),vec3(.064,.029,.012),wear.smoothstep(.53,.86));
  col=mix(col,mix(chip,vec3(.78,.52,.22),bronze),wear.mul(2.5).clamp(0,1).mul(.87));
  rough=rough.add(oxide.mul(.24)).add(grain.mul(.09)).sub(wear.mul(bronze).mul(.24)).clamp(.17,.95);
  return [col,rough];
}

let trim;
export function dressShield(root,kind,far,inPlace) {
  const spec=specs[kind], shield=root.getObjectByName('shield');
  if (!spec || !shield) return;
  const [w,h,R,seed]=spec, round=!R;
  const grip=shield.getObjectByName('grip_l');
  const local=new T.Matrix4().makeRotationX(-22*PI/180).multiply(new T.Matrix4().makeRotationZ(PI/2)).multiply(grip.matrixWorld.clone().invert());
  const p=new T.Vector3(),n=new T.Vector3();
  shield.traverse(m=>{
    if(!m.isMesh) return;
    const M=local.clone().multiply(m.matrixWorld), g=m.geometry, a=g.attributes;
    const data=new Float32Array(a.position.count*4);
    for(let i=0;i<a.position.count;i++) {
      p.fromBufferAttribute(a.position,i).applyMatrix4(M);
      n.fromBufferAttribute(a.normal,i).transformDirection(M);
      const x=round?p.x:R*Math.atan2(p.x,R+.03-p.z),y=p.y;
      const back=round ? +(n.z<-.24 && p.z>.019 && hypot(x,y)<.185 && a.uv.getX(i)>.55 && a.uv.getY(i)>.59) : +(m.name==='board');
      const d=round?w-hypot(x,y):Math.min(w-Math.abs(x),h-Math.abs(y));
      const ao=1-.32*Math.exp(-Math.abs(d)/.018)-.16*Math.exp(-Math.abs(y)/.045)*back;
      data.set([.5+.5*x/w,.5+.5*y/h,back,ao],4*i);
    }
    g.setAttribute('shieldFace',new T.BufferAttribute(data,4));
  });
  // Batch all relief into one mesh. Keep the original contact hull and UVs.
  const positions=[],colors=[],indices=[],metals=[];
  const brass=0xb88749, edge=0xd2a561, hide=0x58321e, thread=0xc49863, iron=0x594332;
  const c=new T.Color();
  function point(x,y,z,color,light,metal) {
    positions.push(x,y,z);
    c.setHex(color).multiplyScalar(light);
    colors.push(c.r,c.g,c.b); metals.push(metal);
  }
  // Sweep a closed profile, with the first two axes spanning the section.
  function sweep(count,sides,fn) {
    const start=metals.length;
    for(let i=0;i<=count;i++) for(let j=0;j<sides;j++) {
      fn(i/count,tau*j/sides,i,j);
      if(!i) continue;
      const a=start+i*sides+j,b=start+i*sides+(j+1)%sides;
      indices.push(a-sides,b-sides,a,b-sides,b,a);
    }
  }
  const steps=far?10:24;
  function rivet(x,y,z,r,dir=-1) {
    sweep(5,far?6:12,(t,a)=>{
      const radius=r*[1,1,.77,.71,.47,0][Math.round(5*t)];
      point(x+radius*cos(a),y+radius*sin(a)*dir,z+dir*r*t*.7,t<.4?iron:edge,.6+.52*t,.83);
    });
  }
  function ring(radius,z,r,color,flat=1) {
    sweep(far?44:104,far?5:9,(t,a)=>{
      const k=radius+r*cos(a);
      point(k*cos(t*tau),k*sin(t*tau)*flat,z-r*sin(a),color,.84+.15*cos(33*t),.84);
    });
  }
  // Compressed leather turns with rubbed edges over the wooden crossbar.
  const span=round?.037:.051,rad=round?.012:.018,loops=round?8:11;
  for(let i=0;i<loops;i++) sweep(4,steps,(t,a)=>{
    const x=span*((i+t)*2/loops-1)+.0018*cos(a);
    const r=rad+.001*[0,.65,.76,.53,0][Math.round(t*4)];
    point(x,r*cos(a),r*sin(a)+(round?.04*(Math.abs(x)/.08)**3:0),hide,
      [.36,1.25,1,.83,.44][Math.round(t*4)]*(1+.14*sin(i*seed+a)),.02);
  });
  for (const sign of [-1,1]) {
    sweep(4,steps,(t,a)=>{
      const x=sign*(span+.004)+.009*(t-.5),r=rad+.001*[0,1.2,1.2,1,0][Math.round(t*4)];
      point(x,r*cos(a),r*sin(a)+(round?.04*(Math.abs(x)/.08)**3:0),brass,.75+.27*sin(t*PI),.9);
    });
  }
  if(round) {
    ring(.178,.020,.0023,brass);
    ring(.154,.021,.0015,iron);
    ring(.147,.030,.0018,brass);
    ring(.18,.024,.002,edge);
    for(let i=0;i<16;i++) rivet(.166*cos(i*tau/16),.166*sin(i*tau/16),.021,.0034);
    for(const x of [-.08,.08]) rivet(x,0,.041,.009);
    for(const y of [-.049,.049]) for(const x of [-.14,-.116]) rivet(x,y,.012,.004);
  } else {
    const surface=x=>.03+Math.sqrt(R*R-x*x)-R;
    ring(.058,.018,.003,iron);
    // Seat a rolled bead against the curved boss flange.
    sweep(92,7,(t,a)=>{
      const r=.075+.0024*cos(a),x=r*cos(t*tau);
      point(x,r*sin(t*tau),surface(x)+.004-.0024*sin(a),brass,.84+.11*sin(34*t),.9);
    });
    for(const side of [-1,1]) {
      for(const y of [-.085,.085]) rivet(side*.094,y,surface(.094)-.015,.009);
      for(const x of [.079,.128]) rivet(side*x,0,-.013,.0055);
      // Straps binding the bar to the laminated board.
      const x=side*.106;
      sweep(16,6,(t,a)=>{
        const y=.051*(2*t-1),z=Math.min(surface(x)-.01,-.016+.000057*(y*1000)**2);
        point(x+.013*cos(a),y,z-.003*sin(a),hide,.8+.24*cos(a),.04);
      });
      if (!far) for(const offset of [-.009,.009]) for(let i=0;i<10;i++) {
        sweep(3,4,(t,a)=>{
          const y=(i-4.5)*.009+.005*(t-.5);
          const z=Math.min(surface(x)-.01,-.016+.000057*(y*1000)**2);
          point(x+offset+.0007*cos(a),y,z-.0028-.0007*sin(a),thread,.78,.02);
        });
      }
      for(const y of [-.041,.041]) rivet(x,y,surface(x)-.013,.005);
    }
    // Rawhide return and running stitch follow the original curved board.
    function onBoard(u,y,depth,color,light,metal=0) {
      point((R-depth)*sin(u/R),y,.03+(R-depth)*cos(u/R)-R,color,light,metal);
    }
    for(const sign of [-1,1]) for(const horizontal of [false,true]) {
      const length=(horizontal?w:h)-.017, limit=horizontal?h:w;
      const line=(a,d,z,color,l)=>onBoard(horizontal?a:sign*(limit-d),horizontal?sign*(limit-d):a,z,color,l);
      sweep(48,10,(t,a)=>{
        const d=.012+.010*cos(a);
        line((2*t-1)*length,d,.010+.004*sin(a),hide,.86+.22*cos(t*33+seed)+.12*sin(a));
      });
      const count=Math.floor(2*length/.017);
      for(let i=0;i<count;i++) {
        const a=(i+.5)*2*length/count-length;
        if(!far) sweep(3,4,(t,b)=>line(a+.010*(t-.5),.012+.0012*cos(b)+.003*(t-.5),
          .014+.0012*sin(b)+.001*sin(t*PI),thread,.73+.22*sin(t*PI)));
        if(i%6===2) {
          const u=horizontal?a:sign*(limit-.012), y=horizontal?sign*(limit-.012):a;
          rivet((R-.014)*sin(u/R),y,.03+(R-.014)*cos(u/R)-R,.0048);
        }
      }
    }
    // Short, peened repair staples across a split in the upper boards.
    const u=(seed%3-1)*w*.36+.037;
    for(let i=0;i<3;i++) {
      const y=h*.83+i*.019;
      sweep(6,6,(t,a)=>onBoard(u+.034*(t-.5),y+.002*cos(a),.009+.002*sin(a)+.002*sin(PI*t),iron,.87,.75));
      for(const s of [-1,1]) {
        const x=(R-.01)*sin((u+s*.016)/R);
        rivet(x,y,surface(x)-.011,.0036);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('fitting',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('alloy',new T.Float32BufferAttribute(metals,1));
  geo.setIndex(indices); geo.computeVertexNormals();
  geo.applyMatrix4(local.multiply(shield.matrixWorld).invert());
  if(!trim) {
    const mat=new T.MeshStandardNodeMaterial({side:T.DoubleSide});
    const fibre=mx_noise_float(attribute('position','vec3').mul(vec3(650,330,450)));
    const base=attribute('fitting','vec3').mul(fibre.mul(.26).add(1)), metal=attribute('alloy','float'), rough=float(.63).sub(metal.mul(.29));
    mat.colorNode=base; mat.roughnessNode=rough; mat.metalnessNode=metal;
    trim=inPlace(mat,base,{rough,metal});
  }
  const fitting=new T.Mesh(geo,trim);
  fitting.name='shield fittings'; fitting.castShadow=fitting.receiveShadow=true;
  // Detail switching swaps a mesh parent’s transform. Keep the parent
  // separate from the shield root, which is positioned by the hand.
  const mount=new T.Group();
  mount.name='shield_trim';
  mount.add(fitting);
  shield.add(mount);
}
