// Gladiator weapons. See docs/KIT.md for evidence and reconstruction. Millimetres in hand space, +Z towards the point.
// One indexed surface for the weapon film in gore_kit, with separate UV
// strips for honed iron, walnut, brass and bone.
const IRON = 0, WOOD = 1, BRASS = 2, BONE = 3, LEATHER = 4;
let material;
function finish(T, kitMaterial) {
  const size = 1024, maps = Array.from({length: 3}, () => new Uint8ClampedArray(size * size * 4));
  let seed = 431;
  const noise = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296 - .5;
  const {sin, cos} = Math;
  // Sweep individual glancing blows in blade space. Each cut has a
  // dark trough and a burnished lip that catches light at grazing angles.
  const cuts = new Float32Array(size*256);
  for (let i=0; i<96; i++) {
    const sign = noise()<0 ? -1 : 1, start = 128+sign*(116+noise()*72);
    const y0 = 85+(noise()+.5)*875, len = 10+(noise()+.5)**3*85;
    const rise = noise()*3.8, strength = .55+.8*noise();
    for (let j=0; j<len; j++) {
      const col = Math.round(start)-sign*j, y = y0+j*rise;
      if (col<0 || col>=256) continue;
      for (let row=Math.floor(y)-1; row<=y+2; row++) {
        const d = row-y;
        cuts[row*256+col] += strength*(1-j/len)*(Math.exp(-3*d*d)-.55*Math.exp(-3*(d-1)**2));
      }
    }
  }
  // Interpolate a seeded field at different scales to break up the polish.
  const field = Float32Array.from({length:65536}, noise);
  function patch(x,y) {
    const i = Math.floor(x), j = Math.floor(y), a = x-i, b = y-j;
    const k = (i&255)+256*(j&255), h = (k+256)&65535;
    return (field[k]*(1-a)+field[(k+1)&65535]*a)*(1-b)
      + (field[h]*(1-a)+field[(h+1)&65535]*a)*b;
  }
  for (let x = 0; x < size; x++) {
    const part = x >> 8, u = (x % 256 - 128) / 118, line = noise();
    for (let y = 0; y < size; y++) {
      const i = 4 * (y * size + x), t = (y / size - .01) / .98, grit = noise();
      let relief = 0, color, rough, slope, tone, metal = 0;
      if (part === IRON) {
        const z = 420*t, w = Math.abs(u);
        const edge = Math.max(0, Math.min(1, (w-.85+.012*sin(.2*z))*25));
        const score = sin(166*u + .8*sin(17*t) + line*5);
        const pass = z + 12*w + .65*sin(.11*z);
        const hone = edge*(patch(2*pass,5*w)+.54*patch(1.3*pass,18*w));
        const patina = .46 + .65*patch(5*u,z*.071) + .43*patch(15*u,z*.21) + .26*grit;
        const stain = Math.max(0,patina)**2*(1-edge), cut = cuts[y*256+x];
        // Small punched rosette below the ridge, just beyond the guard.
        const dx = (27*u+11)*1.25, dy = (z-19)*1.25, r = Math.hypot(dx,dy);
        const stamp = r<5 && (Math.abs(r-4.1)<.45 || r<.85 ||
          Math.abs(r-2.45)<.85 && cos(6*Math.atan2(dy,dx))>.52) ? 1 : 0;
        color = [72,72-4*stain,71-8*stain];
        tone = .96+.31*edge+.09*line+.06*grit+.035*score-.36*Math.exp(-t*48)
          -.115*stain+.17*hone-.56*cut-.38*stamp;
        rough = 148-55*edge+14*line+12*grit+37*stain+37*hone+68*cut+80*stamp;
        slope = score*1.6+3*grit+7*hone+stamp*12;
        relief = 22*cut+6*hone-16*stamp;
        metal = 225+26*edge-13*stain-29*stamp;
      } else if (part === BRASS) {
        color = [211,160,91];
        const tarnish = (.5+.28*sin(17*u+2*t)+.22*cos(36*u-4*t))**2;
        tone = .94 + .16*grit + .05*sin(y*.75) - .42*tarnish;
        rough = 94 + 27*grit + 65*tarnish;
        slope = 4*grit;
        metal = 255;
      } else if (part === BONE && u > 0) {
        const scuff = patch(22*u,t*61) + .4*grit;
        color = [109,57,33];
        tone = .86+.28*scuff+.09*sin(74*t+u*6);
        rough = 142 + 46*scuff;
        slope = 8*grit;
      } else {
        const wood = part === WOOD;
        const ring = 43*u + 4*sin(11*u+5*t) + 2*cos(7*t+6*u) + .55*sin(22*u+9*t);
        const grain = .48*sin(ring) + .28*sin(2.2*ring) + .24*cos(7*ring);
        color = wood ? [94,61,40] : [221,195,150];
        tone = .94 + (wood ? .17 : .066)*(grain + .43*line + .55*grit);
        const dirt = wood ? Math.abs(2*t-1)**4 : (.5+.5*cos(t*8*Math.PI))**5;
        tone -= .24*dirt + .12*(.5+.5*sin(u*13+sin(28*t)))**4;
        rough = 94 + 59*dirt + 21*grain + 32*grit;
        slope = (wood ? 3 : 2)*(grain + grit);
      }
      for (let j=0; j<3; j++) maps[0][i+j] = color[j]*tone;
      maps[0][i+3] = 255;
      maps[1].set([128+slope,128+grit*2+relief,255,255],i);
      maps[2].set([250,rough,metal,255],i);
    }
  }
  const [c,n,m] = maps.map(a => {
    const tex = new T.DataTexture(new Uint8Array(a.buffer),size,size);
    tex.generateMipmaps = true;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.magFilter = T.LinearFilter;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  });
  c.colorSpace = T.SRGBColorSpace;
  const k = kitMaterial(c,n,m);
  Object.assign(k.userData,{kit:'arms',map:c,pack:m});
  return k;
}

