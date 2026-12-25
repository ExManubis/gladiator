// Camera-space pose keys. Right, up, forward (cm) for the wrist, shoulder
// and elbow guide, then forearm roll and grip flex (degrees). The elbow
// guide chooses a plane. The lengths of both bones come from the player.
// Key 0 is the held pose, 4 is contact, 5–7 are the carry and gathering-in.
// The two sides of a cut have different loads, arcs and ways home.
const guard = [34,-24,39, 22,-30,-7, 42,-26,18,  9,30];
// Less extreme than the held attack keys, so a selected weapon stays
// visible while circling. Recovery feeds straight into the next guard.
const guards = {
  cutR: [36,-17,36, 24,-28,-7, 46,-26,15, 26,24],
  cutL: [-9,-17,32, 16,-26,-4, 12,-30,18,-15,17],
  cutD: [26, -1,36, 23,-24,-6, 43,-14,18,  4,21],
  cutU: [32,-33,34, 24,-32,-6, 46,-36,16, 79,26],
};
// Tuck the hilt by the right cheek so the rising corner of the scutum
// can pass inside the blade instead of crossing it.
const ward = [43,-13,27, 25,-28,-8, 49,-29,10, 8,20];
const crossGuard = [19,0,26, 19,-22,-4, 33,-23,14, 50,16];
const counter = [4,4,6, 2,2,2, 6,5,3, 10,-4];
const cutL = [
  [-14,-19, 21,  14,-25, -2,   7,-31, 15, -25, 14],
  [-15, -6, 19,  13,-23, -1,   6,-27, 16, -38, 11],
  [-11,  6, 22,  15,-20,  1,  10,-20, 18, -54,  9],
  [  1,  1, 36,  18,-23,  2,  17,-24, 24, -80, 15],
  [ 21,-23,55, 22,-30, 0, 19,-37,25,-124,24],
  [ 40,-38,47, 29,-32,-3, 27,-43,18,-108,32],
  [ 52,-40,32, 31,-32,-6, 32,-43,15, -56,33],
  [ 47,-34,29, 28,-31,-7, 41,-42,14, -20,31],
];
const cutR = [
  [ 41, -8, 23,  26,-28,-10,  52,-32,  7,  37, 17],
  [ 43,  2, 21,  27,-25, -7,  54,-21, 10,  45, 11],
  [ 35,  9, 24,  25,-22, -3,  50,-13, 15,  57,  4],
  [ 12,  4, 36,  19,-22,  2,  39,-15, 24,  81, 10],
  [ -9,-17,50, 12,-26,  4, 25,-21,27,118,22],
  [-21,-30,38, 10,-30,  3,  9,-34,27,133,27],
  [-23,-34,25, 12,-31,  1,  1,-36,22,115,31],
  [ -7,-34,29, 16,-31, -1, 13,-39,19, 55,30],
];
// Lift beside the temple, then let the elbow travel out before
// the edge rolls through. Leave room below the wrist for the pommel.
const cutD = [
  [ 32,  4, 28,  24,-23, -8,  47,-21, 12, -14, 20],
  [ 29, 11, 24,  25,-19, -6,  46,-12, 14, -21, 13],
  [ 23, 10, 31,  23,-17, -1,  41, -7, 19, -16, 11],
  [ 15, -3, 46,  20,-19,  3,  33,-10, 26,  -2, 24],
  [  9,-30, 57,  16,-20,  5,  26,-13, 30,  17, 35],
  [  5,-37, 52,  15,-23,  5,  23,-21, 31,  30, 38],
  [  6,-39, 43,  16,-26,  3,  26,-30, 25,  38, 33],
  [ 14,-34, 36,  19,-29, -2,  32,-37, 19,  30, 28],
];
const cutU = [
  [ 38,-42,26, 26,-34,-7, 50,-41,10, 113,23],
  [ 40,-48,28, 27,-35,-6, 49,-43,13, 131,19],
  [ 37,-50,37, 26,-35,-4, 49,-46,17, 144,14],
  [ 27,-44,50, 23,-35,-1, 40,-46,24, 152,24],
  [  8,-23,54, 18,-34, 3, 24,-48,25, 170,32],
  [ -6,  0,45, 14,-30, 3, 22,-33,24, 155,21],
  [-13, 14,31, 12,-23, 1, 17,-17,21, 108,12],
  [  5,  8,31, 17,-23, 0, 25,-16,23,  51,12],
];
// Pull the point under the eye, punch through, retract elbow first.
// Overhand and low thrusts pass on opposite sides of the elbow.
const thrust = [
  [ 32,-24, 24,  25,-30, -9,  45,-37,  8,  51, 33],
  [ 32,-23, 23,  25,-30, -8,  46,-37,  8,  56, 35],
  [ 28,-22, 31,  24,-29, -3,  44,-35, 15,  68, 35],
  [ 19,-22, 47,  21,-27,  4,  38,-30, 24,  90, 38],
  [10,-23,62, 16,-28,10, 31,-23,31, 109,42],
  [ 9,-24,63, 15,-28,11, 30,-23,33, 110,41],
  [16,-28,46, 18,-31, 2, 39,-27,24,  88,39],
  [28,-31,32, 23,-32,-3, 46,-34,18,  54,35],
];
const over = [
  [33,  2,23, 25,-24,-9, 51, -9, 8, 51,33],
  [35,  6,22, 26,-22,-9, 52, -6, 9, 56,30],
  [29,  7,31, 24,-20,-6, 49,  0,14, 62,28],
  [18,  0,48, 20,-20, 1, 41,  1,22, 60,34],
  [ 9,-11,60, 16,-21,10, 33,  1,29, 56,41],
  [ 8,-15,61, 16,-23,10, 32, -4,30, 54,41],
  [17,-17,44, 20,-26, 1, 38, -7,24, 48,38],
  [29,-16,32, 23,-28,-4, 45,-18,15, 23,33],
];
const low = [
  [33,-37,22, 26,-33,-9, 49,-32, 9, 75,31],
  [34,-40,22, 26,-34,-9, 50,-35, 8, 82,29],
  [31,-41,31, 24,-35,-6, 47,-38,15, 88,30],
  [23,-42,47, 21,-34, 1, 39,-40,23, 99,35],
  [13,-43,60, 16,-33,10, 30,-42,31,121,39],
  [10,-43,61, 16,-32,11, 30,-43,33,119,38],
  [17,-41,45, 19,-33, 2, 38,-42,24, 94,35],
  [27,-39,30, 22,-33,-3, 44,-40,14, 60,31],
];
const hook = [
  [39,-15,25, 26,-28,-8, 49,-25, 9,  45,17],
  [42,-10,25, 27,-25,-7, 51,-19,10,  49,15],
  [37, -8,33, 25,-23,-5, 48,-15,15,  59,16],
  [29,-13,46, 22,-24, 0, 40,-16,23,  77,26],
  [20,-21,56, 20,-27, 4, 33,-23,30, 101,31],
  [ 8,-24,49, 17,-29, 1, 28,-31,26, 132,24],
  [ 4,-30,34, 17,-31,-2, 20,-40,21, 100,20],
  [14,-33,25, 19,-32,-4, 25,-41,18,  52,21],
];
const bash = [
  [31,-17,30, 24,-30, -7, 44,-29,16,  -8,24],
  [34,-14,28, 25,-29, -9, 46,-29,13, -12,22],
  [38,-11,25, 26,-28,-10, 47,-27,12, -16,21],
  [42,-12,22, 27,-27,-12, 49,-26,10, -14,19],
  [47,-17,20, 29,-28,-13, 51,-28, 8,  -5,16],
  [48,-21,21, 29,-29,-12, 52,-29, 8,   5,17],
  [43,-23,26, 27,-30,-10, 48,-31,10,   7,21],
  [39,-25,32, 24,-31, -8, 45,-32,14,  11,26],
];
const tracks = { cutL, cutR, cutR2: cutR, cutD, cutU, thrust, thrust2: thrust,
  low, low2: low, over, hook, hook2: hook, bash, edge: bash };

