// Sword-side overhead poses. Angles in the fighter's sagittal plane,
// relative to horizontal. The shoulder carries the elbow through first.
// phase, upper arm, forearm, direction across body, wrist deviation, roll
import { Vector3, Quaternion, Matrix4, MathUtils } from 'three/webgpu';

const keys = [
  [0, -57, 8, -16, -12, -24],
  [.26, -24, 56, -20, -8, -16],
  [.62, 33, 111, -24, -6, -8],
  [1, 66, 122, -18, -5, -4],
  [1.32, 54, 100, -11, -3, 0],
  [1.60, 24, 62, -5, -3, 0],
  [1.90, -15, 21, 0, -6, 0],
  [2.08, -26, -4, 6, -18, 5],
  [2.40, -44, -23, 12, -24, 10],
  [2.78, -55, -22, 8, -20, 7],
  [3.25, -67, -6, -5, -12, -4],
  [3.85, -76, 14, -17, -10, -14],
  [4.55, -87, 2, -24, -13, -19],
  [5.50, -98, -14, -27, -16, -24]
];
const angles = new Float64Array(5);
function sample(t) {
  let i=0;
  while (i<keys.length-2 && t>keys[i+1][0]) i++;
  const a=keys[Math.max(0,i-1)], b=keys[i], c=keys[i+1], d=keys[Math.min(i+2,keys.length-1)];
  const dt=c[0]-b[0], k=MathUtils.clamp((t-b[0])/dt,0,1);
  for (let j=1;j<=5;j++) {
    const m=dt*(c[j]-a[j])/(c[0]-a[0]), n=dt*(d[j]-b[j])/(d[0]-b[0]);
    angles[j-1]=MathUtils.DEG2RAD*(b[j]+k*((1-k)*((1-k)*m-k*n)+k*(3-2*k)*(c[j]-b[j])));
  }
}

const x=new Vector3(), y=new Vector3(), z=new Vector3(), basis=new Matrix4();
const oldHand=new Matrix4(), target=new Quaternion(), rest=new Quaternion(), parentFrame=new Matrix4();
const palm=new Vector3(), hinge=new Vector3(), direction=new Vector3(), normal=new Vector3();
function frame(q, along, axis) {
  z.copy(along).normalize();
  y.crossVectors(z,axis).normalize();
  x.crossVectors(y,z);
  return q.setFromRotationMatrix(basis.makeBasis(x,y,z));
}

export function alignGrip(hero, fist, weapon) {
  const { man, b }=hero, action=man.act;
  if (man.base!==man.kit?.guard ||
      !man.modeR || !weapon || man.now.raw || action?.name!=='cutD') return;
  const {ready,hit,clip}=action, t=man.t;
  const weight=MathUtils.smoothstep(t,0,.12)*(1-MathUtils.smoothstep(t,hit+.28,clip.time));
  if (!weight) return;
  const shaft=man.fork || hero.kind==='hoplomachus';
  // The view rig fits both trident hands again after camera placement.
  if (man.firstPerson) {
    if (!man.fork) closeGrip(fist,man,weight,shaft);
    return;
  }
  if (shaft || man.modeL===2) {
    // Swivel around each fixed wrist. Neither end of the shaft is free
    // to follow an independent sword arc.
    const drive=MathUtils.smoothstep(t,ready,hit);
    const load=weight*(1-.55*drive);
    guideElbow(b.B.upperarm_r,b.B.lowerarm_r,fist.hand,fist.along,load);
    b.arms[1].turn();
    closeGrip(fist,man,weight,true);
    if (man.modeL===2) {
      const left=hero.fists.l;
      guideElbow(b.B.upperarm_l,b.B.lowerarm_l,left.hand,left.along,load*.65);
      b.arms[0].turn();
      closeGrip(left,man,weight*.7,true);
    }
    return;
  }
  sample(t<ready ? t/ready : t<hit ? 1+(t-ready)/(hit-ready) : 2+(t-hit)/.23);
  let [upper,lower,yaw,bend,roll]=angles;
  const wind=1-MathUtils.smoothstep(t,ready,hit);
  const travel=wind+MathUtils.smoothstep(t,hit,hit+.17);
  if (hero.kind==='thraex') {
    yaw-=.115*travel;
    roll-=.15*wind;
  } else if (hero.kind==='provocator') {
    yaw-=.09*travel;
    upper+=.055*wind;
  } else if (hero.kind==='secutor') {
    roll+=.085*wind;
    lower-=.06*wind;
  }
  // Carry the fighter's local target offset into the authored swing.
  // Limit the correction near the top, where the arm is almost vertical.
  const aim=man.fix;
  if (aim) {
    const drive=MathUtils.smoothstep(t,ready*.8,hit)*(1-MathUtils.smoothstep(t,hit+.06,hit+.32));
    const pitch=drive*MathUtils.clamp(aim[1]/.72,-.34,.34);
    yaw+=drive*MathUtils.clamp(aim[0]/.72,-.34,.34);
    upper+=pitch;
    lower+=pitch;
  }
  const arm=b.arms[1], {up,low,hand,u,f,h}=arm;
  hand.updateWorldMatrix(true,false);
  oldHand.copy(hand.matrixWorld).invert().multiply(b.root.matrixWorld);
  const sy=Math.sin(yaw), cy=Math.cos(yaw);
  hinge.set(-cy,0,sy);
  // Match each bone's rest bend plane to the same elbow hinge.
  function orient(bone,along,axis,elevation,twist) {
    direction.set(sy*Math.cos(elevation),Math.sin(elevation),cy*Math.cos(elevation));
    normal.copy(hinge).applyAxisAngle(direction,twist);
    frame(target,direction,normal).multiply(frame(rest,along,axis).invert());
    parentFrame.copy(bone.parent.matrixWorld).invert().multiply(b.root.matrixWorld);
    target.premultiply(rest.setFromRotationMatrix(parentFrame));
    bone.quaternion.slerp(target,weight);
    bone.updateWorldMatrix(false,false);
  }
  orient(up,u,h,upper,0);
  orient(low,f,h,lower,0);
  orient(hand,fist.along,palm.crossVectors(fist.along,fist.across).normalize(),lower+bend,roll);
  // Preserve the fitted grip exactly as the chain moves.
  basis.copy(b.root.matrixWorld).invert().multiply(hand.matrixWorld).multiply(oldHand);
  weapon.matrix.premultiply(basis);
  weapon.matrixWorldNeedsUpdate=true;
  // Seat the guard against the index. The last two fingers ease
  // separately after the downward drive while the index stays closed.
  direction.copy(fist.across).transformDirection(hand.matrixWorld);
  direction.transformDirection(parentFrame.copy(b.root.matrixWorld).invert());
  basis.makeTranslation(direction.multiplyScalar(-.0038*fist.k*weight));
  weapon.matrix.premultiply(basis);
  closeGrip(fist,man,weight,false);
  arm.turn();
}

