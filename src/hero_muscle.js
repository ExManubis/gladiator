// Corrective shapes are measured in the bind pose, before skinning. The
// geometry is shared by the cast. Only the weights belong to an actor.
import { Vector3, Quaternion, MathUtils } from 'three';
const bell = x => Math.exp(-x*x);
const fade = (a,b,x) => MathUtils.smoothstep((x-a)/(b-a),0,1);

export function muscles(H, pos, url, portrait) {
  const build = /body_(mur|thr|ret|sec)\.bin/.exec(url)[1];
  const tone = {mur:.42, thr:.68, sec:.90, ret:1}[build];
  const leanBack = build==='ret' ? 1 : .62;
  const bare = build==='ret' ? -1 : 1;
  const plate = portrait.startsWith('pro');
  // Depth correction in metres, scaled to the rib cage of each build.
  const flatten = {mur:.010,thr:.015,sec:.019,ret:.014}[build];
  const joint = k => H.joint[H.bones.indexOf(k)];
  const scale = joint('spine_03')[1]/1.128;
  const shapes = Array.from({length:6},()=>new Float32Array(pos.length));
  const [curl,brace,left,right,kneeL,kneeR] = shapes;
  // Project along the arm or thigh so the muscle belly tapers into
  // the tendon even on a shorter skeleton.
  function axis(base,end) {
    const a=joint(base+'_l'), b=joint(end+'_l');
    const d=b.map((v,k)=>v-a[k]), len2=d.reduce((s,v)=>s+v*v,0);
    return (x,y,z)=>{
      x-=a[0]; y-=a[1]; z-=a[2];
      const t=(x*d[0]+y*d[1]+z*d[2])/len2;
      x-=t*d[0]; y-=t*d[1]; z-=t*d[2];
      const radius=Math.max(.001,Math.hypot(x,y,z));
      return [t,x/radius,y/radius,z/radius,radius];
    };
  }
  const arm=axis('upperarm','lowerarm'), leg=axis('thigh','calf');
  for(let j=0;j<pos.length;j+=3) {
    const x=pos[j], y=pos[j+1], z=pos[j+2], side=Math.sign(x);
    const u=Math.abs(x)/scale, v=y/scale-1.128, depth=z/scale;
    if(v<-.65 || v>.31) continue;
    if(u<.23 && v>-.115) {
      const centre=fade(.228,.16,u)*fade(-.115,-.047,v)*fade(.285,.218,v);
      const front=plate ? 0 : centre*fade(.035,.117,depth);
      const back=centre*fade(-.018,-.102,depth);
      const rib=bell((u-.122-.28*v)/.033)*bell((v-.041)/.069);
      const belly=bell((u-.036)/.036)*bell((v-.01)/.101);
      const groove=bell((u-.073-.14*v)/.015)*bell(v/.09);
      const seam=bell(u/.012)*bell(v/.093);
      const mid=v+.09*u+.004*side;
      const bands=bell((mid-.04)/.011)+.8*bell((mid+.019)/.012);
      // Fan toward the clavicle. Leave a softer broad plane on the heavy build.
      const fan=bell((v-.178-.21*(u-.09))/.071)*bell((u-.083)/.079);
      const line=bell((u-.158+.36*(v-.18))/.024)*bell((v-.184)/.05);
      // Let the blade lie against the rib cage. The base mesh already
      // carries its crest and medial border, particularly on the lean builds.
      const scapula=bell((v-.137+.24*(u-.096))/.072)*bell((u-.108)/.070);
      pos[j+2]+=scale*tone*(front*(.004*fan-.003*line+.003*belly*(1-1.65*bands)
        -.005*groove-.004*seam+.0035*rib*Math.sin(161*(v-.52*u)))
        +back*(.008*scapula-.003*bell((u-.059)/.034)*bell((v-.130)/.090)));
      // Spread the lower bulge into a broad plane from sternum to
      // armpit. Keep the lower border, but carry the ribs up behind it.
      // The plated build already has a fitted, recessed chest.
      if (front) {
        const panel = front*fade(.192,.128,u);
        const lower = bell((v-.072)/.039);
        const face = bell((v-.141)/.080)*(.78+.22*bell((u-.086)/.085));
        pos[j+2]+=scale*panel*(.006*lower-flatten*face);
      }
      // As the elbow moves forward the outer pec slides up and inward,
      // and the shoulder blade travels out over the back of the ribs.
      const reach=side>0 ? left : right;
      const pec=front*fade(.005,.068,u)*bell((u-.113)/.093)*bell((v-.151)/.085);
      // Let the inferior angle swing farther laterally than the upper
      // border. As the arm reaches forward, the medial edge settles
      // against the ribs and the rear deltoid carries the fullness.
      const blade=back*fade(.008,.066,u)*bell((u-.104)/.080)*bell((v-.132)/.110);
      const lower=fade(.206,.074,v);
      const inner=back*bell((u-.065-.16*(v-.128))/.042)*bell((v-.139)/.087);
      const outer=back*bell((u-.143)/.046)*bell((v-.174)/.075);
      reach[j]=side*((.008+.009*lower)*blade-.010*pec);
      reach[j+1]=.009*pec+.005*blade+.006*outer;
      reach[j+2]=.002*pec+.004*blade+leanBack*(.004*inner-.005*outer)+.005*front*rib;
      const core=front*bell((v-.006)/.082);
      brace[j]=side*.005*centre*fade(.08,.17,u)*bell(v/.09);
      brace[j+1]=-.006*core;
      brace[j+2]=core*(.007*belly-.006*groove-.004*seam-.007*bands*belly-.004);
    }
    if(side===bare && u>.14 && v>-.09) {
      const [t,a,b,c,r]=arm(Math.abs(x),y,z);
      const mask=fade(.14,.223,u)*fade(.13,.095,r)*fade(-.18,.08,t)*fade(.94,.73,t);
      const cap=bell((t-.155)/.19)*fade(-.48,.46,b);
      const biceps=fade(-.21,.74,c)*bell((t-.50)/.22);
      const triceps=fade(.22,-.61,c)*bell((t-.42)/.26);
      const split=bell((t-.334-.11*c)/.075)*fade(-.18,.55,b);
      const rest=mask*tone*(.002*cap+.006*triceps+.004*biceps-.001*split);
      const flex=mask*(.014*biceps-.004*triceps-.005*fade(.05,.75,c)*bell((t-.75)/.14));
      pos[j]+=side*a*rest; pos[j+1]+=b*rest; pos[j+2]+=c*rest;
      curl[j]=side*a*flex; curl[j+1]=b*flex; curl[j+2]=c*flex;
    }
    if(v<-.29 && u<.27) {
      const [t,a,b,c,r]=leg(Math.abs(x),y,z);
      const mask=fade(.40,.63,t)*fade(.96,.81,t)*fade(.151,.106,r)*fade(.012,.055,u);
      const outer=bell((t-.63)/.24)*fade(-.05,.75,a);
      const inner=bell((t-.80)/.13)*fade(.07,-.65,a);
      const quad=mask*fade(-.22,.65,c)*(.006*outer+.007*inner+.004*bell(a/.37));
      const knee=side>0 ? kneeL : kneeR;
      knee[j]=side*a*quad; knee[j+1]=b*quad; knee[j+2]=c*quad;
      pos[j]+=tone*knee[j]; pos[j+2]+=tone*knee[j+2];
    }
  }
  return shapes;
}