export function forgeWeapon(T, mesh, toHand, kitMaterial, far, type) {
  const pos = [], uv = [], idx = [], seams = [];
  function vertex(x,y,z,part,u,v) {
    pos.push(x*.001,y*.001,z*.001);
    if (part === BONE) u *= .47;
    if (part === LEATHER) { part = BONE; u = .53+.47*u; }
    uv.push((part*128+5+118*u)/512, .01+.98*v);
  }
  function quad(a,b,c,d) { idx.push(a,b,c,a,c,d); }

  // Match the supplied reach, including small differences between kits.
  const source = mesh.geometry.attributes.position, p = new T.Vector3();
  let tip = 0;
  for (let i=0; i<source.count; i++) tip = Math.max(tip,p.fromBufferAttribute(source,i).applyMatrix4(toHand).z*1000);
  // [axial distance, half width, half thickness, lateral offset]
  function blade(stations, nicks, mark=true) {
    const base = stations[0][0], end = stations.at(-1)[0];
    // Small asymmetric bites confined to the cutting edge. Interpolate
    // from the unbroken blade so the spine and point stay in place.
    function bladeEdge(edge) {
      if (far) return stations;
      if (!nicks) return stations;
      const rows = stations.slice();
      for (const [at,depth] of nicks[edge>0 ? 0 : 1]) {
        const i = stations.findIndex(([z]) => z>at);
        const [a,w,h,x=0] = stations[i-1], [b,W,H,X=0] = stations[i];
        for (const offset of [-1.4,0,1.9]) {
          const z = at+depth*offset, f = (z-a)/(b-a);
          rows.push([z,w+(W-w)*f,h+(H-h)*f,x+(X-x)*f,offset ? 0 : depth]);
        }
      }
      return rows.sort((a,b) => a[0]-b[0]);
    }
    // Split normals at the medial ridge and at the secondary bevel.
    for (const side of [-1,1]) for (const edge of [-1,1]) {
      const rows = bladeEdge(edge);
      for (const [a,b] of [[0,.875],[.875,1]]) {
        let last;
        for (const [z,w,h,x=0,nick=0] of rows) {
          const start = pos.length/3;
          for (const u of [a,b]) {
            const depth = u===0 ? 1 : u===1 ? 0 : .245;
            const v = (z-base)/(end-base);
            vertex(x+edge*(w*u-(u===1 ? nick : 0)), side*h*depth,z,IRON,.5+.5*edge*u,mark ? v : .12+.86*v);
          }
          if (last !== undefined) {
            const l = side===edge ? last+1 : last, r = side===edge ? last : last+1;
            idx.push(l,r,l+2);
            if (w) idx.push(r,r+2,l+2);
          }
          last = start;
        }
      }
    }

  }
  // Turn the fittings about the tang. Flatten the oval across the blade's
  // thickness so both edges actually sit inside the brass guard plate.
  function turn(part, flat, profile, origin=0, tilt=0, across=false) {
    const steps = far ? 10 : 24;
    for (let j=0; j<profile.length; j++) {
      const [z,r] = profile[j];
      seams.push([pos.length/3, pos.length/3+steps]);
      for (let i=0; i<=steps; i++) {
        const u = i/steps, angle = 2*Math.PI*u, a = pos.length/3;
        const x = r*Math.cos(angle), y = flat*r*Math.sin(angle);
        const t = j/(profile.length-1);
        // Keep the punched stamp and sharpened bevels off round iron.
        const U = part===IRON ? .14+.72*u : u, V = part===IRON ? .1+.89*t : t;
        if (across) vertex(z,y,origin-x,part,U,V);
        else vertex(origin+x+tilt*t,y,z+(part===LEATHER && profile.length>10 ? 2.4*Math.cos(angle) : 0),part,U,V);
        if (j && i) quad(a-steps-2,a-steps-1,a,a-1);
      }
    }
  }
  // Overlapping turns with a raised lip and a shallow diagonal seam.
  function wrap(z,length,r,loops) {
    const rows = [[z,r-.8]], pitch = length/loops;
    for (let i=0;i<loops;i++) {
      const a = z+i*pitch;
      rows.push([a+.15,r-.45],[a+.9,r+.48],[a+pitch-.6,r+.12]);
    }
    rows.push([z+length,r-.8]);
    turn(LEATHER,1,rows);
  }
  function band(z,r,part=BRASS) {
    turn(part,1,[[z-1.6,r-.7],[z-1,r],[z+1,r],[z+1.6,r-.7]]);
  }

  if (type==='sica') {
    // Follow the original hook all the way to its off-axis parry point.
    blade([[71,17,3.8],[105,17.6,3.7],[150,18,3.6],[185,18.3,3.5,1],
      [215,18.8,3.4,3],[245,19.5,3.4,10],[275,19.7,3.3,22],
      [300,19,3,36],[320,17,2.7,50],[343,14,2.3,69],[365,9,1.8,88],
      [tip,0,0,108]], [[[163,.55],[284,.76]],[[220,.52],[301,.6],[354,.68]]]);
    turn(WOOD,.84,Array.from({length:33},(_,i)=>[-44+90*i/32,13.4+1.2*Math.cos(i*Math.PI/4)]));
    turn(WOOD,.63,[[44,0],[44,17],[48,24],[55,30],[62,32],[67,32],[71,30],[71,0]]);
    turn(BRASS,.63,[[70,0],[70,31],[72,32],[73,30],[73,0]]);
    turn(BRASS,.63,[[62,31],[63,32.6],[64,32.6],[65,31]]);
    turn(WOOD,.86,[[-89,0],[-87,12],[-82,20],[-75,24],[-68,25],[-59,24],[-52,21],[-44,15],[-44,0]]);
    band(-44,16); band(45,16);
    turn(BRASS,.9,[[-94,0],[-93,5],[-91,6],[-90,10],[-87,11],[-86,0]]);
  }
  if (type==='dagger') {
    blade([[58,16,3.5],[85,15,3.4],[116,14,3.3],[155,18,3.5],[178,18.6,3.4],
      [202,17,3],[230,12,2.6],[258,5.7,1.6],[275,0,0]],[[[181,.45]],[[144,.52],[214,.36]]]);
    turn(WOOD,.75,[[-43,12],[-39,14],[-30,12],[-8,12],[0,16],[8,12],[30,12],[39,14],[43,12]]);
    for (const z of [-38,0,38]) band(z,z ? 14.4 : 16);
    turn(IRON,.54,[[40,0],[40,18],[44,25],[51,28],[58,26],[60,23],[60,0]]);
    turn(BRASS,.54,[[48,26],[49,28],[52,28.5],[53,26]]);
    turn(IRON,.62,[[-68,0],[-67,12],[-60,20],[-51,22],[-45,20],[-40,14],[-40,0]]);
    turn(BRASS,.62,[[-64,15],[-62,19],[-60,20.5],[-59,19]]);
    // Keep the two suspension loops on the belt.
    for (const z of [100,150]) turn(LEATHER,.36,[[z-5,0],[z-5,23],[z-4,25],[z+4,25],[z+5,23],[z+5,0]]);
  }
  if (type==='trident' || type==='spear') {
    const fork = type==='trident', r = fork ? 13.5 : 11.8;
    const foot = fork ? -550 : -1045, socket = fork ? 1085 : 955;
    turn(WOOD,1,[[foot+40,r*.9],[foot+100,r],[0,r],[620,r],[socket+15,r*.93]]);
    wrap(-56,112,r+2,14);
    if (fork) wrap(568,104,r+2,13);
    turn(IRON,1,[[foot,0],[foot+4,fork?8:3],[foot+26,fork?13:7],[foot+57,r+1],[foot+62,r+1],[foot+62,0]]);
    turn(IRON,1,[[socket,0],[socket,r+1.3],[socket+5,r+2],[socket+20,r+1],
      [socket+85,10],[socket+98,9],[fork?1223:1074,7],[fork?1223:1074,0]]);
    band(socket+7,r+2.35); band(socket+21,r+1.5); band(foot+57,r+1.5);
    // Peened transverse socket pin.
    turn(BRASS,1,[[-r-3,0],[-r-2,3],[-r,3.5],[r,3.5],[r+2,3],[r+3,0]],socket+14,0,true);
    if (!fork) {
      blade([[1050,6,6],[1070,11,5.9],[1095,18,5.2],[1120,21,4.7],[1140,20.7,4.2],
        [1170,18,3.5],[1200,13,3],[1235,6.6,2],[tip,0,0]],[[[1146,.49],[1215,.54]],[[1115,.5],[1190,.57]]],false);
    } else {
      // Ephesus spacing. Keep all three centres aligned with the hit model.
      turn(IRON,1,[[-56,0],[-53,6],[-45,7],[-18,8],[0,10],[18,8],[45,7],[53,6],[56,0]],1224,0,true);
      for (const x of [-50,0,50]) {
        const end = x ? tip : tip-6;
        turn(IRON,1,[[1222,6],[1230,6.8],[1247,5.6],[1330,4.7],[end-51,3.9],[end-40,3.1],[end-40,0]],x);
        blade([[end-63,4,4,x],[end-50,8.6,4.3,x],[end-46,8.8,4.2,x],[end-20,4.4,2.9,x],[end,0,0,x]],null,false);
      }
    }
  }
  if (type === 'gladius') {
    const stations = [[77,27,4],[100,26.8,3.8],[290,26,3.3],[tip-78,25.6,2.9],[tip-71,25,2.8],[tip-4,1.52,.38],[tip,0,0]];
    blade(stations, [[[181,.48],[306,1.05],[310,.36],[389,.7]],
      [[223,.6],[332,.8],[367,1.18],[375,.35],[410,.55]]]);
    const count = far ? 16 : 48;
    turn(BONE,.84,Array.from({length:count+1},(_,i) => {
      const t = i/count;
      return [-44+91*t,13.3+1.15*Math.cos(8*Math.PI*t)+.7*Math.abs(2*t-1)];
    }));
    turn(BRASS,.84,[[44,12],[44,15],[45,16],[47,16],[48,14]]);
    turn(WOOD,.62,[[46,0],[46,17],[47,22],[50,29],[54,35],[59,39],[63,40.5],[64,39.6],[65,41],[69,41.5],
      [70,40.5],[71,41.5],[74,41.5],[76,40.5],[76.5,38],[76.5,0]]);
    turn(BRASS,.62,[[63.5,40],[63.8,40.9],[64.6,41],[64.9,40.4]]);
    turn(BRASS,.61,[[76,0],[76,39],[76.6,40],[78,40],[78.8,39],[78.8,0]]);
    turn(BRASS,.86,[[-49,15],[-47,18],[-44,18],[-43,16],[-42,12]]);
    turn(WOOD,.85,[[-99,0],[-98,11],[-96,16],[-92,23],[-87,28],[-81,31],[-78,31.7],[-77,31],[-76,32],[-73,32.2],[-72,31],[-71,32],
      [-67,31.5],[-60,29],[-54,25],[-50,20],[-47,16],[-47,0]]);
    turn(BRASS,.85,[[-76,31.5],[-75.6,32.3],[-73.4,32.4],[-73,31.6]]);
    turn(BRASS,.9,[[-105,0],[-104,4],[-102,6],[-101,6],[-101,10],[-100,12],[-97,12],[-97,0]]);

  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // The UV seam is not a crease in the wood.
  const normals = g.attributes.normal;
  for (const [a,b] of seams) {
    p.fromBufferAttribute(normals,a).add(new T.Vector3().fromBufferAttribute(normals,b)).normalize();
    for (const i of [a,b]) normals.setXYZ(i,p.x,p.y,p.z);
  }
  g.applyMatrix4(toHand.clone().invert());
  mesh.geometry = g;
  mesh.material = material ??= finish(T,kitMaterial);
}
