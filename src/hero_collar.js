// Neck, clavicles and shoulder girdle. Work in millimetres relative
// to the glenohumeral joint. Keep the rig, hand contacts and skull fixed.
const bell = x => Math.exp(-x*x);
function fade(a,b,x) {
  const t = Math.min(1,Math.max(0,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

export function collar(H, pos, url, indices, weights, flex, triangles) {
  const build = /body_([^/]+)\.bin/.exec(url)[1];
  const fighter = flex.length>0;
  const joint = key => H.joint[H.bones.indexOf(key)];
  const [width,level] = joint('upperarm_l');
  const unit = level/1366, span = width/unit;
  const spine = H.bones.indexOf('spine_04');
  const clav = ['clavicle_r','clavicle_l'].map(b=>H.bones.indexOf(b));
  const size = ({mur:1.16,thr:1.03,sec:1,ret:.79})[build] ?? .55;
  // Less soft tissue over the clavicles on the leaner builds.
  const relief=({mur:.76,thr:.94,sec:.87,ret:1})[build] ?? 0;
  // Depth of the saddle over the free shoulder with the elbow drawn back.
  const support=({thr:12,sec:8,mur:5,ret:4})[build] ?? 0;
  const free = build==='ret' ? -1 : 1;
  const rollMask=new Float32Array(pos.length/3);
  const detail=fighter ? new Float32Array(pos.length/3) : null;
  const smooth=new Float32Array(pos.length/3);
  for(let j=0;j<pos.length;j+=3) {
    const y=(pos[j+1]-level)/unit;
    if(y < -152 || y > 141) continue;
    const x=pos[j]/unit, u=Math.abs(x), z=pos[j+2]/unit;
    if(u>span+157) continue;
    const side=Math.sign(x), outside=u-span;
    const exposed=fighter && side===free;
    const open=fighter ? 1 : fade(94,57,u)*fade(17,62,y);
    const top=fade(-50,39,y)*fade(141,96,y);
    const front=fade(-14,80,z), back=fade(6,-60,z);
    const throat=fade(-13,50,y)*fade(125,82,y)*fade(111,67,u);
    // Two heads of the sternocleidomastoid diverge above the sternum.
    // Taper into the mastoid below the ear, leaving the jaw alone.
    const tendon=bell((u-13-.43*y)/12)*bell((z-92+.37*y)/33);
    const lateral=bell((u-39-.21*y)/15)*bell((z-74+.31*y)/30);
    const notch=bell(u/14)*bell((y-10)/20);
    const neck=throat*(5.6*tendon+3.1*lateral-3.1*bell((u-56)/18)*bell((z-33)/19));
    let dx=neck*.57, dy=0, dz=neck*.84+front*(2.5*throat*bell(u/11)-5.8*notch);
    // Fill the rear wedge up to the nape, then slope down over the
    // shoulder blade. The acromion should sit below the neck root.
    const slope=bell((u-60)/43)*bell((z+35)/72)*top;
    const hollow=bell((u-118)/47)*top*bell((z+9)/89);
    dy+=size*4*slope-(build==='sec'?3:9)*hollow;
    dx+=size*1.5*slope;
    dz-=size*back*(7*bell((u-43)/36)*bell((y-36)/83)
      +6*bell((u-101+.46*y)/53)*bell((y+10)/63)-4*bell(u/13)*bell(y/97));

    // Collar bones follow a shallow S from the jugular notch outwards.
    const t=u/span, bone=5+23*t+5*Math.sin(t*5);
    const across=front*fade(3,24,u)*fade(.99,.62,t);
    const ridge=across*bell((y-bone)/13);
    const fossa=across*bell((y-bone-23)/18);
    if(!fighter) {
      dz+=6.7*ridge-5.3*fossa-2.7*across*bell((y-bone+18)/16);
      dy+=3*ridge-3*fossa;
    }
    if(fighter) {
      // Lengthen the slope from the nape, blending through the upper
      // trapezius into the outer third of the clavicle.
      const trap=top*bell((u-97)/48)*bell((z+17)/92);
      dy-=(build==='sec'?13:9)*trap;
      dx-=3*throat*bell((u-66)/27)*bell(z/58);
      // The sternal head emerges at the notch and fans back under
      // the ear. Leave a shallow triangle between the two heads.
      const cord=fade(0,32,y)*fade(115,72,y)*bell((z-91+.49*y)/32)
        *bell((u-14-.53*y)/14);
      const plane=throat*bell((u-50-.24*y)/23)*bell((z-51)/30);
      dx+=relief*(2.5*cord-2*plane);
      dz+=relief*(5*cord-3*plane-4*notch*front);
      // Carry the bony edge out across the chest. Let it flatten
      // towards the shoulder where the surface faces upward.
      // One crest, with a much longer fall into the clavicular head
      // of the pectoral than into the hollow above the bone.
      const distance=y-bone;
      const edge=across*bell(distance/(distance<0?33:19));
      const shelf=fade(47,154,u);
      const apron=front*fade(0,42,u)*fade(span+15,span-49,u)
        *bell((distance+43)/49);
      dz+=relief*(6.4*edge-3.1*fossa+3.6*apron);
      dy+=relief*(2.5*shelf*edge-1.6*fossa);
      // Spread elevation over the clavicle. A small motion at the
      // shoulder must not drag the side of the neck along with it.
      const share=fade(14,79,u)*fade(span+34,108,u)*fade(-86,4,y)*fade(123,63,y);
      if(share>0) {
        const i=j/3, bone=clav[+(x>0)];
        let a=-1,b=-1;
        for(let k=0;k<4;k++) {
          const id=indices.getComponent(i,k);
          if(id===bone) a=k;
          if(id===spine) b=k;
        }
        if(a>=0 && b>=0) {
          const w=weights.getComponent(i,a), move=w*share*.22;
          weights.setComponent(i,a,w-move);
          weights.setComponent(i,b,weights.getComponent(i,b)+move);
        }
      }
      const roof=fade(-98,44,y)*fade(110,62,y)*bell((z+17)/124);
      // Carry the lateral trapezius onto the acromion. Blend the
      // crest into the deltoid without filling the hollow in front.
      const rear=bell((z+94)/51)*fade(-69,8,y)*fade(89,45,y);
      const bridge=exposed ? support*rear*(
        bell((outside-21)/43)-.32*bell((outside-83)/37)) : 0;
      dy+=bridge;
      dy-=(exposed?24:8)*roof*bell((outside-24)/72);
      smooth[j/3]=fade(48,142,u)*fade(span+150,span+62,u)*fade(-94,17,y)*fade(118,62,y);
      dy+=roof*(exposed?5:3)*bell((outside+33)/43);
      dy+=exposed ? 8*bell((outside-96)/39)*bell((y+12)/54)*bell((z+30)/85) : 0;
      const reach=flex[side>0?2:3];
      // Run the anterior and posterior deltoid into the arm. Keep
      // the sleeve rim clear on the wrapped side.
      if(exposed) {
        const wrap=bell((outside-52+.41*y)/71)*bell((y+31)/94)*fade(-152,-99,y);
        // The deltopectoral groove runs down and out from the clavicle.
        // Taper the pec into the humerus above the axillary fold.
        const face=fade(-14,42,z)*fade(34,2,y)*fade(-148,-112,y);
        const acrossArm=outside+24+.55*y;
        const groove=face*bell(acrossArm/19)*bell((y+33)/47);
        const fan=face*bell((acrossArm+39)/42)*bell((y+62-.25*outside)/44);
        const cap=face*bell((acrossArm-45)/43)*bell((y+40)/61);
        const tie=face*bell((outside-11)/42)*bell((y+79)/29);
        const taper=fade(157,122,outside)*face*bell((outside-110-.28*y)/26)*bell((y+78)/48);
        // Blend the deltoid into the triceps along the upper-arm axis.
        const lateral=(outside+y)*.707, down=(outside-y)*.707;
        const crown=bell((down-72)/64)*fade(17,89,lateral)*bell((z+34)/106);
        const insertion=bell((down-132)/46)*fade(5,52,lateral)*bell((z+64)/67);
        dx+=4*wrap-8*crown+6*insertion;
        dy+=9*insertion-4*crown;
        rollMask[j/3]=fade(-64,16,outside)*fade(157,124,outside)*fade(-150,-64,y)*fade(88,31,y);
        smooth[j/3]=Math.max(smooth[j/3],rollMask[j/3]);
        // Round the cap forward and narrow it as it meets the biceps.
        const form=relief*(9*cap+5*fan-2*groove-3*taper);
        detail[j/3]=unit*relief*(2*cap-3.2*groove-2*taper);
        dz+=(front-back)*5*wrap+form+6*tie;
        dx+=.43*form+3*tie;
        dy+=2*cap+3*tie;
        // The front fold shortens and rises as the elbow comes forward.
        reach[j]-=side*unit*(4*cap+3*tie);
        reach[j+1]+=unit*(7*tie+4*fan);
        reach[j+2]+=unit*relief*(4*cap+3*fan-2*groove);
        // Spread the arm twist through the front fold along connected skin.
        const pit=bell(outside/44)*bell((y+114)/46)*fade(-152,-128,y)*fade(-8,53,z);
        rollMask[j/3]=Math.max(rollMask[j/3],pit);
        dz+=5*pit;
        dy+=4*pit;
        smooth[j/3]=Math.max(smooth[j/3],pit);
        dy-=3*wrap;
        dx+=4*bell((outside-125)/31)*bell((y+28)/41)*bell((z+46)/62);
      }
      // Protraction brings the clavicle forward and rolls the blade
      // outward. Use the same smoothed weight as the pectoral.
      const roll=top*fade(25,126,u)*fade(span+67,span,u);
      reach[j]+=unit*side*roll*back*8;
      // Pivot about the sternum as the arm advances. The outer
      // clavicle rises with the deltoid and tensions the neck.
      // Ease off as the advancing clavicle takes up the slope.
      reach[j+1]+=unit*(roll*(exposed?6:2)+2*edge*shelf-.68*bridge);
      reach[j+2]+=unit*relief*(2*cord-1.6*fossa);
      // Keep the upper fibres moving with the collar as the arm
      // advances, tapering into the separate reach shape below.
      reach[j+1]+=unit*apron*3;
      reach[j+2]+=unit*(roll*5+apron*2);
    }
    pos[j]+=unit*open*side*dx;
    pos[j+1]+=unit*open*dy;
    pos[j+2]+=unit*open*dz;
  }
  if(!fighter) return;
  // Ease the step from the clavicle down to the chest across UV seams.
  for(let i=0;i<smooth.length;i++) {
    const j=i*3, y=(pos[j+1]-level)/unit, z=pos[j+2]/unit;
    const chest=fade(52,127,z)*fade(176,106,Math.abs(pos[j])/unit)
      *fade(-194,-131,y)*fade(58,1,y);
    const upper=fade(24,93,z)*fade(span+54,span-8,Math.abs(pos[j])/unit)
      *fade(-132,-64,y)*fade(71,12,y);
    smooth[i]=Math.max(smooth[i],.78*chest,upper);
    rollMask[i]=Math.max(rollMask[i],upper*.58);
  }
  // Blend both shoulder blades into the ribs, including the wrapped
  // side. Keep the centre furrow and the free edge of the armpit.
  for(let i=0;i<smooth.length;i++) {
    const j=i*3, y=(pos[j+1]-level)/unit, z=pos[j+2]/unit;
    if(z>-52 || y < -282 || y>81) continue;
    const u=Math.abs(pos[j])/unit;
    const blade=fade(-52,-108,z)*fade(-282,-175,y)*fade(81,20,y)
      *fade(0,40,u)*fade(span+48,span-17,u);
    if(!blade) continue;
    smooth[i]=Math.max(smooth[i],blade);
    rollMask[i]=Math.max(rollMask[i],.92*blade);
    // Keep the rib surface anchored to the thorax when the arm lifts.
    const share=blade*fade(20,-110,y)*.44;
    for(let k=0;k<4;k++) {
      if(indices.getComponent(i,k)!==clav[+(pos[j]>0)]) continue;
      for(let b=0;b<4;b++) if(indices.getComponent(i,b)===spine) {
        const w=weights.getComponent(i,k);
        weights.setComponent(i,k,w*(1-share));
        weights.setComponent(i,b,weights.getComponent(i,b)+w*share);
        break;
      }
    }
  }
  soften(pos,triangles,smooth,indices,weights,rollMask);
  // Restore the narrow separation after smoothing the broader cap.
  for(let i=0;i<detail.length;i++) if(detail[i]) {
    pos[3*i]+=free*.48*detail[i];
    pos[3*i+2]+=detail[i];
  }
}

// Smooth the high curvature at the acromion in mesh space. Average
// across matching UV seams, never across the gap under the arm.
function soften(pos,triangles,mask,indices,weights,rollMask) {
  const keys=new Map(), ids=new Int32Array(mask.length), points=[];
  for(let i=0;i<mask.length;i++) {
    const j=i*3;
    if(!mask[i]) { ids[i]=i; continue; }
    const key=pos[j]+','+pos[j+1]+','+pos[j+2];
    if(!keys.has(key)) keys.set(key,i);
    ids[i]=keys.get(key);
    points.push(i);
  }
  const adjacent=new Map();
  for(let i=0;i<triangles.length;i+=3) {
    for(let k=0;k<3;k++) {
      const a=ids[triangles[i+k]];
      if(!mask[a]) continue;
      if(!adjacent.has(a)) adjacent.set(a,new Set());
      adjacent.get(a).add(ids[triangles[i+(k+1)%3]]).add(ids[triangles[i+(k+2)%3]]);
    }
  }
  // Smooth the influence of the collar and each twist joint over
  // the same surface. Keep four influences and normalise after pruning.
  const blend = new Map();
  for(const a of adjacent.keys()) {
    if(!rollMask[a]) continue;
    const visited = new Set([a]);
    let frontier = [a];
    const totals = new Map();
    for(let depth=0;depth<6;depth++) {
      const next = [];
      const factor = bell(depth/3.6);
      for(const b of frontier) {
        for(let k=0;k<4;k++) {
          const id=indices.getComponent(b,k), w=weights.getComponent(b,k);
          if(w) totals.set(id,(totals.get(id)||0)+w*factor);
        }
        for(const c of adjacent.get(b) ?? []) if(!visited.has(c)) {
          visited.add(c); next.push(c);
        }
      }
      frontier=next;
    }
    const sum=[...totals.values()].reduce((a,b)=>a+b,0);
    for(const [id,w] of totals) totals.set(id,w/sum*rollMask[a]);
    for(let k=0;k<4;k++) {
      const id=indices.getComponent(a,k), w=weights.getComponent(a,k);
      totals.set(id,(totals.get(id)||0)+w*(1-rollMask[a]));
    }
    const best=[...totals].sort((a,b)=>b[1]-a[1]).slice(0,4);
    const total=best.reduce((s,[,v])=>s+v,0);
    blend.set(a,best.map(([id,w])=>[id,w/total]));
  }
  for(const i of points) {
    const list=blend.get(ids[i]);
    if(list) for(let k=0;k<4;k++) {
      indices.setComponent(i,k,list[k]?.[0]??0);
      weights.setComponent(i,k,list[k]?.[1]??0);
    }
  }
  const tmp=new Float32Array(pos.length);
  for(let pass=0;pass<16;pass++) {
    for(const [a,ring] of adjacent) {
      for(let k=0;k<3;k++) {
        const j=a*3+k;
        let sum=0;
        for(const b of ring) sum+=pos[b*3+k];
        tmp[j]=pos[j]+.54*(pass<8?mask[a]:rollMask[a])*(sum/ring.size-pos[j]);
      }
    }
    for(const i of points) if(adjacent.has(ids[i])) {
      for(let k=0;k<3;k++) pos[i*3+k]=tmp[ids[i]*3+k];
    }
  }
}
