import {Vector3} from 'three/webgpu';

// Work in millimetres around the scan's joint centres before normals are built.
// Displace the palm behind the grip and taper the relief at the finger roots.
const bell = x => Math.exp(-x*x);
export function armRelief(H, pos) {
  const joint = name => new Vector3(...H.joint[H.bones.indexOf(name+'_r')]);
  const shoulder=joint('upperarm'), elbow=joint('lowerarm'), wrist=joint('hand');
  const upper=elbow.clone().sub(shoulder).normalize(), lower=wrist.clone().sub(elbow).normalize();
  const outer=upper.clone().cross(lower).normalize(), shaft=upper.add(lower).normalize();
  const back=shaft.clone().cross(outer);
  const heads=['index','middle','ring','pinky'].map(name=>joint(name+'_01'));
  const axis=heads[1].clone().sub(wrist).normalize();
  const dorsal=axis.clone().cross(heads[0].clone().sub(heads[3])).normalize();
  const across=dorsal.clone().cross(axis);
  const fingers=['index','middle','ring','pinky'].map((name,k)=>{
    const proximal=joint(name+'_02').sub(heads[k]);
    const length=proximal.length()*1000;
    const side=dorsal.clone().cross(proximal.normalize()).normalize();
    const crease=joint(name+'_02');
    const middle=joint(name+'_03').sub(crease);
    const span=middle.length()*1000;
    const edge=dorsal.clone().cross(middle.normalize()).normalize();
    return {proximal,length,side,crease,middle,span,edge};
  });
  const p=new Vector3(), r=new Vector3();
  for (let j=0;j<pos.length;j+=3) {
    p.fromArray(pos,j);
    r.subVectors(p,elbow).multiplyScalar(1000);
    if (r.lengthSq()<150*150) {
      const t=r.dot(shaft), x=r.dot(outer), z=r.dot(back);
      // Narrow the crease, keep the point of the ulna and separate
      // the lateral epicondyle from the rising extensor mass.
      const tip=bell((t+4)/25)*bell((x-3)/26)*bell((z-42)/24);
      const ridge=bell((t-5)/25)*bell((z-6)/22);
      const groove=bell((t-25)/18)*bell((z-9)/20);
      const extensor=bell((t-61)/41)*bell((z+17)/20);
      p.addScaledVector(back,.009*tip+.006*bell(t/36)*bell((z+69)/34));
      p.addScaledVector(outer,.001*bell((x-53)/27)*
        (6*ridge-4*groove+4*extensor-5*bell(t/53)));
    } else if (p.distanceToSquared(heads[1])<.015) {
      r.subVectors(p,wrist).multiplyScalar(1000);
      const depth=-r.dot(dorsal), width=r.dot(across), reach=r.dot(axis);
      // The thumb mound runs diagonally toward the wrist. Keep a shallow
      // channel between it and the heel of the hand on the little finger side.
      const thumb=bell((reach-42)/31)*bell((width-9-.23*reach)/23)*bell((depth-49)/21);
      const heel=bell((reach-37)/34)*bell((width+30)/19)*bell((depth-33)/17);
      const fold=bell((reach-55+.5*width)/5)*bell((width-3)/17)*bell((depth-39)/17);
      const web=bell((reach-63)/22)*bell((width-28)/21)*bell((depth-47)/17);
      let relief=-11*thumb-8*heel-5*web+1.4*fold, pad=-4.5*thumb-2.8*heel;
      const forward=7*thumb+5*heel;
      for (let k=0;k<4;k++) {
        r.subVectors(p,heads[k]).multiplyScalar(1000);
        const t=r.dot(axis), x=r.dot(across), z=r.dot(dorsal);
        // Follow each finger's own axis to round the sides of the
        // proximal phalanx without adding thickness against the hilt.
        const {proximal,length,side,crease,middle,span,edge}=fingers[k];
        const along=r.dot(proximal), lateral=r.dot(side);
        // A rounded cross-section across the joint, with a slight
        // narrowing at each crease. Stay clear of neighbouring fingers.
        r.subVectors(p,crease).multiplyScalar(1000);
        const offset=r.dot(edge), distance=r.dot(middle);
        const blend=Math.max(0,Math.min(1,.5+distance/12));
        const sideOffset=lateral+(offset-lateral)*blend;
        const height=r.dot(dorsal)+3;
        const radius=Math.hypot(sideOffset,height);
        if (radius<15 && along>0) {
          const base=bell((along-.59*length)/(.43*length));
          const cushion=bell((distance-.53*span)/(.54*span));
          const tip=bell((distance-span-6)/9);
          const volume=(2.1*base+2.6*cushion+1.4*tip)*
            Math.min(1,along/12,(15-radius)/4)*bell((radius-8.8)/6);
          pad+=volume*sideOffset/10;
          relief+=volume*height/10;
        }
        if (z<0 || Math.abs(x)>39) continue;
        // The tendon paths converge toward the centre of the wrist.
        const track=x-(1.4-k)*t*.16;
        const tendon=bell((t+38)/31)*(2.2*bell(track/4.7)-.45*bell(track/9));
        const crown=bell((t+3)/13)*bell(x/9.3);
        const hollow=bell((t+10)/15)*bell((Math.abs(x)-10)/4);
        // Taper into the hinge on both sides. Linear skinning loses
        // volume on either side of the centre when the joint flexes.
        const pip=(bell((distance+9)/7)+bell((distance-9)/7))*bell(lateral/9);
        relief+=Math.min(1,z/4)*([5.6,6.6,5.5,4][k]*crown-.65*hollow+tendon+3.6*pip);
      }
      p.addScaledVector(axis,forward*.001).addScaledVector(dorsal,relief*.001).addScaledVector(across,pad*.001);
    }
    p.toArray(pos,j);
  }
}

// A wide blend across both phalanges pulls the skin beyond the bend
// when the fist closes. Centre the rolling surface on the joint.
export function fingerWeights(H,pos,indices,weights) {
  const offset=new Vector3();
  for (const finger of ['index','middle','ring','pinky']) {
    const [a,b,c]=[1,2,3].map(i=>H.bones.indexOf(finger+'_0'+i+'_r'));
    if (Math.min(a,b,c)<0) continue;
    const center=new Vector3(...H.joint[b]);
    const axis=new Vector3(...H.joint[c]).sub(new Vector3(...H.joint[a])).normalize();
    for(let i=0;i<pos.length/3;i++) {
      const t=offset.fromArray(pos,i*3).sub(center).dot(axis)*1000;
      if(Math.abs(t)>18) continue;
      let first=-1,second=-1;
      for(let j=4*i;j<4*i+4;j++) {
        if(indices[j]===a) first=j;
        if(indices[j]===b) second=j;
      }
      if(first<0 || second<0) continue;
      const total=weights[first]+weights[second];
      const u=Math.max(0,Math.min(1,.5+t/16));
      const blend=.91*Math.min(1,(18-Math.abs(t))/7);
      weights[second]+=(total*u*u*(3-2*u)-weights[second])*blend;
      weights[first]=total-weights[second];
    }
  }
}
