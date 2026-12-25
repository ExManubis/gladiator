// Short cuts for the men seen at speaking distance. Trace each guide
// over the actual head, separate its locks and let the loose hairs
// escape at the edge. One geometry per body, one shared strand atlas.
import * as THREE from 'three/webgpu';
import { attribute, float, mix, modelViewMatrix, positionGeometry, positionLocal, smoothstep, texture, userData, uv, varying, vec2, vec3, vec4 } from 'three/tsl';

// Lengths and lift are in millimetres. Part and bend are in radians.
const CUT = {
  att3: {seed:4711, top:49, side:26, nape:24, lift:12.0, part:.58, bend:.89},
  att2: {seed:192, top:17, side:10, nape:10, lift:14.2, part:.07, bend:1.6, coil:true},
  att:  {seed:722, top:40, side:20, nape:18, lift:9.6, part:-.31, bend:1.04},
  att0: {seed:819, top:37, side:25, nape:24, lift:9.7, part:-.28, bend:.82},
  ref:  {seed:521, top:42, side:27, nape:22, lift:6.4, part:.86, bend:.54},
  ref2: {seed:319, top:54, side:34, nape:30, lift:16.5, part:-.44, bend:.89},
  hop:  {seed:147, top:21, side:16, nape:18, lift:15.7, part:.1, bend:1.3, coil:true},
  mur2: {seed:529, top:52, side:27, nape:32, lift:10.1, part:-.63, bend:.93},
  sec:  {seed:149, top:48, side:31, nape:36, lift:15.7, part:-.46, bend:1.51},
  pro:  {seed:231, top:22, side:14, nape:15, lift:8.1, part:.54, bend:1.16},
  pro2: {seed:330, top:9, side:5.7, nape:8, lift:6.6, part:.1, bend:1.16, coil:true},
  horn: {seed:1621, top:53, side:44, nape:43, lift:20.9, part:-.41, bend:1.21},
  horn2:{seed:482, top:10, side:8, nape:9, lift:8.6, part:.1, bend:1.43, coil:true},
  tuba: {seed:813, top:41, side:27, nape:28, lift:17.2, part:.22, bend:1.41},
  thr:  {seed:917, top:34, side:20, nape:21, lift:13.5, part:.04, bend:1.41},
  mur:  {seed:772, top:11.2, side:6.8, nape:7.8, lift:6.85, part:.1, bend:1.32, coil:true},
  ret:  {seed:471, top:42, side:26, nape:21, lift:14.5, part:.225, bend:1.22},
};
export const hasLocks = body => Object.hasOwn(CUT,body);
const V = () => new THREE.Vector3();
const { lerp, smoothstep: smooth, clamp } = THREE.MathUtils;
const tau = Math.PI*2;
function random(seed) {
  return () => (seed=seed*16807%2147483647)/2147483647;
}

// Fit a plane to the points within 14 mm. Weight decreases to zero
// at the edge, so a lock can follow the skull across triangle edges.
class Scalp {
  constructor(pos,normal,near,shadow) {
    this.pos=pos;
    // Keep the existing orbital and chest modelling in the same
    // channel. Its skin shader has a wider range for bare heads.
    this.shadow=shadow;
    for (let i=3; i<shadow.length; i+=4) shadow[i]=Math.round(shadow[i]*.32);
    this.normal=normal;
    this.cells=new Map();
    for (const i of near) {
      const key=this.key(pos[i],pos[i+1],pos[i+2]);
      if (!this.cells.has(key)) this.cells.set(key,[]);
      this.cells.get(key).push(i);
    }
  }
  key(x,y,z) {
    return (Math.floor(x/.014)+512)*1048576+(Math.floor(y/.014)+512)*1024+Math.floor(z/.014)+512;
  }
  // Soft occlusion under the hair follows the tips rather than the
  // painted hairline on the base scan. Use one sample per two rows.
  shade(p,power) {
    const {pos,cells,shadow}=this, x=p.x, y=p.y-.0033, z=p.z;
    const cell=this.key(x,y,z);
    for (let a=-1; a<=1; a++) for (let b=-1; b<=1; b++) for (let c=-1; c<=1; c++) {
      const bucket=cells.get(cell+1048576*a+1024*b+c);
      if (!bucket) continue;
      for (const i of bucket) {
        const d=((pos[i]-x)**2+(pos[i+1]-y)**2+(pos[i+2]-z)**2)/(.014*.014);
        if (d>=1) continue;
        const j=i/3*4+3;
        shadow[j]=Math.max(shadow[j],Math.floor(power*(1-d)**2));
      }
    }
  }
  project(p,n) {
    const {pos,normal,cells}=this, cell=this.key(p.x,p.y,p.z);
    let sum=0, h=0, x=0, y=0, z=0;
    for (let a=-1; a<=1; a++) for (let b=-1; b<=1; b++) for (let c=-1; c<=1; c++) {
      const bucket=cells.get(cell+1048576*a+1024*b+c);
      if (!bucket) continue;
      for (const i of bucket) {
        const u=p.x-pos[i], v=p.y-pos[i+1], w=p.z-pos[i+2];
        const d=(u*u+v*v+w*w)/(.014*.014);
        if (d>=1) continue;
        const k=(1-d)**3;
        sum+=k;
        h+=k*(u*normal[i]+v*normal[i+1]+w*normal[i+2]);
        x+=k*normal[i]; y+=k*normal[i+1]; z+=k*normal[i+2];
      }
    }
    if (sum<1e-4) return false;
    n.set(x,y,z).normalize();
    p.addScaledVector(n,-h/sum);
    return true;
  }
}

// Draw from the area of each triangle, keeping the roots evenly
// distributed even where the forehead has many more vertices.
function roots(pos,idx,hair,rnd) {
  const faces=[], sums=[];
  const a=V(), b=V(), c=V();
  let total=0;
  for (let i=0; i<idx.length; i+=3) {
    const x=idx[i], y=idx[i+1], z=idx[i+2];
    if (hair[x]+hair[y]+hair[z]<19) continue;
    a.fromArray(pos,x*3);
    b.fromArray(pos,y*3).sub(a);
    c.fromArray(pos,z*3).sub(a);
    total+=b.cross(c).length();
    faces.push(i);
    sums.push(total);
  }
  return (t,p) => {
    let lo=0, hi=faces.length-1;
    while (lo<hi) {
      const m=(lo+hi)>>1;
      if (sums[m]<t*total) lo=m+1;
      else hi=m;
    }
    const i=faces[lo], x=idx[i], y=idx[i+1], z=idx[i+2];
    const u=Math.sqrt(rnd()), v=rnd();
    const A=1-u, B=u*(1-v), C=u*v;
    p.fromArray(pos,x*3).multiplyScalar(A);
    p.addScaledVector(b.fromArray(pos,y*3),B);
    p.addScaledVector(c.fromArray(pos,z*3),C);
    return (hair[x]*A+hair[y]*B+hair[z]*C)/255;
  };
}

