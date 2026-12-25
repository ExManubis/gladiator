// Rest-space relief in metres. Work relative to the rig so a short fighter
// and a tall one keep their own proportions. Leave joints and eyelids alone.
const bell = x => Math.exp(-x*x);
export function sculpt(H, pos, url) {
  const match = /body_(mur|thr|ret|sec)\.bin/.exec(url);
  if (!match) return false;
  const joint = name => H.joint[H.bones.indexOf(name)];
  const head = joint('head'), eye = joint('eye_l'), chest = joint('spine_03');
  const scale = head[1]/1.54;
  const volume = ({mur:1.13,thr:.90,sec:1.04,ret:.86})[match[1]];
  for (let j=0;j<pos.length;j+=3) {
    const x=pos[j], y=pos[j+1], z=pos[j+2], side=Math.sign(x);
    const u=Math.abs(x)/scale, v=(y-chest[1])/scale;
    if (y>head[1]-.06*scale && z>eye[2]-.047*scale && u<.095) {
      // The unhelmeted net fighter carries his own facial planes.
      if (match[1]==='ret') continue;
      const h=(y-eye[1])/scale, front=bell((z-eye[2]-.012)/.05);
      const cheek=bell((u-.048)/.021)*bell((h+.03)/.016);
      const brow=bell((u-.033)/.029)*bell((h-.024)/.012);
      const jaw=bell((u-.058)/.022)*bell((h+.082)/.025);
      // Soften the hollow below the cheek into the jaw. Keep the
      // socket, lip seam and eyelid vertices out of the relief.
      const hollow=bell((u-.053)/.016)*bell((h+.055)/.017);
      const bridge=bell(u/.009)*bell((h-.011)/.021);
      const chin=bell(u/.024)*bell((h+.098)/.012);
      pos[j+2]+=scale*front*(.0022*chin*volume+.0018*bridge-.0026*hollow);
      pos[j]+=side*scale*front*(.003*jaw*volume+.0016*cheek);
      pos[j+2]+=scale*front*(.0024*cheek+.003*brow*volume-.0015*jaw);
    } else if (v>-.16 && v<.26 && u<.20 && z>0) {
      const front=bell((z-.108*scale)/(.074*scale));
      const pec=bell((u-.082)/.068)*bell((v-.14)/.052);
      const sternum=bell(u/.014)*bell((v-.13)/.055);
      const core=bell((u-.036)/.028)*(bell((v-.058)/.028)+bell((v-.002)/.026)+bell((v+.054)/.026));
      const flank=bell((u-.11)/.029)*bell((v+.008)/.083);
      const clavicle=bell((v-.218-.017*Math.sin(u*19))/.009)*bell((u-.087)/.075);
      const ribs=bell((u-.134)/.031)*bell((v-.065)/.066);
      const serratus=ribs*Math.cos(172*(v-.6*u));
      pos[j+2]+=scale*front*volume*(.0034*clavicle+.0019*serratus);
      pos[j+2]+=scale*front*volume*(.0075*pec-.002*sternum+.0038*core+.003*flank);
    } else if (z<0 && v>-.13 && v<.23 && u<.20) {
      const back=bell((z/scale+.125)/.065);
      const spine=bell(u/.013)*bell((v-.04)/.16);
      const lat=bell((u-.115-.24*v)/.045)*bell((v-.09)/.115);
      pos[j+2]+=scale*back*volume*(.0028*spine-.005*lat);
    }
  }
  return true;
}

