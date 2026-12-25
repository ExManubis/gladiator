// Final visual correction after the fist has been fitted to the hilt.
// The simulation retains its original collision and timing data.
import { Vector3, Quaternion, Matrix4 } from 'three/webgpu';
const fore = new Vector3(), knuckles = new Vector3(), pivot = new Vector3();
const turn = new Quaternion(), parent = new Quaternion(), local = new Quaternion();
const rotate = new Matrix4(), shift = new Matrix4();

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

export function alignGrip(hero, fist, weapon) {
  const { man, b } = hero;
  if (man.firstPerson || man.fork || man.modeL===2 || man.base!==man.kit?.guard ||
      !man.modeR || !weapon || man.now.raw) return;
  const action = man.act;
  if (action?.name!=='cutD') return;
  // Ease in from the incoming guard and release into the next pose.
  const blend = Math.min(1,man.t/.1,(action.clip.time-man.t)/.14);
  if (blend<=0) return;
  const weight = blend*blend*(3-2*blend);
  const { hand, along } = fist;
  const low = b.B.lowerarm_r;
  guideElbow(b.B.upperarm_r,low,hand,along,weight);
  // Both axes in the lower arm's local frame. Preserve pronation by
  // removing only excess swing about the shortest correction axis.
  fore.copy(hand.position).normalize();
  knuckles.copy(along).applyQuaternion(hand.quaternion);
  const angle = knuckles.angleTo(fore);
  const soft = .115;
  if (angle<=soft) return;
  const limit = soft + .12*Math.tanh((angle-soft)/.12);
  turn.setFromUnitVectors(knuckles,fore);
  local.identity().slerp(turn,weight*(1-limit/angle));
  hand.quaternion.premultiply(local);
  low.updateWorldMatrix(true,true);
  b.root.getWorldQuaternion(turn).invert();
  low.getWorldQuaternion(parent).premultiply(turn);
  turn.copy(parent).multiply(local).multiply(parent.invert());
  b.root.worldToLocal(hand.getWorldPosition(pivot));
  rotate.makeRotationFromQuaternion(turn).setPosition(pivot);
  rotate.multiply(shift.makeTranslation(-pivot.x,-pivot.y,-pivot.z));
  weapon.matrix.premultiply(rotate);
  weapon.matrixWorldNeedsUpdate = true;
  b.arms[1].turn();
}