const clamp = t => Math.max(0, Math.min(1, t));
const ease = t => (t = clamp(t), t*t*(3 - 2*t));
function mix(out, a, b, t) {
  for (let i=0; i<out.length; i++) out[i] = a[i] + (b[i]-a[i])*t;
}

// Uniform cubic keys within the stroke. Slow down after contact so the
// blade has time to clear the target before the elbow draws it back.
function sample(out, keys, time, first=0, end=out.length) {
  const j = Math.min(6, Math.floor(time)), t = time - j;
  const a = keys[Math.max(0,j-1)], b = keys[j], c = keys[j+1], d = keys[Math.min(7,j+2)];
  for (let i=first; i<end; i++) {
    const v = (c[i]-a[i])*.5, w = (d[i]-b[i])*.5, delta = c[i]-b[i];
    out[i] = b[i]+t*(v+t*(3*delta-2*v-w+t*(v+w-2*delta)));
  }
}

// An unopposed cut uses the shoulder to brake the arm. Turn out of it
// around the rim, under the armpit or over the brow, depending on where
// the edge finished. A stab comes back elbow first, with the point still
// between the two men. Offsets at the middle of the way back, cm and degrees.
const recover = new Map([
  [cutR,   [-5, -8,  7, -3,-2, 1, -6,-6, 2,  23, 3]],
  [cutL,   [ 9, -3, -4,  3,-1,-2,  9, 3,-4, -15,-6]],
  [cutD,   [8, -2, -3,  2,-2,-3,  7,-3,-5,  5,-4]],
  [cutU,   [ 6,  8,  3,  3, 3, 2,  8, 5, 2,  20,-4]],
  [thrust, [ 3, -5, -5,  2,-1,-4,  5,-5,-9,  16, 5]],
  [over,   [ 6,  4, -5,  2, 2,-3,  6, 4,-8,  12, 4]],
  [low,    [ 3, -4, -6,  2,-2,-4,  6,-3,-9,  16, 4]],
  [hook,   [-3, -4, -6, -1,-2,-3, -5,-4,-7,  22, 3]],
]);

