import * as THREE from 'three/webgpu';

// The scan has a different lid height on each eye. Fit each opening in
// millimetres relative to its own pivot. The first pair moves the lower
// waterline, the second pair opens the upper lid. Left, right in each case.
const cut = {
  att:  [-2.2, -2.15, -1.23, -1.20],
  att0: [-2.6, -2.35, -.95, -1.08],
  att3: [-2.8, -2.51, -.86, -1.00],
  att2: [ .68,   .46,  .31,   .25],
  ref:  [ .24,   .87,  .26,   .47],
  ref2: [-1.1,  -.56,  .22,   .40],
  ret:  [-1.60,-1.38, -.43, -.38],
  hop:  [-1.11,-.68,  .21,   .20],
  mur2: [-.13,  -.24,  .22,   .21],
  sec:  [-.73,  -.27,  .15,   .19],
  pro:  [-.58,  -.27,  .14,   .23],
  pro2: [-.41,  -.31,  .14,   .16],
  horn: [-2.81, -2.63, -.93, -1.02],
  horn2:[ .59,   .32,  .02,   .06],
  tuba: [-2.67, -2.52, -.96, -1.02],
  mur:  [ .12,   .04,  .02,   .06],
  thr:  [-.74, -.33,  .23,   .19],
};
const smooth = x => x<=0 ? 0 : x>=1 ? 1 : x*x*(3-2*x);

// The blink deltas are sparse in the file. Bend both endpoints around
// the ball and give the in-between pose the extra height of the arc.
// A linear interpolation alone allows the cornea through on the way down.
export function setLids(H, body, pos) {
  const shape = cut[body];
  const ids = H.get('mi_blink'), blink = H.get('md_blink', H.morphScale);
  const arc = new Float32Array(pos.length);
  if (!shape) return {blink,arc};
  const map = new Int32Array(pos.length/3).fill(-1);
  for (let i=0; i<ids.length; i++) map[ids[i]] = i*3;
  const radius = .012*H.eyeScale;
  for (let i=0; i<pos.length; i+=3) {
    const side = pos[i]>0 ? 0 : 1, c = side ? H.eye.r : H.eye.l;
    const x = pos[i]-c[0], y = pos[i+1]-c[1], z = pos[i+2]-c[2];
    if (Math.abs(x)>.016 || Math.abs(y)>.018 || z<0 || z>.022) continue;
    const j = map[i/3];
    const dy = j<0 ? 0 : blink[j+1], dz = j<0 ? 0 : blink[j+2];
    const upper = dy<-.00032;
    const bow = smooth((.0135-Math.abs(x))/.0108);
    const zone = smooth((.017-Math.abs(y))/.011)*smooth((z-.002)/.006);
    const amount = bow*zone*.001/radius;
    if (!amount) continue;
    const base = shape[side]*amount;
    const angle = upper ? shape[side+2]*amount : y<.0025 ? base : 0;
    const shut = upper ? angle+(base-angle)*smooth(-dy/.0052) : angle;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const yy = y*cos+z*sin, zz = z*cos-y*sin;
    pos[i+1] = c[1]+yy;
    pos[i+2] = c[2]+zz;
    if (j>=0) {
      const s = Math.sin(shut), k = Math.cos(shut);
      let sy = (y+dy)*k+(z+dz)*s, sz = (z+dz)*k-(y+dy)*s;
      if (upper) {
        // Keep the outside corners up as the two lids meet and let
        // the skin roll a fraction over the front of the tear film.
        const sideLift = smooth((Math.abs(x)-.003)/.008);
        sy += .00155*sideLift*smooth(-dy/.004);
        sz += (.00033+.00022*sideLift)*smooth(-dy/.003);
        const d = Math.hypot(blink[j],sy-yy,sz-zz);
        const rise = d*d/(8*radius);
        arc[i+2] = rise*(1+.45*bow)*smooth((z-.001)/.004);
      }
      blink[j+1] = sy-yy;
      blink[j+2] = sz-zz;
    }
  }
  return {blink,arc};
}

