// The opponent as seen in a bout. HeroSkin writes a fresh pose each
// frame. Add rotations after it has fitted both hands, never to the
// skeleton that supplies collision, direction or foot placement.
import * as THREE from 'three/webgpu';
import { Presence } from './presence.js';

const rad = Math.PI/180;
const inverse = new THREE.Matrix4(), change = new THREE.Matrix4();
const local = new THREE.Quaternion(), parent = new THREE.Quaternion();
const turn = new THREE.Quaternion(), angles = new THREE.Euler(0,0,0,'YXZ');

function rotate(bone, p, k=1) {
  // Express the desired turn in the parent's basis. Local bone axes
  // differ between the left and right arm and change during the swing.
  bone.parent.getWorldQuaternion(parent).premultiply(local);
  turn.setFromEuler(angles.set(p[0]*rad*k,p[1]*rad*k,p[2]*rad*k));
  turn.multiply(parent).premultiply(parent.invert());
  bone.quaternion.premultiply(turn);
}

function remember(root, hand, before) {
  hand.updateWorldMatrix(true,false);
  before.copy(hand.matrixWorld).invert().multiply(root.matrixWorld);
}

function follow(hand, piece, before) {
  hand.updateWorldMatrix(true,false);
  change.multiplyMatrices(inverse,hand.matrixWorld).multiply(before);
  piece.o.matrix.premultiply(change);
  piece.o.matrixWorldNeedsUpdate = true;
}

export class OpponentPose extends Presence {
  constructor(f, bout) {
    super(f);
    this.bout = bout;
    this.right = new THREE.Matrix4();
    this.left = new THREE.Matrix4();
  }
  draw(hero,dt) {
    const p = this.update(dt,this.bout.state==='fight');
    if (!p) return 0;
    const {b,root,man,hold} = hero, B = b.B;
    const blade = man.modeR && hold.weapon, board = man.modeL===1 && hold.shield;
    root.getWorldQuaternion(local).invert();
    inverse.copy(root.matrixWorld).invert();
    if (blade) remember(root,B.hand_r,this.right);
    if (board) remember(root,B.hand_l,this.left);
    rotate(B.spine_01,p.waist);
    rotate(B.spine_03,p.chest);
    rotate(B.neck_01,p.head,.42);
    rotate(B.head,p.head,.58);
    // Both hands must take exactly the same rigid movement when they
    // share a trident. A loose net or dropped shield stays in the world.
    if (!man.fork) {
      rotate(B.upperarm_r,p.sword);
      rotate(B.lowerarm_r,p.elbow);
      rotate(B.hand_r,p.wrist);
      rotate(B.upperarm_l,p.board);
      for (const arm of b.arms) arm.turn();
    }
    if (blade) follow(B.hand_r,blade,this.right);
    if (board) follow(B.hand_l,board,this.left);
    return p.blink;
  }
}