function gatherIn(pose, rest, keys, t, weight) {
  const u = ease(t), path = recover.get(keys);
  mix(pose,pose,rest,u);
  if (!path || u<=0 || u>=1) return;
  const arc = 4*u*(1-u)*weight;
  for (let i=0; i<pose.length; i++) pose[i] += arc*path[i];
}

// The return travels around the outside of the spent stroke. These are
// offsets at the middle of the turn, where the elbow starts to lead and
// the edge is still trailing. A vertical change wraps around the right hip
// or over the brow, clear of the shield.
const turns = new Map([
  [cutL, [-6,  1, 6, -2, 3, 2, -5, 6, 3, -12, -4]],
  [cutR, [ 5,  5, 6,  2, 3, 2,  5, 8, 3,  10, -5]],
  [cutU, [ 6, -5, 5,  2,-2, 1,  6,-2, 2,  14, -4]],
  [cutD, [ 4,  7, 5,  2, 3, 1,  5, 5, 2, -10, -3]],
]);
const reverse = new Map([[cutL,cutR],[cutR,cutL],[cutU,cutD],[cutD,cutU]]);

// At the end of cutR the sword lies across the shield. Lift it in
// front of the face for a chop. From the weapon side circle the shoulder.
// For a thrust bring the elbow back first and let the point stay out.
const liftAcross = [-5, 6, 10, -1, 4, 3,  1, 9, 5, -12, -6];
const liftOutside = [6, 6, 4,  2, 4, 1,  7, 9, 1,  11, -4];
const tuckAcross = [-6, 1, 7,  1,-1,-2,  6,-5,-5, -11,  4];
const tuckOutside = [2,-4, 3,  1,-2,-2,  3,-6,-6,  14,  4];
function transition(from, to) {
  if (!turns.has(from)) return null;
  if (reverse.get(from)===to) return turns.get(to);
  if (to===cutD && from===cutR) return liftAcross;
  if (to===cutD && from===cutL) return liftOutside;
  if (to===thrust || to===low || to===over)
    return from===cutR || from===cutU ? tuckAcross : tuckOutside;
  return null;
}