// Hero locks are hand combed in eye space (mm). The tips of the
// fringe curl round in front of the forehead, clear of the eyebrows.
// Each guide is followed by a handful of finer, shorter neighbours.
const FRINGE = {
  hop: [
    [6, [ 5,73,-4],[ 1,79,10],[-5,75,15],[-7,63,18],[-2,55,22],[ 5,56,22],[10,62,20],[ 7,69,18],[ 1,67,22],[-2,62,24]],
    [4, [-6,69,-4],[-7,72, 9],[-8,67,14],[-4,62,16],[ 3,63,17],[ 6,69,21],[ 2,73,17],[-5,69,16]],
    [3, [27,64,-6],[22,76, 8],[16,70,12],[15,63,18],[22,58,14],[27,62,17],[25,68,16],[16,66,21]],
    [5, [-22,71,-8],[-18,76,5],[-15,72,9],[-11,61,13],[-17,58,18],[-24,59,15],[-24,64,14],[-20,67,17]],
    [4, [42,65,-10],[34,71, 0],[29,65, 8],[32,60, 9],[39,60, 7],[40,67, 6],[36,70, 4]],
    [3, [-43,65,-9],[-36,73,0],[-31,66,8],[-36,57,9],[-40,58,5],[-42,62,4],[-38,66,7]],
  ],
  mur2: [
    [6, [-73,22,-70],[-78,15,-69],[-81, 5,-71],[-81,-5,-73],[-79,-8,-82]],
    [6, [-72,18,-65],[-78,10,-70],[-80, 2,-76],[-82,-3,-88],[-83, 4,-97]],
    [5, [-74,13,-77],[-80, 7,-78],[-83, 1,-85],[-83,-1,-97],[-82, 5,-107]],
    [6, [-76,16,-92],[-82,10,-95],[-83, 4,-102],[-82, 1,-114],[-82, 1,-125]],
    [5, [-75,11,-106],[-82,12,-114],[-83, 6,-119],[-82,-1,-125],[-79,-5,-128]],
    [4, [ 73,22,-70],[ 78,15,-69],[ 81, 5,-71],[ 81,-5,-73],[ 79,-8,-82]],
    [7, [ 72,18,-65],[ 78,10,-70],[ 80, 2,-76],[ 82,-3,-88],[ 83, 4,-97]],
    [7, [ 74,13,-77],[ 80, 7,-78],[ 83, 1,-85],[ 83,-1,-97],[ 82, 5,-107]],
    [6, [ 76,16,-92],[ 82,10,-95],[ 83, 4,-102],[ 82, 1,-114],[ 82, 1,-125]],
    [5, [ 75,11,-106],[ 82,12,-114],[ 83, 6,-119],[ 82,-1,-125],[ 79,-5,-128]],
    [6, [29,76,-14],[21,92, 0],[13,90,16],[ 1,84,21],[-15,82,19],[-25,78,17],[-32,74,16]],
    [4, [15,80,-13],[ 9,91, 2],[ 1,87,16],[-16,77,20],[-28,70,21],[-25,54,24],[-14,49,26],[-11,57,22],[-13,61,24]],
    [2, [22,85,-11],[13,96, 7],[ 0,87,18],[-13,76,21],[-22,65,21],[-20,57,24],[-13,54,27],[-7,58,25]],
    [5, [-22,78,-7],[-13,86,9],[-19,88,16],[-32,80,11],[-42,74,8],[-46,68,6],[-42,63,7]],
    [5, [-28,70,-12],[-33,78,2],[-29,78,8],[-33,67,13],[-44,60,8],[-52,57,3],[-56,60,0]],
    [6, [21,76,-6],[29,84,11],[36,85,11],[43,73,4],[51,70,-3],[55,71,-9]],
    [6, [ 5,74,-4],[ 1,85,10],[13,90,17],[24,87,15],[33,80,11],[39,71,7],[37,62,12]],
    [3, [44,71,-10],[36,73, 1],[41,65,9],[50,60, 2],[55,61,-4],[56,66,-12]],
    [3, [-14,77,-6],[-15,84,11],[-26,93,13],[-38,89,6],[-47,75,-2],[-43,66,2]],
  ],
  sec: [
    [5, [17,77,-15],[10,87,-1],[-2,81,3],[-1,72,8],[ 9,64,11],[15,63,12],[19,70,10],[14,75,11],[10,70,13]],
    [3, [25,75,-18],[21,88,-6],[10,86,8],[10,74,9],[19,71,7],[24,77,5],[21,81,7],[16,74,8]],
    [4, [-19,79,-19],[-21,88,-5],[-31,78,4],[-39,72,4],[-36,64,6],[-29,62,9],[-26,68,8]],
    [4, [-14,72,-13],[-12,81, 3],[-18,76,8],[-22,62,8],[-15,55,14],[-9,56,15],[-11,61,17],[-16,64,14]],
    [5, [24,75,-19],[14,81,-2],[ 6,82, 5],[-5,74,10],[-5,67, 9],[ 1,62,11],[ 7,65, 9],[ 5,72, 7],[-2,72,11]],
    [5, [13,77,-13],[22,81,-4],[20,74, 6],[12,64,10],[14,60, 9],[19,61, 8],[24,67, 6],[21,71, 3]],
    [6, [-7,78,-16],[-16,83,-1],[-20,76,5],[-18,67,8],[-11,61,9],[-6,64,11],[-7,70,8],[-10,72,11]],
    [4, [-28,78,-14],[-36,80,-7],[-38,73,3],[-32,66,8],[-25,68, 7],[-21,76,5],[-28,79,6]],
    [6, [29,78,-16],[39,79,-6],[45,72,-5],[39,68,1],[32,69,4],[32,76,1],[37,75,1]],
    [3, [-43,65,-20],[-44,73,-13],[-50,70,-12],[-59,62,-9],[-61,55,-12],[-57,53,-10],[-54,62,-6]],
    [5, [11,88,-21],[18,96,-11],[13,89,-1],[0,85,5],[-16,81,4],[-28,74,1]],
  ],
  pro: [
    [3, [20,85,-24],[13,90,-12],[4,87,-1],[-1,80,4],[ 5,72,5],[ 9,68,6],[12,71,7]],
    [2, [-14,85,-19],[-6,91,-8],[4,83,-4],[7,77,2],[ 6,69,6],[ 1,67,7],[-2,72,6]],
    [2, [19,79,-19],[14,86,-7],[16,80,-1],[22,76,3],[28,71,1],[29,66,2]],
    [2, [-26,81,-21],[-21,88,-9],[-19,79,1],[-11,74,3],[-7,70,6],[-8,67,7]],
  ],
  horn: [
    [8, [ 30,89,-10],[24,96,10],[ 12,88,16],[ -4,78,22],[-13,63,21],[-10,52,21],[-13,37,26],[-23,29,25],[-29,33,24]],
    [9, [ 11,95,-18],[ 4,94,12],[ -9,85,19],[-21,69,20],[-23,56,22],[-18,46,22],[-21,35,25],[-28,32,25],[-33,34,21]],
    [7, [ 12,94,-18],[ 3,96,10],[-18,79,16],[-26,62,20],[-23,51,21],[-19,38,25],[-32,27,25],[-37,18,22],[-35,13,22]],
    [4, [ -4,84,-20],[-12,94,8],[-29,80,11],[-33,63,15],[-31,54,18],[-34,41,20],[-41,35,17],[-45,42,19]],
    [5, [ 25,91,-12],[10,98,8],[  6,88,15],[  3,75,18],[  6,62,22],[ 11,58,22],[ 10,54,21]],
    [4, [-11,86,-23],[-27,93,0],[-46,79,4],[-49,60,8],[-44,51,12],[-42,45,17],[-46,37,14],[-55,35,10],[-58,23,5]],
    [4, [-40,72,-22],[-56,76,-12],[-60,60,-4],[-51,41,4],[-52,31,9],[-58,22,6],[-66,15,-9],[-62,10,-16]],
    [4, [  3,86,-18],[ 16,99,5],[ 28,95,9],[ 39,80,5],[47,73,-2],[53,63,-7],[62,55,-16]],
    [4, [ 11,85,-19],[ 24,92,7],[ 41,85,5],[ 48,76,1],[52,68, 0],[47,60,1],[58,49,-6],[65,43,-17]],
  ],
  tuba: [
    [5, [ 23,96,-22],[ 31,97, 3],[ 32,81,12],[ 25,69,14],[ 11,66,21],[  9,78,22],[ 16,83,20],[ 24,76,15]],
    [6, [ 15,88,-12],[  6,96,10],[ 12,85,24],[ 21,71,23],[ 11,56,22],[  1,53,21],[ -5,61,23],[-1,72,21],[8,69,22]],
    [4, [ -5,87,-13],[-11,92,10],[-16,77,18],[-13,65,21],[-16,59,19],[-21,63,21],[-25,78,22],[-30,80,17]],
    [4, [-31,88,-18],[-36,91,5],[-40,80,8],[-34,66,11],[-28,66,17],[-23,72,14],[-27,81,13],[-31,78,11]],
    [5, [-22,88,-20],[-29,95,-1],[-45,81,0],[-51,69,0],[-45,61,6],[-36,68, 8],[-41,77, 9],[-52,80,1]],
    [4, [ 41,77,-15],[ 54,80,-1],[ 59,64,-6],[ 50,57,3],[ 46,60,8],[ 47,70,7],[ 56,70,1],[62,60,-11]],
    [4, [ 45,76,-16],[ 57,75,-2],[ 59,57,-5],[ 50,45,2],[ 56,38,-1],[62,43,-7],[61,49,-2],[53,48,-2]],
  ],
  thr: [
    [6, [-7,69,-4],[-14,85,6],[-3,76,15],[ 7,63,18],[ 4,54,22],[-2,55,23],[-7,63,24],[ 1,70,26]],
    [5, [24,69,-6],[34,77,-1],[38,66, 6],[34,56,12],[29,54,16],[28,59,18],[37,58,14]],
    [5, [2,76,-16],[ 1,87, 2],[17,79,16],[22,68,12],[14,69,18],[12,79,19],[24,80,11]],
    [5, [-22,75,-14],[-22,84,-1],[-28,77,9],[-27,67,13],[-17,67,16],[-13,78,13],[-23,82,13]],
    [6, [-12,70,-8],[-15,82, 5],[-11,74,14],[ -8,62,20],[-16,62,21],[-19,69,18],[-13,72,17],[-1,67,23]],
    [5, [-22,66,-7],[-34,74, 3],[-32,64,14],[-22,56,17],[-21,64,19],[-31,69,17],[-36,62,16]],
    [6, [29,68,-7],[39,73,4],[32,61,13],[25,62,19],[27,71,16],[32,70,15],[38,64,14]],
    [4, [41,61,-13],[45,65,-3],[38,62, 9],[31,55,14],[38,54,10],[43,61, 8],[38,66,13]],
    [5, [3,67,0],[4,77,14],[16,74,18],[16,63,18],[ 4,58,22],[ 5,66,21],[14,68,24]],
    [6, [-7,69,-4],[-14,81,10],[-3,74,20],[ 7,63,18],[ 4,54,22],[-2,55,23],[-7,63,24],[ 1,70,26]],
    [4, [12,69,-6],[ 2,73,11],[-1,62,20],[11,58,18],[13,50,21],[ 7,51,25],[10,56,28]],
    [6, [29,66,-9],[22,76, 7],[17,69,16],[15,64,18],[21,55,20],[27,58,17],[24,67,19],[15,65,21]],
    [5, [24,69,-6],[34,77,-1],[38,66, 6],[34,56,12],[29,54,16],[28,59,18],[37,58,14]],
    [7, [-29,68,-9],[-21,78, 4],[-12,69,14],[-20,58,18],[-13,53,22],[-8,55,23],[-4,62,22]],
    [4, [-32,73,-13],[-33,78, 0],[-24,67,12],[-29,57,14],[-37,58,10],[-34,63,14]],
    [6, [-39,64,-12],[-44,73,-2],[-39,63, 3],[-37,56, 9],[-45,53, 5],[-49,58, 1],[-45,62, 4]],
    [5, [32,65,-8],[40,69,-2],[44,64,0],[44,54,4],[49,51,1],[52,55, 1],[48,59, 2]],
    [6, [-7,78,-11],[13,83, 8],[20,75,14],[14,64,19],[ 2,66,22],[ 5,74,18],[18,72,17]],
  ],
  ret: [
    [5, [-11,84,-20],[-11,92, 0],[ -8,90,16],[-16,88,23],[-22,80,24],[-14,79,22],[ -7,87,19],[-21,98,17],[-31,96,10]],
    [3, [ 21,79,-10],[ 22,92, 5],[ 19,92,15],[  9,84,21],[  0,87,21],[  4,94,23],[ 11,96,24],[ 21,86,20]],
    [3, [-14,81,-17],[-17,86, 3],[-13,78,13],[ -9,73,16],[-12,65,21],[-17,61,23],[-23,63,21],[-24,70,19],[-17,73,16]],
    [4, [ 10,80,-13],[  5,91, 4],[-12,84,14],[-29,79, 5],[-42,79, 4],[-41,86, 6],[-37,89, 8],[-32,84,11]],
    [3, [  7,83,-19],[  8,83, 2],[ 14,74,14],[ 14,71,18],[ 25,64,18],[ 23,58,17],[ 15,59,19],[ 12,65,21],[ 17,70,22]],
    [6, [ 22,79, -8],[ 14,86, 7],[ -4,83,22],[ -9,71,20],[ -3,65,21],[  5,66,21],[  4,75,27],[ -3,79,25]],
    [3, [ 23,82,-13],[ 17,88, 8],[  3,83,18],[ -4,74,19],[ -2,65,22],[  7,63,23],[ 11,73,23],[  4,80,24]],
    [5, [-22,77,-14],[-30,81, 3],[-25,74,10],[-26,65,13],[-33,62, 9],[-36,70, 5],[-31,78,10],[-22,74,15]],
    [5, [ 26,74,-12],[ 34,81, 0],[ 26,76,15],[ 15,72,17],[ 15,63,19],[ 24,58,18],[ 31,65,14],[ 24,73,18]],
    [4, [ 34,73,-25],[ 34,84,-10],[ 39,79, 3],[ 32,70, 8],[ 33,64, 6],[ 39,61, 4],[ 44,69, 1],[ 38,77, 5]],
    [5, [ -5,80,-13],[-17,88, 7],[-18,75,20],[-13,69,18],[-18,64,15],[-23,67,15],[-21,76,14],[-13,82,17]],
    [4, [-33,75,-19],[-31,80, 3],[-41,74,-3],[-46,67,-6],[-42,60,-4],[-39,63, 2],[-42,71, 2]],
    [4, [ 10,81,-14],[ 19,89, 8],[  9,85,17],[  7,78,23],[ 15,76,19],[ 24,83,13],[ 18,94,12],[  6,96,12]],
    [5, [ 47,74,-31],[ 46,80,-11],[ 47,70,-4],[ 57,67,-10],[ 57,75,-16],[ 48,83,-8],[ 42,83, 1]],
  ],
  ref2: [
    [6, [ 41,90,-28],[ 35,94,-8],[ 16,91, 8],[ -1,78,15],[ -8,62,19],[-23,58,15],[-30,50,17],[-31,36,19],[-21,34,21]],
    [4, [ 22,96,-15],[ 16,96,-2],[  9,85,11],[  2,75,15],[-10,64,16],[-28,61,15],[-38,53, 9],[-52,54,-7]],
    [3, [  7,99,-20],[  7,97,-2],[ -3,86,13],[-12,69,21],[-28,65,14],[-36,67, 6],[-42,74,-2]],
    [3, [ 26,89,-18],[ 23,96,-5],[ 19,84, 5],[  4,68,16],[ -3,54,21],[-16,48,20],[-22,36,21],[-14,39,23]],
    [5, [ 38,89,-22],[ 39,90,-9],[ 34,78, 4],[ 26,71,12],[ 29,61,14],[ 44,60, 6],[ 51,71,-9]],
    [4, [  7,92,-14],[ -8,87, 5],[-22,74,15],[-25,62,19],[-38,53,11],[-53,61,-4]],
    [3, [ 36,91,-23],[ 35,95,-7],[ 28,84, 6],[ 14,71,16],[ -1,63,21],[-16,62,15],[-26,68,11],[-28,77, 9]],
    [4, [ 41,93,-24],[ 29,93,-4],[ 14,85,11],[  5,69,18],[ -9,57,20],[-28,53,17],[-39,50,12],[-44,45, 7]],
    [6, [ 11,95,-17],[  1,95, 1],[-14,88,10],[-25,79,14],[-37,68, 6],[-44,65, 1],[-53,69,-6],[-57,78,-16]],
    [4, [ 40,90,-21],[ 33,92,-6],[ 25,84, 6],[ 21,75,12],[ 26,68, 9],[ 41,68,-1],[ 49,61,-4],[ 51,53,-7]],
    [5, [ 19,95,-16],[  6,96, 2],[ -8,77,13],[-22,66,16],[-36,60, 8],[-44,65, 0],[-45,70,-6]],
    [3, [-14,89,-12],[-26,83, 4],[-38,74, 3],[-53,66,-7],[-58,57,-19]],
    [5, [ 28,93,-16],[ 14,92, 0],[  8,80,13],[-10,77,17],[-25,72,14],[-32,57,13],[-49,54, 2]],
    [3, [ 39,90,-14],[ 40,89,-8],[ 28,78, 4],[ 24,69,13],[ 17,64,15],[  8,65,15],[  1,70,16]],
  ],
  ref: [
    [4, [ 35,83,-25],[ 34,90,-8],[ 21,82, 2],[ -3,76, 8],[-14,75, 4],[-29,79,-1],[-39,82,-9]],
    [2, [ 22,93,-24],[ 21,93,-2],[  9,85, 5],[ -1,78, 8],[-22,74, 4],[-26,69, 3]],
    [3, [ 40,83,-25],[ 34,90,-7],[ 26,85, 0],[  6,77, 6],[-18,77, 5],[-29,79,-1],[-39,82,-9]],
    [3, [ 36,91,-23],[ 35,94,-8],[ 28,84, 1],[ 19,79, 3],[ -5,73, 7],[-21,72, 2]],
    [3, [  7,99,-25],[ -3,98,-8],[-17,91,-3],[-28,85,-2],[-38,75,-8],[-48,69,-19]],
    [2, [ 41,90,-23],[ 41,90,-15],[ 43,84,-10],[ 43,77,-11],[ 49,73,-15],[ 58,67,-25]],
  ],
  att: [
    [6, [-19,89,-18],[-18,88, 2],[ -3,82,12],[  7,71,16],[  4,59,15],[ -5,55,18],[-13,61,19],[-11,69,21],[-2,72,23]],
    [3, [ -4,92,-20],[  7,91, 1],[ 10,81,10],[  1,70,19],[ -8,62,18],[-10,57,20],[-5,55,19],[  3,58,18],[ 6,68,23]],
    [5, [  7,91,-19],[  5,89, 2],[ 18,74,13],[ 23,66,12],[ 21,59,11],[ 14,58,16],[12,64,18],[ 17,68,19]],
    [3, [ 21,87,-23],[ 33,84,-1],[ 38,77, 3],[ 32,65, 6],[ 25,64, 9],[ 21,70,15],[25,75,12]],
    [3, [-43,82,-23],[-39,82,-9],[-30,78, 4],[-28,66, 6],[-35,57, 6],[-41,60, 2],[-40,65, 3]],
    [5, [ 26,92,-25],[ 13,92,-1],[ -1,86,13],[-12,76,15],[-29,68, 9],[-41,66, 2],[-44,73,-1]],
    [5, [ 34,90,-32],[ 33,91,-16],[ 44,83,-8],[ 41,75,-2],[ 31,68, 5],[ 19,69,13],[13,76,17]],
  ],
  att3: [
    [6, [ 30,91,-23],[ 36,86,-7],[ 26,74, 9],[ 13,67,18],[ 13,55,22],[  5,48,21],[ -4,51,21],[ -7,61,24]],
    [3, [ 28,94,-22],[ 39,80,-1],[ 28,68,12],[ 26,55,12],[ 22,48,15],[ 12,45,19],[  3,50,21],[  4,59,22]],
    [5, [ 26,91,-20],[ 13,92, 0],[ -8,77,13],[-20,66,14],[-22,56,11],[-16,48,14],[-10,52,18],[-13,61,23]],
    [4, [  7,91,-17],[  0,87, 3],[-13,75,12],[-14,66,16],[ -9,59,23],[  0,59,21],[  8,66,18]],
    [4, [  0,94,-17],[-12,86,-5],[-31,77, 5],[-39,63, 1],[-34,54, 4],[-28,55, 7],[-25,60,10]],
    [3, [-32,92,-21],[-43,83,-8],[-48,69,-6],[-46,57,-5],[-49,50,-7]],
    [3, [ 39,83,-19],[ 51,80,-8],[ 47,69,-6],[ 39,62, 4],[ 37,56, 6],[ 42,46,-1]],
    [5, [ 34,99,-31],[ 29,99,-8],[ 19,89, 8],[  0,85,11],[-20,79,11],[-34,74, 6],[-46,59,-3]],
    [3, [ 43,94,-37],[ 41,96,-18],[ 35,87, 2],[ 24,83,10],[  5,82,13],[-10,72,17],[-12,62,18]],
  ],
};
function hairline(body,eye) {
  const guides=[];
  for (const [density,...control] of FRINGE[body] || []) {
    const curve=new THREE.CatmullRomCurve3(control.map(([x,y,z])=>
      new THREE.Vector3(x*.001, y*.001+eye[1], z*.001+eye[2])));
    for (let i=0; i<density; i++) guides.push(curve);
  }
  return guides;
}

