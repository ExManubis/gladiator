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
