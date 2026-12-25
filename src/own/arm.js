// The arm the player sees. Solve from the shoulder to the wrist first,
// then carry the sword with the fist. The combat rig and hit tests keep
// their own pose. All positions below are in metres relative to the eye.
import * as THREE from 'three/webgpu';
import { clamp } from '../arena_man.js';
import { Stroke } from './strokes.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const UP = V().set(0,1,0), FORWARD = V().set(0,0,-1), RAD = Math.PI/180;
const yaw = Q(), invYaw = Q(), pitch = Q(), parent = Q();
const S = V(), E = V(), W = V(), grip = V(), tip = V();
const shoulder = V(), elbow = V(), wrist = V(), fore = V();
const frame = Q(), turn = Q(), upper = Q(), lower = Q(), palm = Q();
const a = V(), b = V(), n = V(), q = Q(), r = Q();
const gun = new THREE.Matrix4(), move = new THREE.Matrix4(), tmp = new THREE.Matrix4();

function key(out, pose, i) {
  return out.set(.01*pose[i], .01*pose[i+1], -.01*pose[i+2]).applyQuaternion(pitch);
}

// Reach with the shoulder before the elbow locks. The pole only selects
// the bend plane, so neither the upper arm nor the forearm changes length.
function reach(u, f, pole, plane, dt) {
  a.subVectors(wrist, shoulder);
  const d = Math.max(.001, a.length()), span = .965*(u+f);
  a.divideScalar(d);
  if (d > span) {
    shoulder.addScaledVector(a, Math.min(.13, d-span));
    wrist.copy(shoulder).addScaledVector(a, span);
  }
  const len = Math.min(d,span), x = clamp((u*u-f*f+len*len)/(2*len), -u, u);
  n.subVectors(pole,shoulder);
  n.addScaledVector(a,-n.dot(a));
  // Transport the last bend direction into the new wrist plane.
  // A guide crossing the shoulder/wrist line must not flip the elbow.
  plane.addScaledVector(a,-plane.dot(a));
  const guided = plane.lengthSq()>1e-6;
  if (guided) plane.normalize();
  if (n.lengthSq()<1e-8) {
    if (guided) n.copy(plane);
    else n.crossVectors(a,Math.abs(a.y)>.99 ? FORWARD : UP);
  }
  if (guided) {
    const angle=Math.atan2(b.crossVectors(plane,n).dot(a),plane.dot(n));
    const limit=dt*13;
    n.copy(plane).applyAxisAngle(a,clamp(angle,-limit,limit));
  }
  plane.copy(n).normalize();
  elbow.copy(shoulder).addScaledVector(a,x).addScaledVector(n.normalize(), Math.sqrt(Math.max(0,u*u-x*x)));
  fore.subVectors(wrist,elbow).normalize();
}

// A frame transported from forward stays continuous even as the arm
// passes overhead. Rotating around the blade itself would swap the crook
// of the wrist as soon as the point and the forearm lined up.
function gripTurn(along, roll, flex) {
  frame.setFromUnitVectors(FORWARD,fore);
  a.copy(along).applyQuaternion(palm);
  turn.setFromUnitVectors(a,fore);
  a.subVectors(tip,grip).applyQuaternion(turn);
  a.addScaledVector(fore,-a.dot(fore)).normalize();
  b.copy(UP).applyQuaternion(frame).applyAxisAngle(fore,roll);
  const spin = Math.atan2(n.crossVectors(a,b).dot(fore), a.dot(b));
  turn.premultiply(q.setFromAxisAngle(fore,spin));
  turn.premultiply(q.setFromAxisAngle(n.crossVectors(b,fore).normalize(),flex));
}