const ROWS=8, FINE=15, TILES=8;
const WIDTH=1024, HEIGHT=512;
export function locks(pos,nor,idx,hair,joint,eye,body,shadow) {
  const cut=CUT[body] || CUT.att;
  const rnd=random(cut.seed), spread=()=>rnd()+rnd()-1;
  const broad=body==='mur' || body==='mur2' || body==='sec' || body==='pro' || body==='pro2';
  const atEar = p => {
    const z=p.z-eye[2], y=p.y-eye[1];
    if (body==='mur2') return y<-.008 && y>-.071 && z>-.12 && z<-.064 && Math.abs(p.x)>.056;
    return y<.011 && y>-.071 && z>-.12 && z< (cut.coil ? -.078 : -.065) && Math.abs(p.x)>.056;
  };
  const near=[], crown=V(), p=V();
  let best=-Infinity;
  for (let i=0; i<pos.length; i+=3) {
    p.fromArray(pos,i);
    if (Math.abs(p.x)>.115 || p.y<eye[1]-.132) continue;
    if (p.y<eye[1]-.047 && p.z>eye[2]-.083) continue;
    if (broad && p.y<eye[1]-.025 && p.z>eye[2]-.124) continue;
    if (!hair[i/3] && atEar(p)) continue;
    near.push(i);
    const score=p.y*.81-p.z*.59-Math.abs(p.x);
    if (hair[i/3] && score>best) { best=score; crown.copy(p); }
  }
  crown.x+=.009;
  const surface=new Scalp(pos,nor,near,shadow);
  const guides=hairline(body,eye);
  const root=roots(pos,idx,hair,rnd);
  const tufts=cut.coil ? 1210 : 766;
  const sideburns=body==='mur2' ? 168 : 0;
  const temples=sideburns+(broad ? 238 : cut.coil ? 134 : 87);
  const layers=cut.coil ? 2 : 3;
  const max=((tufts+temples)*ROWS+guides.length*FINE)*layers*2;
  const xyz=new Float32Array(max*3), nrm=new Float32Array(max*3);
  const tan=new Float32Array(max*3), uv0=new Float32Array(max*2), tint=new Float32Array(max*3);
  const index=[], coarse=[], axis=V(), wide=V(), v=V(), normal=V();
  const foot=V(), dir=V(), across=V(), side=V();
  const path=Array.from({length:FINE},()=>({p:V(),n:V(),a:V(),b:V()}));
  const lane=Array.from({length:FINE},V);
  let count=0;
  for (let k=0; k<tufts+guides.length+temples; k++) {
    const temple=k-tufts-guides.length;
    const styled=guides[k-tufts];
    let full;
    const band=temple>=0 && temple<sideburns;
    if (band) {
      // The copper cut has a short wave just above the ear.
      // Let the tips brush the upper rim without hiding it.
      const depth=.052+.079*rnd();
      foot.set((temple%2 ? 1 : -1)*(.075+.086*(depth-.055)),
        eye[1]-.001+rnd()*.035,eye[2]-depth);
      full=.58+.42*rnd();
    } else if (temple>=0) {
      // The scan stops high above the ear. Place a tapered patch
      // between the temple and the shorter hairs in front of it.
      const down=rnd()**1.4;
      const depth=.058-spread()*(.024-.014*down)+.005*(1-down);
      foot.set((temple%2 ? 1 : -1)*((broad ? .079 : .071)+.42*(depth-.06)),
        eye[1]+.029-down*(broad ? .045 : cut.coil ? .029 : .041),eye[2]-depth);
      full=(broad ? .95-.7*down : .81-.72*down)*(.65+.44*rnd());
    } else if (styled) {
      styled.getPoint(0,foot);
      full=1;
    } else full=root((k+rnd())/tufts,foot);
    if (broad && foot.y<eye[1]-.03 && foot.z>eye[2]-.119) continue;
    if (full<.036 || !surface.project(foot,normal) || atEar(foot)) continue;
    if (body==='pro2' && foot.y-eye[1]>.032 && foot.z-eye[2]>-.062 && full<.211) continue;
    if (body==='pro' && !styled && foot.y-eye[1]>.041 && foot.z-eye[2]>-.055 && full<.197) continue;
    const top=smooth(normal.y,.08,.76);
    const back=smooth(crown.z-foot.z,-.007,.043), nape=back*(1-top);
    const frontal=smooth(foot.z-eye[2],-.069,-.01);
    const fringe=frontal*smooth(foot.y-eye[1],.046,.078)*(1-smooth(foot.y-eye[1],.082,.107));
    const fine=temple>=0 ? .26+.61*full : .43+.57*Math.sqrt(full);
    let length=lerp(lerp(cut.side,cut.top,top),cut.nape,nape)*.001;
    length*=fine*(.84+.37*rnd());
    let lift=cut.lift*.001*lerp(.54,1,top)*fine*(.76+.47*rnd());
    if (body==='ref2' && !styled) lift*=1-.56*fringe;
    if (body==='mur2' && !styled) {
      lift*=band ? .81 : 1.21-.69*fringe;
      length*=band ? .88 : 1-.22*fringe;
    }
    if (body==='pro' && !styled) { lift*=1-.62*fringe; length*=1-.46*fringe; }
    if (body==='sec' && !styled) lift*=1.27+.35*top-.51*fringe;
    if (body==='tuba' && !styled) lift*=1.24+.12*top-.53*fringe;
    if (body==='horn' && !styled) lift*=1.35+.09*top-.61*fringe;
    if (body==='thr' && !styled) lift*=1.13+.47*top-.49*fringe;
    if (body==='ret' && !styled) lift*=1.08+.31*top-.36*fringe;
    // The part eases into a sideways wave over the front. Guides in
    // the same area share a turn, with shorter irregular branches.
    const phase=foot.x*129+foot.z*39+cut.seed;
    const wave=Math.sin(phase)+.29*spread();
    const turn=cut.part*(top+(body==='ref' ? .92 : .72)*fringe)+.19*spread()+.30*wave;
    const bend=cut.bend*(.70*wave+.37*spread());
    const hue=.5+.38*spread()+.09*Math.cos(phase*1.35);
    const tilt=spread()*.35;
    const coil=cut.coil && temple<0;
    const handed=rnd()<.5 ? -1 : 1;
    const roll=rnd()*tau;
    const sweep=handed*(2.5+2.7*rnd());
    const loop=(.0032+.0026*rnd())*fine*(.78+.22*top);
    if (coil) {
      // A low arch, then the end curls back round its axis. In each
      // tuft two differently oriented ribbons carry the finer coils.
      dir.set(spread(),-.4+spread(),.58+spread());
      dir.addScaledVector(normal,-dir.dot(normal)).normalize();
      across.crossVectors(normal,dir).normalize();
      lift*=.89+wave*.083;
    }
    p.copy(foot);
    let rows=0;
    const segments=styled ? FINE : ROWS;
    const shift=styled && V().set(spread()*.0071,spread()*.005,spread()*.003);
    const drift=styled && spread()*.0031;
    for (let j=0; j<segments; j++) {
      const row=path[j], t=j/(segments-1);
      const n=row.n;
      if (styled) {
        styled.getPoint(t,row.p).addScaledVector(shift,.85+.3*t);
        styled.getTangent(t,row.a);
        n.set(row.p.x, row.p.y-eye[1], row.p.z-eye[2]+.088).normalize();
        row.b.crossVectors(n,row.a).normalize();
        row.p.addScaledVector(row.b,drift*Math.cos(t*7.7+roll));
      } else if (coil) {
        n.copy(normal);
        const angle=roll+t*sweep;
        row.b.copy(across).multiplyScalar(Math.cos(angle)).addScaledVector(dir,Math.sin(angle));
        row.a.crossVectors(n,row.b).normalize();
        const radius=loop*Math.sin(Math.PI*t*.83);
        row.p.copy(p).addScaledVector(row.b,radius)
          .addScaledVector(n,lift*(t*2.08-1.11*t*t)-.0008)
          .addScaledVector(dir,length*.46*t);
      } else {
        if (atEar(p) || !surface.project(p,n)) break;
        const flank=Math.min(1,Math.abs(n.x)*1.3);
        dir.subVectors(p,crown).normalize();
        dir.z+=.45*(1-back)-.82*flank*(1-top)*(1-fringe);
        dir.y-=.73*flank+.68*back;
        if (temple>=0) dir.set(0,-1,band ? -.85+.36*wave : -.12+.43*wave);
        dir.addScaledVector(n,-dir.dot(n)).normalize();
        const curl=turn+bend*Math.sin(5.1*t-.46)+1.38*bend*t*t*(1+.58*fringe);
        dir.applyAxisAngle(n,curl*(temple>=0 ? .48 : 1));
        row.a.copy(dir);
        row.b.crossVectors(n,dir).normalize();
        const height=lift*(Math.sin(t*2.35)*(.84+.17*Math.cos(t*6.28+phase))-.14*t*t);
        row.p.copy(p).addScaledVector(n,height-.00086);
        p.addScaledVector(dir,length/(ROWS-1));
      }
      rows++;
    }
    if (rows<3) continue;
    for (let j=1; j<rows; j+=2) {
      const p=path[j].p;
      if (p.y-eye[1]<.105) surface.shade(p,(styled ? 187 : 230)*fine*(1-.54*(j/rows)**3));
    }

    // One dense inner layer, a loose group over it and an occasional
    // thin spray. Spread their roots further than their ends.
    for (let layer=0; layer<layers; layer++) {
      const fly=!coil && layer===2;
      if (fly && rnd()<.18) continue;
      const tile=coil ? 6+layer : (layer*2+Math.floor(rnd()*2));
      const flip=rnd()<.5 ? -1 : 1;
      const half=(styled ? .0022+.0013*rnd() : coil ? .0044+.0022*rnd() : .00285+.00172*rnd())*fine*(fly ? .94 : 1);
      const roll0=coil ? (layer*.93+tilt) : tilt+spread()*(styled ? .72 : .45);
      const tint0=hue+.20*spread();
      const depth=styled ? .9+.09*layer : coil ? .85+.15*layer : .68+.23*layer;
      const offset=half*spread()*1.28;
      const free=spread()*(fly ? .0063 : .0026);
      const slip=spread()*(fly ? .007 : .0039);
      const reach=styled ? -.00065 : coil ? .0011 : .0017;
      for (let j=0; j<rows; j++) {
        const t=j/(rows-1), m=path[j];
        const height=lift*(depth-1)*Math.sin(t*2.22)+t*t*(free*.43+reach);
        lane[j].copy(m.p).addScaledVector(m.b,offset*(1-t*.54)+free*t*t)
          .addScaledVector(m.n,height).addScaledVector(m.a,slip*(t-.41));
      }
      const first=count;
      for (let j=0; j<rows; j++) {
        const m=path[j], t=j/(rows-1);
        axis.subVectors(lane[Math.min(j+1,rows-1)],lane[Math.max(0,j-1)]).normalize();
        wide.crossVectors(m.n,axis);
        if (wide.lengthSq()<.007) wide.copy(m.b);
        wide.normalize().applyAxisAngle(axis,roll0+.22*t);
        // Keep the ribbon from twisting inside out on a tight bend.
        if (j && wide.dot(side)<0) wide.negate();
        side.copy(wide);
        const width=half*(.83+.26*Math.sin(t*2.5)-.16*t*t);
        for (const sign of [-1,1]) {
          const i=3*count;
          v.copy(lane[j]).addScaledVector(wide,sign*width);
          xyz[i]=v.x-joint[0]; xyz[i+1]=v.y-joint[1]; xyz[i+2]=v.z-joint[2];
          v.copy(m.n).addScaledVector(wide,.39*sign).addScaledVector(axis,.23*t).normalize().toArray(nrm,i);
          axis.toArray(tan,i);
          uv0[count*2]=(tile+.5+flip*sign*.481)/TILES;
          uv0[count*2+1]=t;
          tint[i]=tint0;
          tint[i+1]=t*depth;
          tint[i+2]=temple>=0 ? -full : full;
          count++;
        }
        if (j) {
          const b=first+(j-1)*2;
          index.push(b,b+1,b+2,b+1,b+3,b+2);
        }
      }
      // Past three metres, omit the spray and use fewer steps along
      // each remaining guide. Share the vertex buffers with the near cut.
      if (temple<0 && (layer===0 || (layer===1 && (styled || k%2===0)))) {
        const step=styled || coil ? 2 : 3;
        let lo=first;
        for (let j=step; j<rows-1+step; j+=step) {
          const hi=first+2*Math.min(j,rows-1);
          coarse.push(lo,lo+1,hi,lo+1,hi+1,hi);
          lo=hi;
        }
      }
    }
  }
  const g=new THREE.BufferGeometry(), far=new THREE.BufferGeometry();
  for (const [name,data,size] of [['position',xyz,3],['normal',nrm,3],
    ['along',tan,3],['uv',uv0,2],['lock',tint,3]]) {
    const attr=new THREE.BufferAttribute(data.slice(0,count*size),size);
    g.setAttribute(name,attr);
    far.setAttribute(name,attr);
  }
  g.setIndex(index);
  far.setIndex(coarse);
  return {near:g,far};
}

