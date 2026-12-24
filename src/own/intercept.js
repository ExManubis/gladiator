// The board is drawn further out than the board in the simulation. A
// descending elbow can therefore bring the hilt through the wood even
// on a successful block. Fold the visible arm at the *drawn* surface.
// All measurements and corrections here belong to the two skins.
import * as THREE from 'three/webgpu';
import { clamp, ease } from '../arena_man.js';

const V=()=>new THREE.Vector3(), Q=()=>new THREE.Quaternion();
const wall=new THREE.Matrix4(), weapon=new THREE.Matrix4(), relative=new THREE.Matrix4();
const S=V(), E=V(), W=V(), G=V(), K=V(), D=V(), pole=V(), normal=V();
const origin=V(), end=V(), mid=V(), axis=V(), step=V();
const upper=Q(), lower=Q(), palm=Q(), parent=Q(), rotation=Q(), q=Q();

// Hinge the elbow in its existing plane. Keep both bone lengths and
// carry the gripped object with the hand, including the pommel.
function fold(hero,offset,deflection) {
  const {upperarm_r:up,lowerarm_r:low,hand_r:hand}=hero.b.B;
  const piece=hero.hold.weapon.o;
  hand.updateWorldMatrix(true,false);
  S.setFromMatrixPosition(up.matrixWorld);
  E.setFromMatrixPosition(low.matrixWorld);
  W.setFromMatrixPosition(hand.matrixWorld);
  G.addVectors(W,offset);
  const a=S.distanceTo(E), b=W.distanceTo(E), d=G.distanceTo(S);
  if (d<.06 || a<.01 || b<.01) return;
  D.subVectors(G,S).divideScalar(d);
  const r=Math.min(d,(a+b)*.998);
  G.copy(S).addScaledVector(D,r);
  pole.subVectors(E,S).addScaledVector(D,-pole.dot(D));
  if (pole.lengthSq()<1e-6) return;
  const along=clamp((a*a-b*b+r*r)/(2*r),-a,a);
  K.copy(S).addScaledVector(D,along).addScaledVector(pole.normalize(),Math.sqrt(a*a-along*along));
  relative.copy(hand.matrixWorld).invert().multiply(piece.matrixWorld);
  hand.getWorldQuaternion(palm).premultiply(deflection);
  low.getWorldQuaternion(lower);
  up.getWorldQuaternion(upper);
  up.parent.getWorldQuaternion(parent);
  upper.premultiply(q.setFromUnitVectors(D.subVectors(E,S).normalize(),pole.subVectors(K,S).normalize()));
  lower.premultiply(q.setFromUnitVectors(D.subVectors(W,E).normalize(),pole.subVectors(G,K).normalize()));
  up.quaternion.copy(parent.invert()).multiply(upper);
  low.quaternion.copy(upper.invert()).multiply(lower);
  hand.quaternion.copy(lower.invert()).multiply(palm);
  hand.updateWorldMatrix(true,false);
  hero.b.arms[1].turn();
  piece.matrix.copy(hero.root.matrixWorld).invert().multiply(hand.matrixWorld).multiply(relative);
  piece.matrixWorldNeedsUpdate=true;
}

export function intercept(shield,hero,me) {
  const foe=me.foe;
  if (!hero?.hold?.weapon || !foe || !hero.man.modeR || hero.man.fork ||
    !shield?.kept.set || me.cover<.22 || me.gaveUp || foe.gaveUp) return;
  if (foe.state!=='drive' && foe.state!=='back' && !foe.deflected &&
    !(foe.man.act?.name==='foiled' || me.guardHit?.age<.32)) return;
  const piece=hero.hold.weapon, {hw,hh,front,sag}=shield.plate;
  shield.piece.updateWorldMatrix(true,false);
  piece.o.updateWorldMatrix(true,false);
  wall.copy(shield.piece.matrixWorld).multiply(shield.back);
  normal.setFromMatrixColumn(wall,2).normalize();
  wall.invert();
  weapon.copy(piece.local).invert().premultiply(piece.o.matrixWorld).premultiply(wall);
  origin.setFromMatrixPosition(weapon);
  if (piece.point) end.copy(piece.point);
  else end.set(0,0,piece.box.max.z);
  end.applyMatrix4(weapon);
  // Sample the length, including the heel and knuckles. Feather the
  // correction as the edge glances clear of a side or the upper rim.
  let push=0, slide=0;
  for (let i=0;i<=7;i++) {
    const t=i/7, radius=i ? .024 : .066;
    // The inside of the curved cut is straight from the heel until
    // just beyond the midpoint. The hook leads only at the very end.
    if (piece.point && Math.abs(piece.point.x)>.04) {
      mid.set(piece.point.x*Math.max(0,2*t-1),piece.point.y*t,piece.point.z*t).applyMatrix4(weapon);
    } else mid.lerpVectors(origin,end,t);
    const x=Math.abs(mid.x), y=Math.abs(mid.y-shield.top+hh);
    const mask=ease((hw+radius+.045-x)/.065)*ease((hh+radius+.035-y)/.055);
    const face=front+.055-sag*Math.min(1,(x/hw)**2);
    const depth=mask*(face+radius-mid.z);
    if (!i) push=Math.max(push,depth);
    slide=Math.max(slide,depth);
  }
  if (slide<.001) return;
  const cover=ease((me.cover-.22)/.46)*clamp(shield.on);
  const tilt=Math.min(.6,Math.max(0,slide-push)/piece.box.max.z)*cover;
  axis.subVectors(end,origin).transformDirection(wall.invert());
  step.crossVectors(axis,normal);
  rotation.identity();
  if (step.lengthSq()>.001) rotation.setFromAxisAngle(step.normalize(),tilt);
  const give=Math.min(.42,Math.max(push,slide-tilt*piece.box.max.z*.76))*cover;
  fold(hero,step.copy(normal).multiplyScalar(give),rotation);
}