const p=new Vector3(), q=new Vector3(), d=new Vector3(), inv=new Quaternion();
function bend(a,b,c) {
  p.setFromMatrixPosition(a.matrixWorld);
  q.setFromMatrixPosition(b.matrixWorld);
  d.setFromMatrixPosition(c.matrixWorld);
  return 1+p.sub(q).normalize().dot(d.sub(q).normalize());
}

export function driveMuscles(B, weights, start, net) {
  const arm=net ? B.upperarm_r : B.upperarm_l;
  const elbow=net ? B.lowerarm_r : B.lowerarm_l;
  const hand=net ? B.hand_r : B.hand_l;
  let warm=false;
  return dt=>{
    // The hand IK and foot plants have already run. Read the resulting
    // angles, including cases where contact shortened a strike.
    hand.updateWorldMatrix(true,false);
    (net ? B.lowerarm_l : B.lowerarm_r).updateWorldMatrix(true,false);
    B.foot_l.updateWorldMatrix(true,false);
    B.foot_r.updateWorldMatrix(true,false);
    const follow=(slot,value)=>{
      const i=start+slot;
      const k=warm ? 1-Math.exp(-dt*(value>weights[i]?27:15)) : 1;
      weights[i]+=(value-weights[i])*k;
    };
    follow(0,fade(.045,1.34,bend(arm,elbow,hand)));
    follow(4,fade(.012,.42,bend(B.thigh_l,B.calf_l,B.foot_l)));
    follow(5,fade(.012,.42,bend(B.thigh_r,B.calf_r,B.foot_r)));
    inv.setFromRotationMatrix(B.spine_03.matrixWorld).invert();
    function advance(a,b) {
      p.setFromMatrixPosition(a.matrixWorld);
      return fade(-.08,.245,q.setFromMatrixPosition(b.matrixWorld).sub(p).applyQuaternion(inv).z);
    }
    const l=advance(B.upperarm_l,B.lowerarm_l), r=advance(B.upperarm_r,B.lowerarm_r);
    follow(2,l); follow(3,r);
    p.set(0,0,1).transformDirection(B.pelvis.matrixWorld).applyQuaternion(inv);
    follow(1,Math.min(1,.75*fade(.055,.58,Math.abs(p.x))+.42*Math.abs(l-r)+.4*fade(.04,.44,Math.abs(p.y))));
    warm=true;
  };
}