// A small, mipmapped set of eight strand groups. R is the value of
// the individual hair, G is its height in the group and B its slope.
// The last two columns contain the short coiled locks.
let atlas;
function lockPicture() {
  if (atlas) return atlas;
  const seed=random(937), scatter=()=>seed()+seed()-1;
  const width=WIDTH/TILES;
  const data=new Uint8Array(WIDTH*HEIGHT*4);
  const front=new Float32Array(WIDTH*HEIGHT).fill(-1);
  data.fill(128);
  for (let i=3; i<data.length; i+=4) data[i]=0;
  for (let k=0; k<TILES; k++) {
    const coil=k>=6;
    const count=[69,57,38,33,14,9,92,67][k];
    const split=k===1 || k===3;
    for (let i=0; i<count; i++) {
      const x0=.075+.85*seed();
      const direction=x0<.5 ? -1 : 1;
      const goal=.5+(split ? .21*direction:0)+.097*scatter();
      const end=Math.min(.99,1.04-.44*seed()**1.23-.23*Math.abs(x0-.5));
      const start=seed()<.17 ? .16*seed() : 0;
      const spread=coil ? .035+.084*seed():.018+.046*seed();
      const freq=coil?12+seed()*13:3+seed()*3.4;
      const wave=seed()*tau;
      const hue=seed(), depth=seed();
      const radius=coil ? .57+.39*seed():.50+.32*seed();
      const gather=coil ? .42:.33+seed()*.37;
      let previous=0;
      for (let y=Math.floor(start*HEIGHT); y<end*HEIGHT; y++) {
        const s=y/HEIGHT;
        const off=(x0+(goal-x0)*gather*s**1.45+spread*Math.sin(wave+s*freq)*(coil?1:.32+s*.68));
        const x=off*width;
        const slope=clamp((x-previous)*1.21,-.5,.5);
        previous=x;
        const r=radius*(.21+.79*smooth(end-s,.002,.21));
        const z=depth+.12*Math.sin(s*freq+wave);
        for (let column=Math.floor(x-1.6); column<x+1.6; column++) {
          if (column<3 || column>=width-3) continue;
          const weight=clamp(r+.5-Math.abs(column+.5-x),0,1);
          if (!weight) continue;
          const j=WIDTH*y+k*width+column, b=j*4;
          data[b+3]=Math.max(data[b+3],Math.round(weight*255));
          if (weight<.12 || z<front[j]) continue;
          front[j]=z;
          data[b]=hue*255;
          data[b+1]=clamp(z*.79+.21*weight,0,1)*255;
          data[b+2]=(slope+.5)*255;
        }
      }
    }
  }
  atlas=new THREE.DataTexture(data,WIDTH,HEIGHT,THREE.RGBAFormat);
  atlas.magFilter=THREE.LinearFilter;
  atlas.minFilter=THREE.LinearMipmapLinearFilter;
  atlas.generateMipmaps=true;
  atlas.anisotropy=4;
  atlas.needsUpdate=true;
  return atlas;
}