function turnInto(pose, start, velocity, arc, u, duration) {
  // Hermite blend into a moving target. Preserve the outgoing tangent,
  // including recoil from a check, then meet the new swing at full speed.
  const blend = ease(u), bow = 16*u*u*(1-u)*(1-u);
  const carry = duration*u*(1-u)*(1-u);
  for (let i=0; i<pose.length; i++) {
    pose[i] = start[i] + (pose[i]-start[i])*blend + velocity[i]*carry + arc[i]*bow;
  }
}

// Tangent in the picture at contact, used to distinguish sliding along
// metal from being driven backwards by the flat of a shield.
function rebound(pose, start, rest, stop, age, keys, force, blade) {
  const metal = stop.what==='metal', shaft = stop.what==='shaft';
  const t = Math.max(0, age-stop.hold);
  if (t>=.295) { for (let i=0;i<pose.length;i++) pose[i]=rest[i]; return; }
  mix(pose,start,rest,ease(metal ? (t-.085)/.20 : t/(shaft ? .21 : .295)));
  const x = keys===cutR ? -1 : keys===cutL ? 1 : 0;
  const y = keys===cutD ? -1 : keys===cutU ? 1 : 0;
  const across = stop.edge?.[0] || 0;
  const side = x || (across>0 ? -1 : 1);
  const spring = force*Math.sin(Math.PI*clamp(t/(metal ? .152 : .185)));
  if (metal) {
    // The edge skates tangentially and rings briefly in the grip.
    const ring = force*Math.sin(2*Math.PI*13*t)*Math.exp(-20*t);
    const give = force*Math.sin(Math.PI*clamp((t-.03)/.154));
    pose[0] += 13*side*spring;
    pose[1] += (y ? 6*y : 8)*spring + 1.5*ring;
    pose[2] -= 4*spring;
    pose[3] += 3*side*give;
    pose[5] -= 2*give;
    pose[6] += 8*side*spring;
    pose[8] -= 5*give;
    pose[9] += side*(26*spring + 10*ring);
    pose[10] -= 9*spring + 4*ring;
  } else if (shaft && blade) {
    // Two edges crossing knock the point back across the line. The
    // high-frequency movement belongs in the grip, never the camera.
    const clash = force*Math.sin(Math.PI*clamp(t/.115));
    const ring = force*Math.sin(2*Math.PI*14*t)*Math.exp(-23*t);
    pose[0] -= 14*side*clash;
    pose[1] += (6-8*y)*clash;
    pose[2] -= 8*spring;
    pose[4] += 3*spring;
    pose[6] -= 10*side*spring;
    pose[7] += 4*spring;
    pose[9] -= side*(31*clash+9*ring);
    pose[10] -= 11*clash-5*ring;
  } else {
    // Fist stops first. Elbow folds, shoulder yields, then both recoil.
    const fold = force*Math.sin(Math.PI*clamp(t/.13));
    const shoulder = force*Math.sin(Math.PI*clamp((t-.024)/.18));
    pose[0] -= (shaft ? 14 : 6)*x*spring;
    pose[1] += (3-8*y)*spring;
    pose[2] -= (shaft ? 9 : 14)*spring;
    pose[3] -= 3*x*shoulder;
    pose[4] -= 2*shoulder;
    pose[5] -= 6*shoulder;
    pose[6] += (6-4*x)*fold;
    pose[7] -= 5*fold;
    pose[8] -= 11*fold;
    pose[9] -= (6*x+9*across)*spring;
    pose[10] -= 13*fold;
  }
  pose[2] = Math.max(12,pose[2]);
}