// Only the fold above the eye follows the frown. On the original
// sculpt the outer corner followed the brow down and turned in on
// itself when a blink and a frown coincided.
export function holdLid(H,pos,ids,d) {
  for (let j=0; j<ids.length; j++) {
    const i=ids[j]*3, c=pos[i]>0 ? H.eye.l : H.eye.r;
    const x=pos[i]-c[0], y=pos[i+1]-c[1], z=pos[i+2]-c[2];
    if (y>.019 || Math.abs(x)>.021 || z<-.004) continue;
    const r=Math.hypot(x,y,z);
    const skin=smooth((.019-r)/.006)*smooth((.015-y)/.008);
    const keep=1-.94*skin;
    for (let k=0; k<3; k++) d[j*3+k]*=keep;
  }
}

// Eyelid loops in the common head topology, from tear duct to temple.
// Hair sprouts from the front edge of the tarsus. A fine ochre strip
// inside the lower rim catches the light along the tear meniscus.
const TOP = [2623,2622,2621,2620,2619,2618,2617,2616,2615,2614];
const LOW = [1441,1442,1443,2231,1444,1445,1446,1448];

export function lashes(H,pos,blink,arc,squint) {
  const xyz=[],delta=[],bend=[],pinch=[],rgb=[],index=[];
  const hd = H.joint[H.bones.indexOf('head')];
  let seed = 41;
  const rnd = () => (seed = seed*16807%2147483647)/2147483647;
  const hair = [.006,.003,.0019], rim = [.097,.032,.024];
  for (const sign of [1,-1]) for (const upper of [true,false]) {
    const path = upper ? TOP : LOW;
    const curve = src => {
      const points = path.map(id => new THREE.Vector3().fromArray(src,3*(id+(sign<0 ? 2910 : 0))));
      return new THREE.CatmullRomCurve3(points,false,'catmullrom',.42);
    };
    const roots=curve(pos), shut=curve(blink), mid=curve(arc), tight=curve(squint);
    const sample = t => {
      const p=roots.getPoint(t), d=shut.getPoint(t), b=mid.getPoint(t);
      return {x:p.x-hd[0],y:p.y-hd[1],z:p.z-hd[2],d,b,tight:tight.getPoint(t)};
    };
    const vertex = (p,x,y,z,fall,c) => {
      xyz.push(p.x+x,p.y+y,p.z+z);
      delta.push(p.d.x,p.d.y+fall,p.d.z);
      bend.push(p.b.x,p.b.y,p.b.z);
      pinch.push(p.tight.x,p.tight.y,p.tight.z);
      rgb.push(...c);
    };
    const join = () => {
      const i = xyz.length/3-4;
      index.push(i,i+1,i+2,i+1,i+3,i+2);
    };
    for (let i=0; i<=36; i++) {
      const s=i/36, p=sample(.02+.96*s), edge = Math.sin(Math.PI*s)**.4;
      const w = (upper ? .00027 : .00016)*edge;
      const c = upper ? hair : rim;
      vertex(p,0,-w,.00017,0,c);
      vertex(p,0,w,.00024,0,c);
      if (i) join();
    }
    const count = upper ? 94 : 37;
    for (let i=0; i<count; i++) {
      const t = (i+rnd())/count;
      const p = sample(.12+.86*t);
      const full = (.3+.70*Math.sin(Math.PI*t*.83))*(.72+.48*rnd());
      const length = full*(upper ? .0056 : .0021);
      const radius = (.60+.62*rnd())*(upper ? .000079 : .000041);
      const fan = sign*(t*.8-.23+.38*(rnd()-.5));
      const curl = .36+.31*rnd();
      for (let j=0; j<4; j++) {
        const u=j/3, v=length*u;
        const x=fan*v, y=upper ? .00013+v*(curl*u-.063) : -.00043-v*(.43+.4*u);
        const z=v*(1-.18*u)+.00013, w=radius*(1-.91*u);
        const fall = upper ? -.59*v : 0;
        vertex(p,x-w,y,z,fall,hair);
        vertex(p,x+w,y,z,fall,hair);
        if (j) join();
      }
    }
  }
  const geo=new THREE.BufferGeometry(), attr = a => new THREE.Float32BufferAttribute(a,3);
  geo.setAttribute('position',attr(xyz));
  geo.setAttribute('tarsus',attr(rgb));
  geo.setIndex(index);
  geo.computeVertexNormals();
  geo.morphAttributes.position = [attr(delta),attr(bend),attr(pinch)];
  geo.morphTargetsRelative = true;
  return geo;
}