// Intersect the actual strike sightline with a sphere about the wrist.
// Only steer near contact, and only through a small, bounded deviation.
function sight(weight, at, eye) {
  if (!weight || (!at && tip.dot(FORWARD)<.2)) return;
  a.subVectors(tip,W).applyQuaternion(turn);
  if (at) {
    // A close hit may lie well short of the end of the edge. Align
    // along the blade through that point, including glancing blows.
    b.fromArray(at).sub(eye).applyQuaternion(invYaw).sub(wrist);
    if (b.lengthSq()<.0225 || b.z>.04) return;
    b.normalize();
  } else {
    b.copy(tip).normalize();
    const t = b.dot(wrist);
    const z = t + Math.sqrt(Math.max(0,a.lengthSq()-wrist.lengthSq()+t*t));
    b.multiplyScalar(z).sub(wrist).normalize();
  }
  q.setFromUnitVectors(a.normalize(),b);
  turn.premultiply(r.identity().rotateTowards(q,Math.min(at ? .48 : .33,r.angleTo(q))*weight));
}

// An early block checks the entire arm. With the hand still reaching
// for the nominal hit key the edge could extend through a raised board,
// or the point could trail behind the visible strike on a return cut.
// Share the correction over the arm before solving both bone lengths.
function checkReach(at,eye,amount,length,board) {
  b.fromArray(at).sub(eye).applyQuaternion(invYaw);
  if (b.z>-.2) return;
  const span = Math.min(.51,length)*(board ? .91 : .84);
  a.subVectors(wrist,b);
  a.x = clamp(a.x*(board ? .53 : .88),-.51*span,.51*span);
  a.y = clamp(a.y*(board ? .42 : .8),-.18*span,.18*span);
  a.z = Math.sqrt(span*span-a.x*a.x-a.y*a.y);
  a.add(b);
  a.z = Math.min(-.24,a.z);
  a.sub(wrist).clampLength(0,board ? .235 : .15).multiplyScalar(amount);
  wrist.add(a);
  shoulder.addScaledVector(a,.23);
  elbow.addScaledVector(a,.65);
}

// A man who has walked in lifts the sword into his guard. Seconds, and
// quicker when he already strikes.
const LIFT = [.62,.14];