// Light on hair (Kajiya and Kay): it shines in a band across the strands, once white from their surface, once wide in their own colour from within.
class HairLight extends THREE.PhysicalLightingModel {
  constructor(set) { super(); this.set = set; }
  direct({ lightDirection: L, lightColor, reflectedLight }) {
    const { along, normal, view, colour, gloss, deep } = this.set, H = L.add(view).normalize(), nl = normal.dot(L), day = nl.add(0.3).div(1.3).clamp(0, 1), lobe = (shift, k) => { const c = along.add(normal.mul(shift)).normalize().dot(H); return c.mul(c).oneMinus().max(0.0001).pow(k); };
    reflectedLight.directDiffuse.addAssign(lightColor.mul(colour).mul(day).mul(1 / Math.PI)); reflectedLight.directSpecular.addAssign(lightColor.mul(lobe(gloss.x.add(-0.12), 54).mul(0.0147).add(colour.mul(lobe(gloss.x.add(0.16), 12)).mul(0.128))).mul(smoothstep(-0.05, 0.35, nl)).mul(deep));
  }
}
class HairMaterial extends THREE.MeshStandardNodeMaterial { static get type() { return 'HeroHairMaterial'; } setupLightingModel() { return new HairLight(this.set); } }
// Dark and light ends of the range in linear colour.
const COLOUR = {
  r1: [[.029,.025,.021],[.337,.319,.303]],
  y1: [[.0071,.0042,.0027],[.088,.055,.037]],
  m1: [[.003,.0024,.002],[.032,.024,.021]]
};