export function closeGrip(fist,man,weight,shaft) {
  const {ready,hit}=man.act, t=man.t;
  if (shaft) weight*=.62;
  const squeeze=MathUtils.smoothstep(t,ready*.8,hit);
  const ease=MathUtils.smoothstep(t,hit+.07,hit+.39);
  for (let i=0;i<4;i++) {
    const {bones,axis}=fist.fingers[i];
    // Gather the outer digits at the base, then close around the haft.
    const pressure=squeeze*(1-ease);
    const gather=[-.018,-.003,.049,.119][i]*weight;
    bones[0].quaternion.premultiply(target.setFromAxisAngle(fist.along,-fist.side*gather));
    bones[1].quaternion.premultiply(target.setFromAxisAngle(fist.along,-fist.side*[0,.016,.045,.095][i]*weight));
    const curl=weight*(.035+pressure*(.024+i*.012)-ease*(.016+i*.012));
    bones[1].quaternion.multiply(target.setFromAxisAngle(axis,curl));
    bones[2].quaternion.multiply(target.setFromAxisAngle(axis,curl*.55));
  }
  // Opposition at the thumb base. Fold the last joint onto the index
  // as pressure builds, leaving the nail visible on the outside.
  const thumb=fist.thumb.bones;
  thumb[0].quaternion.premultiply(target.setFromAxisAngle(fist.across,-fist.side*.032*weight));
  thumb[1].quaternion.premultiply(target.setFromAxisAngle(fist.out,-fist.side*.115*weight));
  thumb[2].quaternion.premultiply(target.setFromAxisAngle(fist.out,-fist.side*(.30+.075*squeeze*(1-ease))*weight));
}

const fore = new Vector3(), knuckles = new Vector3(), pivot = new Vector3();
const parent = new Quaternion(), local = new Quaternion();

const axis = new Vector3(), elbow = new Vector3(), cross = new Vector3();
const swivel = new Quaternion(), world = new Quaternion();

// Swivel the elbow around the shoulder-to-wrist axis. Keep the
// wrist position and the original grip orientation fixed in space.
function guideElbow(up, low, hand, along, weight) {
  hand.updateWorldMatrix(true,false);
  hand.getWorldPosition(pivot);
  axis.subVectors(pivot,up.getWorldPosition(elbow)).normalize();
  fore.subVectors(pivot,low.getWorldPosition(elbow)).normalize();
  hand.getWorldQuaternion(world);
  knuckles.copy(along).applyQuaternion(world);
  const need=knuckles.angleTo(fore);
  fore.addScaledVector(axis,-fore.dot(axis));
  knuckles.addScaledVector(axis,-knuckles.dot(axis));
  const y=cross.crossVectors(fore,knuckles).dot(axis);
  const x=fore.dot(knuckles);
  const strength=Math.min(1,Math.max(0,(need-.32)/.55));
  const angle=.72*weight*strength*y/Math.sqrt(x*x+y*y+.0025);
  swivel.setFromAxisAngle(axis,angle);
  up.parent.getWorldQuaternion(parent);
  up.quaternion.premultiply(local.copy(parent).invert().multiply(swivel).multiply(parent));
  low.getWorldQuaternion(parent);
  hand.quaternion.copy(parent.invert()).multiply(world);
}