export class Stroke {
  pose = guard.slice();
  from = guard.slice();
  rest = guard.slice();
  ready = guard.slice();
  previous = new Float64Array(guard);
  velocity = guard.map(()=>0);
  gather = new Float64Array(9);
  brace = 0;
  age = 0;
  reel = 0;
  dodge = 0;
  contact = 0;
  reset() {
    this.ready = guard.slice();
    this.pose = guard.slice();
    this.from = guard.slice();
    this.act = this.stop = this.turn = null;
    this.gather.fill(0);
    this.brace = 0;
    this.age = 1;
    this.reel = this.dodge = 0;
  }
  update(m, me, dt) {
    const { pose, rest } = this;
    // The full-body clip is cancelled when a hard stop releases. The
    // player's arm still owes the rebound. A new move can interrupt it.
    const settling = this.stop && !m.act && this.age<this.stop.hold+.295 &&
      !(me?.reel>0) && (!me?.move || me.move===this.act);
    const a = settling ? this.act : m.act, keys = tracks[a?.name];
    const hit = a?.hit, t = m.t;
    // Use the fighter's draw clock. It can stop for a held attack or
    // restart part-way into a new draw for a change of line or a combo.
    const top = me && me.move === a && me.top > 0 ? me.top : a?.ready;
    const halt = me?.halt;
    const blocked = keys && halt && halt.what !== 'stab' && me.move === a;
    if (this.act !== a || (keys && t < this.t && m.speed > 0 && !this.stop)) {
      this.turn = me?.chained && me.move===a ? transition(tracks[this.act?.name],keys) : null;
      if (keys && keys!==bash && me?.move===a && me.paid && me.guardHit?.turned) {
        this.turn = counter;
      }
      if (this.turn) {
        this.duration = (me.pullD || .085) + .11;
        for (let i=0;i<pose.length;i++) {
          const limit = i===9 ? 650 : 240;
          const speed = (pose[i]-this.previous[i])/(this.dt || dt || 1);
          this.velocity[i] = Math.max(-limit,Math.min(limit,speed));
        }
      }
      this.gather.fill(0);
      this.act = a;
      this.stop = null;
      this.age = 0;
      this.from = pose.slice();
    }
    this.dt = dt;
    this.previous.set(pose);
    if (blocked && !this.stop) {
      // A shield can intercept the sweep before the nominal hit key.
      // Reach the checked pose during the hold instead of freezing the
      // previous frame high above the rim. Keep the elbow partially bent.
      this.checked = pose.slice();
      if (t<hit && hit>top && keys!==bash) {
        const reach = clamp((t-top)/(hit-top));
        sample(this.checked,keys,3.8+.2*reach);
        this.checked[2] -= 5*(1-reach);
      }
      this.stop = halt;
      this.age = 0;
      this.from = pose.slice();
    }
    this.t = t;
    this.age += dt;
    this.contact = 0;
    mix(this.ready, this.ready, guards[me?.order?.guardLine] ?? guard, 1-Math.exp(-dt*15));
    mix(rest, this.ready, ward, me?.cover || 0);
    const guardHit = me?.guardHit;
    const brace = m.bladeWard ? me.cover : 0;
    this.brace += (brace-this.brace)*(1-Math.exp(-dt*29));
    mix(rest,rest,crossGuard,this.brace);
    if (guardHit?.turned) {
      // Separate the hands on the catch, leaving the elbow loaded.
      const k = ease(guardHit.age/.09)*(1-ease((guardHit.age-.17)/.34));
      rest[0] += 9*guardHit.side*k;
      rest[1] += 10*k;
      rest[2] += 6*k;
      rest[6] += 9*guardHit.side*k;
      rest[9] += 34*guardHit.side*k;
    }
    // A check to the body knocks the guard out of line. Keep the
    // reaction in the arms so aiming and camera motion are unaffected.
    const impact = me?.reel>0 || me?.pushT>0 || me?.caught ? 1 : 0;
    const slip = me?.dashT>0 ? me.dashR || 0 : 0;
    this.reel += (impact-this.reel)*(1-Math.exp(-dt*(impact ? 24 : 10)));
    this.dodge += (slip-this.dodge)*(1-Math.exp(-dt*17));
    rest[0] += 5*this.reel - 6*this.dodge;
    rest[1] -= 10*this.reel + 4*Math.abs(this.dodge);
    rest[2] -= 6*this.reel;
    rest[9] += 22*this.reel - 13*this.dodge;
    const start = this.from;
    if (this.stop) {
      const settle = Math.min(.048,this.stop.hold);
      if (this.age<settle) mix(pose,start,this.checked,ease(this.age/settle));
      else rebound(pose,this.checked,rest,this.stop,this.age,keys,me?.impact?.force ?? 1,me?.impact?.blade);
      if (me?.impact?.at) this.contact = 1-ease((this.age-this.stop.hold)/.055);
    } else if (keys && hit > top) {
      const after = t-hit, drive = clamp((t-top)/(hit-top));
      const draw = ease(Math.min(this.age/(keys===bash ? .16 : .138), t/top));
      const cut = keys===cutR || keys===cutL || keys===cutD || keys===cutU;
      const charge = me?.charge || 0;
      const body = me?.impact?.material==='flesh';
      const air = !me?.landed && keys!==bash;
      const carry = clamp(after/(body ? .255 : air && cut ? .215 : .19));
      // Leave contact at the simulation's hit key. Shoulder starts the
      // drive ahead of the elbow and the loaded hand catches up last.
      const lead = drive*(1-drive);
      // The wrist is also speed-limited in arm.js. Give it enough time
      // to cover the last half metre before a shield can catch the tip.
      // The return has farther to travel from the opposite shoulder.
      // Keep the lift close, then open into the sweep a little earlier.
      const reverseLead = keys===cutL ? .30*ease((drive-.17)/.42) : 0;
      const hand = drive + lead*(cut ? .28+.1*drive-.12*charge+reverseLead : .21);
      const travel = 4*hand + 3*carry*(1.28-.28*carry);
      sample(pose, keys, travel);
      if (lead>0 && keys!==bash) {
        // A common clock for the chain kept the arm rigid. Start the
        // turn from the chest, open the elbow, then turn the edge over.
        // All four curves meet at the hit, even on a shortened riposte.
        // Lead with the elbow on the way out. Blend the lead away
        // before extension so the shoulder never runs past contact.
        const weight = (cut ? 1 : .72)*(1-ease((drive-.52)/.48));
        sample(pose,keys,4*(hand + lead*.64*weight),3,6);
        sample(pose,keys,4*(hand + lead*.36*weight),6,9);
        sample(pose,keys,4*(hand - lead*.16*weight),9,11);
      }
      if (cut && air && after>0) {
        // A miss leaves time to start the next movement before recovery.
        // Filter each offset so changing the queued line cannot snap the arm.
        const next = me?.returnQueued && tracks[me.order?.line];
        const arc = transition(keys,next);
        const amount = ease((travel-5.6)/1.4), follow = 1-Math.exp(-dt*24);
        for (let i=0;i<9;i++) {
          let offset = 0;
          if (arc && next===reverse.get(keys)) offset = keys[6][i]-keys[7][i]+arc[i];
          else if (arc && next===cutD) offset = arc[i]+(i===1 ? 7 : 0);
          else if (arc) offset = arc[i];
          this.gather[i] += (offset-this.gather[i])*follow;
          pose[i] += amount*this.gather[i];
        }
      }
      if (keys!==bash) {
        const wind = Math.sin(Math.PI*drive);
        pose[5] += 3*wind;
        pose[8] += 3*wind;
        pose[3] += (keys===cutR ? -3 : keys===cutL ? 3 : -1)*wind;
        pose[9] += (keys===cutL ? 9 : keys===cutD ? 0 : -9)*wind;
        if (keys===cutL && lead>0) {
          pose[1] -= 2*wind;
          pose[2] -= 2*wind;
          pose[9] -= 9*wind;
        }
      }
      if (keys===cutD) {
        // Fade weapon-specific leverage out at contact. Keep a long
        // spear forward of the elbow and give the sica room to hook.
        const load=1-ease(drive);
        const coast=air ? Math.sin(Math.PI*carry) : 0;
        const arc=load+coast;
        if (m.kind==='hoplomachus') {
          pose[2]+=9*arc;
          pose[1]-=5*load;
          pose[6]+=4*load;
          pose[9]+=14*arc;
          pose[10]+=10*load;
        } else if (m.kind==='thraex') {
          pose[0]+=5*load-4*coast;
          pose[9]-=11*load-6*coast;
        } else if (m.kind==='provocator') {
          pose[2]+=4*arc;
          pose[6]+=3*arc;
        } else if (m.kind==='secutor') {
          pose[0]-=3*load;
          pose[9]+=6*arc;
        }
      }
      if (after>0 && keys!==bash) {
        const x = keys===cutR ? -1 : keys===cutL ? 1 : 0;
        const y = keys===cutD ? -1 : keys===cutU ? 1 : 0;
        if (body) {
          // The combat clock already slows in tissue. Lean into the
          // arrested edge and release it with the elbow trailing.
          const force = me.impact.force ?? 1;
          const drag = Math.sin(Math.PI*clamp(after/.16))*force;
          const release = Math.sin(Math.PI*clamp((after-.139)/.106))*force;
          pose[0] -= 3*x*drag;
          pose[1] -= 3*y*drag;
          pose[2] += (cut ? 7 : 5)*drag-(cut ? 2 : 5)*release;
          pose[5] += 3*drag;
          pose[6] -= 6*x*drag;
          pose[7] -= 6*y*drag;
          pose[8] -= 5*release;
          pose[9] += (x || 1)*(9*drag-7*release);
          pose[10] -= 7*drag;
        } else if (air) {
          const coast = Math.sin(Math.PI*carry)*(1+.3*charge);
          pose[0] += 7*x*coast;
          pose[1] += (6*y-2)*coast;
          pose[2] += (cut ? 2 : 5)*coast;
          pose[3] += 4*x*coast;
          pose[5] += 4*coast;
          pose[6] += 8*x*coast;
          pose[7] += 6*y*coast;
          pose[9] -= 9*(x || .4)*coast;
        }
      }
      // A low arc while folding in prepares the reverse stroke.
      if (keys===cutL && !this.turn) pose[1] -= 12*(1-draw);
      if (me?.behind) {
        pose[0] += 4;
        pose[1] += 9;
      }
      const load = (me?.charge || 0)*(1-drive);
      pose[2] -= 4*load;
      pose[5] -= 3*load;
      pose[8] -= 5*load;
      pose[6] += (keys===cutL ? -4 : 4)*load;
      pose[1] += (keys===cutU || keys===low ? -3 : 3)*load;
      // Keep contact on the simulation key. At close quarters the
      // elbow stays folded. At reach the shoulder leads the point out.
      if (keys!==bash && me?.extension!==undefined && me.move===a) {
        const reach = me.extension-.5;
        const fatigue = clamp((45-(me.breath ?? 100))/45);
        const injured = Math.max(me.wounds?.armR || 0, me.wounds?.handR || 0);
        const strain = (.6*fatigue+.7*injured)*(1-ease(drive));
        const forward = Math.sin(Math.PI*drive);
        pose[2] += (cut ? 7 : 12)*reach*forward;
        pose[5] += 6*reach*forward;
        pose[8] += 8*reach*forward;
        pose[1] -= 6*strain;
        pose[7] -= 10*strain;
        pose[9] += (keys===cutL ? 1 : -1)*12*strain;
      }
      const u = this.turn ? Math.max(this.age/this.duration,drive/.65) : 1;
      if (u<1) turnInto(pose,start,this.velocity,this.turn,u,this.duration);
      else if (!this.turn) mix(pose, start, pose, draw);
      const home = (after-(air ? .175 : .135))/(air ? .215 : .185);
      gatherIn(pose,rest,keys,home,me?.returnQueued ? 0 : air ? 1 : .65);
      if (keys!==bash) this.contact = draw * ease((drive-.60)/.4) * (1-ease(after/.086));
    } else {
      // A feint is a withdrawal from the player's actual last pose.
      mix(pose, start, rest, ease(this.age/(a?.name==='feint' ? .14 : .22)));
    }
    const lost = me?.deflected;
    if (lost && lost.age<.32 && !me.move) {
      const t = lost.age/.32;
      const kick = Math.sin(Math.PI*Math.sqrt(t)) * lost.force;
      const blade = me.impact?.blade;
      const ring = blade ? Math.sin(2*Math.PI*13*lost.age)*Math.exp(-22*lost.age)*lost.force : 0;
      pose[0] += lost.side*(blade ? 18 : 13)*kick;
      pose[1] += (blade ? 12 : 7)*kick;
      pose[2] = Math.max(14,pose[2]-(blade ? 7 : 12)*kick);
      pose[6] += lost.side*8*kick;
      pose[9] += lost.side*((blade ? 42 : 29)*kick+11*ring);
      pose[10] -= 4*ring;
    }
    return pose;
  }
}