export function lockMaterial(name,tone,inPlace,body) {
  const k=new HairMaterial({side:THREE.DoubleSide,alphaToCoverage:true});
  const at=uv(), q=texture(lockPicture(),at), l=varying(attribute('lock','vec3'));
  const [dark,pale]=body==='tuba' ? [[.006,.003,.0015],[.068,.046,.032]] : body==='horn2' ? [[.014,.011,.009],[.171,.153,.144]] : body==='horn' ? [[.013,.0076,.005],[.069,.046,.031]] : body==='pro' ? [[.029,.023,.02],[.224,.194,.151]] : body==='mur2' ? [[.017,.0068,.0027],[.195,.078,.026]] : COLOUR[name] ?? COLOUR.y1;
  // Only tips can trail a nod. A curl in the fringe has more give
  // than the close crop over the ear. The roots stay against the scalp.
  const forward=smoothstep(.037,.092,positionGeometry.z);
  const freedom=forward.mul(name==='m1' ? .06 : .26).add(name==='m1' ? .069 : .11);
  const tip=uv().y.pow(2).mul(freedom);
  k.positionNode=positionLocal.add(userData('sway','vec3').mul(tip));
  const lod=at.mul(vec2(WIDTH,HEIGHT)).fwidth().length().max(1).log2();
  const end=smoothstep(.51,.97,at.y);
  const root=smoothstep(-.05,.26,at.y.add(l.z.abs().mul(.22)));
  const temple=mix(float(1),l.z.abs().mul(.74).add(.12),smoothstep(-.02,0,l.z).oneMinus());
  // Retain the coverage of subpixel strands at a distance, while
  // keeping real openings in the locks around the hairline.
  const a=q.a.mul(lod.mul(.044).add(body==='mur2' ? 1.48 : body==='horn' ? 1.35 : body==='ret' ? 1.22 : body==='thr' ? 1.29 : 1.06)).mul(root).mul(temple).mul(end.mul(-.27).add(1));
  // Let coverage follow the mipmapped density of the lock. A second
  // alpha test makes every strand in a narrow card opaque.
  k.opacityNode=a.clamp();
  k.maskNode=a.greaterThan(.108);
  const hue=q.r.mul(.64).add(l.x.mul(.36));
  const deep=q.g.mul(.59).add(.41).mul(smoothstep(-.12,.59,l.y).mul(.69).add(.31));
  // On the bearer the first silver is at his temples. Individual
  // dark and fair locks preserve their colour from root to tip.
  const bear=body==='horn2' || body==='pro' || (name==='r1' && (body==='att' || body==='sec'));
  const grey=bear ? smoothstep(.042,.073,positionGeometry.x.abs())
    .mul(smoothstep(.155,.085,positionGeometry.y)) : null;
  const shade=bear ? smoothstep(.43,1.05,q.r.mul(.89).add(l.x.mul(.11)).add(body==='horn2' ? .09 : 0).add(grey.mul(body==='horn2' ? .26 : body==='pro' ? .45 : body==='sec' ? .31 : .235))) : smoothstep(.10,.89,hue);
  const ends=body==='ret' ? vec3(.065,.037,.021) : body==='thr' ? vec3(.086,.042,.026) : vec3(...pale);
  const base=mix(bear && body!=='pro' ? vec3(.009,.0057,.004) : vec3(...dark),ends,shade)
    .mul(tone.r.mul(.5).add(.5)).mul(deep);
  const direction=key=>varying(modelViewMatrix.mul(vec4(attribute(key,'vec3'),0)).xyz).normalize();
  const along=direction('along'), n=direction('normal');
  const tangent=along.add(n.cross(along).mul(q.b.sub(.5).mul(.69))).normalize();
  k.colorNode=base;
  k.normalNode=n;
  k.roughness=.64;
  k.metalness=0;
  const p=varying(modelViewMatrix.mul(vec4(positionLocal,1)).xyz);
  k.set={along:tangent, normal:n, view:p.negate().normalize(), colour:base,
    gloss:vec2(q.r.sub(.5).mul(.22),0), deep};
  return inPlace(k,base,{rough:float(.59),open:deep.mul(.84).add(.13),shine:.27});
}