// Compact paint masks on the actual rest shape. They travel with the skin
// when the neck turns, unlike gradients measured from world height. One
// unsigned byte per channel: cheek / nose, beard, soft eye socket, contour.
const ramp = x => Math.max(0, Math.min(1,x));
export function complexion(H, pos, url, lips) {
  const b = new Uint8Array(pos.length/3*4);
  const a = H.eye.l, c = H.eye.r;
  const ex=(a[0]+c[0])/2, ey=(a[1]+c[1])/2, ez=(a[2]+c[2])/2;
  const chest = H.joint[H.bones.indexOf('spine_03')], scale=ey/1.57;
  const raker = url.endsWith('body_att3.bin.z');
  const veteran=/body_ref\./.test(url), fighter=!/body_(ref|att)/.test(url);
  let mouth=0;
  for (const i of lips) mouth += pos[i*3+1];
  mouth=(mouth/lips.length-ey)/scale;
  for (let j=0,i=0; j<pos.length; j+=3,i+=4) {
    const x=Math.abs(pos[j]-ex)/scale, y=(pos[j+1]-ey)/scale, z=(pos[j+2]-ez)/scale;
    if (y>-.13 && y<.10 && z>-.06 && x<.09) {
      const front=ramp((z+.052)/.047);
      const cheek=bell((x-.044)/.025)*bell((y+.032)/.019);
      const nose=bell(x/.016)*bell((y+.025)/.018);
      const temple=bell((x-.055)/.014)*bell((y-.019)/.022);
      const eye=bell((x-.029)/.023)*bell((y+.004)/.013);
      const line=mouth+.037*ramp((x-.023)/.034);
      const jaw=ramp((line-y)/.022)*ramp((y+.125)/.022)*ramp((.073-x)/.015);
      const upper=bell(x/.024)*bell((y-mouth-.011)/.006);
      const lip=bell(Math.max(0,x-.012)/.012)*bell((y-mouth)/.007);
      b[i]=Math.round(255*front*ramp(cheek+.85*nose+.3*temple));
      b[i+1]=Math.round(255*ramp(jaw+upper)*(1-lip)*(.46+.54*front)*(veteran ? .55 : 1));
      b[i+2]=Math.round(255*front*eye);
      if (raker) {
        // Beard follows the angle of the jaw. Reserve the contour channel
        // on this tunic-wearing character for brow and orbital occlusion.
        const arch=bell((x-.029)/.023)*bell((y-.014+.26*Math.abs(x-.032))/.006);
        const beard=ramp((line+.005-y)/.016)*ramp((y+.133)/.025)*ramp((.078-x)/.014);
        b[i+1]=Math.round(255*ramp(beard+1.4*upper)*(1-lip)*(.72+.28*front));
        b[i+2]=0;
        b[i+3]=Math.round(255*front*ramp(arch+.17*eye+.13*bell((y+.012)/.006)*bell((x-.03)/.021)));
      }
    }
    const v=(pos[j+1]-chest[1])/scale;
    if (fighter && v>-.15 && v<.23 && x<.19 && pos[j+2]>.01) {
      const pec=bell((v-.097-.85*(x-.066)**2)/.015)*bell((x-.073)/.066);
      const furrow=bell(x/.012)*bell((v-.117)/.072);
      const ribs=bell((x-.123)/.035)*bell((v-.023)/.076);
      const seam=bell(x/.009)*bell(v/.085);
      const side=bell((x-.069+.18*v)/.015)*bell(v/.073);
      b[i+3]=Math.round(255*ramp(.68*pec+.82*furrow+.46*ribs+.54*seam+.47*side));
    }
  }
  return b;
}

// A local breath shape for bare torsos. Fully expanded the lower ribs
// move out a few millimetres. Fade to zero at the belt and armpits.
// The arms, grip, rigid armour and collision joints stay put.
export function inhaleShape(H, pos) {
  const q = new Float32Array(pos.length);
  const mid = H.joint[H.bones.indexOf('spine_03')][1];
  const k = H.joint[H.bones.indexOf('upperarm_l')][1]-mid;
  for (let j=0;j<pos.length;j+=3) {
    const x=pos[j], y=(pos[j+1]-mid)/k, z=pos[j+2];
    if (y<=-.34 || y>=.9 || Math.abs(x)>=.184) continue;
    const edge=ramp((.184-Math.abs(x))/.06)*ramp((.9-y)/.25)*ramp((y+.34)/.28);
    const chest=edge*bell((y-.35)/.48), front=ramp((z+.025)/.10);
    q[j]=.0034*chest*x/.12;
    q[j+1]=.0034*chest*front;
    q[j+2]=.0061*chest*front-.0019*chest*(1-front);
  }
  return q;
}

// The scanned mouth has raised corners even at rest. Neutralise the
// smile on the unhelmeted faces, with a tighter set on the net fighter.
// Carry the lining by exactly the same distance at its matching lip rim.
export function setMouth(H, pos, url, like, lining) {
  const match=/body_(ret|ref2?|att[23]?)\./.exec(url);
  if (!match) return;
  let x=0, y=0, z=0;
  for (const i of like) {
    x+=pos[i*3]; y+=pos[i*3+1]; z+=pos[i*3+2];
  }
  x/=like.length; y/=like.length; z/=like.length;
  const depth=({ret:.0037,ref:.0038,ref2:.0033,att:.0021,att2:.0021,att3:.0046})[match[1]];
  const shift = i => {
    const u=(pos[i*3]-x), v=pos[i*3+1]-y, w=pos[i*3+2]-z;
    return depth*bell((Math.abs(u)-.024)/.014)*bell(v/.017)*bell((w+.007)/.027);
  };
  for (let j=0;j<like.length;j++) lining[j*3+1]-=shift(like[j]);
  for (let j=1;j<pos.length;j+=3) {
    if (Math.abs(pos[j]-y)<.055 && pos[j+1]>z-.065) pos[j]-=shift((j-1)/3);
  }
}

// The scan's mouth bag was sewn in polar-angle order. At rest the lip
// seam is almost flat, so upper and lower vertices get interleaved by
// that sort. Sew each quad to a real lip edge and keep the rim watertight.
export function mouthSeam(H, pos, triangles, shared, like, lining) {
  const rim=(like.length-1)/2;
  const ids=new Int16Array(pos.length/3).fill(-1), edges=[];
  for (let i=0;i<rim;i++) {
    ids[shared[like[i]]]=i;
    for (let k=0;k<3;k++) lining[i*3+k]=pos[like[i]*3+k];
  }
  for (let j=0;j<triangles.length;j+=3) {
    for (let k=0;k<3;k++) {
      const a=ids[shared[triangles[j+k]]];
      if (a<0) continue;
      const b=ids[shared[triangles[j+(k+1)%3]]];
      if (b>=0) edges.push(b,a,a+rim, b,a+rim,b+rim, b+rim,a+rim,rim*2);
    }
  }
  return edges.length===9*rim ? new Uint16Array(edges) : H.get('mouth_index');
}