export class OwnArm {
  constructor(hero) {
    const B = hero.b.B;
    this.hero = hero;
    this.man = hero.man;
    this.up = B.upperarm_r;
    this.low = B.lowerarm_r;
    this.hand = B.hand_r;
    this.turn = hero.b.arms[1];
    this.hold = hero.hold.weapon;
    this.back = this.hold.local.clone().invert();
    this.long = this.hold.box.max.z;
    this.upAt = this.up.position.clone();
    this.raw = { up: Q(), low: Q(), hand: Q(), gun: new THREE.Matrix4() };
    this.put = Q().set(9,9,9,9);
    this.along = B.middle_01_r.position.clone().normalize();
    this.hook = () => this.up.position.copy(this.upAt);
    this.stroke = new Stroke();
    this.previous = Q();
    this.lowerBind = Q();
    this.twist = {};
    this.last = V();
    this.plane = V();
    this.base = V();
    this.sway = V();
    this.on = 0;
    this.lift = 1;
  }
  restore() {
    const {up,low,hand,hold,raw} = this;
    if (up.quaternion.equals(this.put)) {
      up.quaternion.copy(raw.up);
      low.quaternion.copy(raw.low);
      hand.quaternion.copy(raw.hand);
      hold.o.matrix.copy(raw.gun);
    } else {
      raw.up.copy(up.quaternion);
      raw.low.copy(low.quaternion);
      raw.hand.copy(hand.quaternion);
      raw.gun.copy(hold.o.matrix);
    }
    up.position.copy(this.upAt);
    if (this.hero.b.slip) up.position.add(this.hero.b.slip.r);
  }
  off() {
    const i = this.man.hooks.indexOf(this.hook);
    if (i>=0) this.man.hooks.splice(i,1);
    this.restore();
    this.put.set(9,9,9,9);
    this.turn.turn();
    this.hold.o.matrixWorldNeedsUpdate = true;
    this.on = 0;
    this.lift = 1;
    this.stroke.reset();
  }
  fights() {
    const m = this.man, base = m.base;
    // Finishers use their full-body placement down to the fallen man.
    if (m.act?.aim==='down') return false;
    return !!m.modeR && !m.now?.raw && !m.act?.clip?.raw &&
      (base===m.kit.guard || base?.name==='limp' || base?.name==='spent' || !!m.act?.hit);
  }
  update(cam,dt,me,weight) {
    const {up,low,hand,hold,raw,man:m} = this, root = this.hero.root;
    if (!m.hooks.includes(this.hook)) m.hooks.push(this.hook);
    this.restore();
    const active = this.fights(), first = this.on===0;
    // From a pose that was already in view the arm rises. It only stands
    // in guard at once when the view opens on a man in guard.
    if (!active && first) this.lift = 0;
    if (active && this.lift<1) {
      this.lift = Math.min(1,this.lift+dt/LIFT[m.act ? 1 : 0]);
      this.on = Math.max(this.on,THREE.MathUtils.smootherstep(this.lift,0,1));
    } else this.on = first ? +active : THREE.MathUtils.damp(this.on,+active,13,dt);
    // A close spear cut needs the combat rig's low elbow and shaft
    // direction. Fade out the high camera pose as the grip slides up.
    const short = THREE.MathUtils.smoothstep(m.spearDraw || 0,.03,.48);
    const on = this.on * (1-short);
    if (on<.002) {
      this.on = 0;
      this.put.set(9,9,9,9);
      if (!first) this.turn.turn();
      return;
    }
    root.updateWorldMatrix(true,false);
    up.updateWorldMatrix(true,true);
    yaw.setFromAxisAngle(UP,cam.rotation.y);
    invYaw.copy(yaw).invert();
    const eye = cam.position, into = v => v.sub(eye).applyQuaternion(invYaw);
    into(S.setFromMatrixPosition(up.matrixWorld));
    into(E.setFromMatrixPosition(low.matrixWorld));
    into(W.setFromMatrixPosition(hand.matrixWorld));
    hand.getWorldQuaternion(palm).premultiply(invYaw);
    low.getWorldQuaternion(lower).premultiply(invYaw);
    up.getWorldQuaternion(upper).premultiply(invYaw);
    up.parent.getWorldQuaternion(parent).premultiply(invYaw);
    gun.multiplyMatrices(root.matrixWorld,raw.gun).multiply(this.back);
    into(grip.setFromMatrixPosition(gun));
    tip.setFromMatrixColumn(gun,2).applyQuaternion(invYaw).setLength(this.long).add(grip);

    // Keep a little of the actual gait and breath at rest. Carry the
    // stroke with the gaze while leaving room to look down past the grip.
    if (first) {
      this.stroke.reset();
      this.base.copy(grip);
      this.sway.setScalar(0);
    }
    const target = this.stroke.update(m,me,dt);
    const pose = weight ? weight.arm(this.stroke,me,dt) : target;
    if (!m.act) this.base.lerp(grip,1-Math.exp(-dt));
    a.subVectors(grip,this.base).multiplyScalar(m.act ? .055 : .38).clampLength(0,.034);
    this.sway.lerp(a,1-Math.exp(-16*dt));
    const look = cam.rotation.x;
    pitch.setFromAxisAngle(a.set(1,0,0),.8*look+.15*Math.hypot(look,.04));
    // Carry the whole pose toward the same ray as the combat rig.
    const pinned = this.stroke.stop && this.stroke.age<=this.stroke.stop.hold;
    const steer = pinned ? 0 : 1-Math.exp(-dt*21);
    this.offsetX = (this.offsetX ?? 0)*(1-steer)+(me?.order?.aimYaw || 0)*steer;
    this.offsetY = (this.offsetY ?? 0)*(1-steer)+(me?.order?.aimPitch || 0)*steer;
    pitch.multiply(q.setFromAxisAngle(a.set(1,0,0),this.offsetY));
    pitch.premultiply(q.setFromAxisAngle(UP,this.offsetX));
    key(wrist,pose,0).add(this.sway);
    key(shoulder,pose,3);
    key(elbow,pose,6);
    wrist.lerp(W,1-on);
    shoulder.lerp(S,1-on);
    elbow.lerp(E,1-on);
    if (this.stroke.stop && this.stroke.contact>0 && me?.impact?.at) {
      checkReach(me.impact.at,eye,this.stroke.contact*on,this.long,this.stroke.stop.what==='board');
    }
    if (!first) wrist.sub(this.last).clampLength(0,6.4*dt).add(this.last);
    if (first) this.plane.setScalar(0);
    reach(E.distanceTo(S),W.distanceTo(E),elbow,this.plane,dt);
    this.last.copy(wrist);

    gripTurn(this.along,pose[9]*RAD,pose[10]*RAD);
    const caught = me?.guardHit;
    if (caught?.blade && caught.age<.09 && !me.move) {
      sight(1-caught.age/.09,caught.at,eye);
    } else sight(this.stroke.contact,me?.impact?.at,eye);
    a.copy(this.along).applyQuaternion(palm).applyQuaternion(turn);
    const bend = a.angleTo(fore);
    const limit=(m.act?.name==="cutD" ? (m.kind==="hoplomachus" ? 32 : 23) : 43)*RAD;
    if (bend>limit) {
      q.setFromUnitVectors(a,fore);
      turn.premultiply(r.identity().rotateTowards(q,bend-limit));
    }
    // Limit changes relative to the moving forearm, so a stopped cut,
    // feint or change of line cannot flip the grip in a single frame.
    q.copy(frame).invert().multiply(turn).multiply(palm);
    if (first) this.previous.copy(q);
    this.previous.rotateTowards(q,14*dt);
    turn.copy(frame).multiply(this.previous).multiply(q.copy(palm).invert());
    turn.slerp(r.identity(),1-on);

    // Move the existing bones and the entire gripped weapon together.
    q.setFromUnitVectors(a.subVectors(E,S).normalize(),b.subVectors(elbow,shoulder).normalize());
    upper.premultiply(q);
    // The elbow is a hinge. Keep its axis normal to the new bend plane
    // instead of inheriting the capture's roll about a different arm.
    a.subVectors(elbow,shoulder).normalize();
    n.crossVectors(a,fore).normalize();
    b.copy(this.turn.h).applyQuaternion(upper);
    const cos = b.dot(n), hinge = Math.atan2(b.cross(n).dot(a),cos);
    upper.premultiply(q.setFromAxisAngle(a,hinge*on));
    // The animation's elbow can spin about its own axis while aiming.
    // Keep that roll out of the wrist. ArmTwist spreads the hand roll
    // over the four forearm twist bones.
    if (first) this.lowerBind.setFromUnitVectors(a.subVectors(W,E).normalize(),FORWARD).multiply(lower);
    lower.slerp(q.copy(frame).multiply(this.lowerBind),on);
    palm.premultiply(turn);
    parent.invert();
    up.quaternion.copy(parent).multiply(upper);
    low.quaternion.copy(q.copy(upper).invert()).multiply(lower);
    hand.quaternion.copy(q.copy(lower).invert()).multiply(palm);
    up.position.add(a.subVectors(shoulder,S).applyQuaternion(parent));
    this.put.copy(up.quaternion);
    if (first) this.twist = {};
    this.turn.turn(this.twist);
    up.updateWorldMatrix(false,true);
    a.copy(W).applyQuaternion(yaw).add(eye);
    b.copy(wrist).applyQuaternion(yaw).add(eye);
    q.copy(yaw).multiply(turn).multiply(invYaw);
    move.makeRotationFromQuaternion(q).setPosition(b).multiply(tmp.makeTranslation(-a.x,-a.y,-a.z));
    tmp.copy(root.matrixWorld).invert();
    hold.o.matrix.multiplyMatrices(tmp,move).multiply(root.matrixWorld).multiply(raw.gun);
    hold.o.matrixWorldNeedsUpdate = true;
  }
}
