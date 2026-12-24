// The gate and victory lap use recorded walks, unlike the duel's guard steps.
// Measure feet in world space so a planted foot sliding with the hips fails.
import { strict as assert } from 'node:assert';
import { arena, man } from '../fight/setup.mjs';

const routes = [['carry',1.6],['carry',2],['carry',2.4],['carry',2.7],['carry',2.9],
  ['palmWalk',1.7],['lower',1.25],['tired',1.1]];
arena.setSeed(7);
let worst = 0, count = 0;
const cast = ['murmillo','thraex','secutor','retiarius','provocator','hoplomachus'].map(k => [k,routes]);
cast.push(['attendant',[['walk',1.5],['rakewalk',1.2],['palm',1.5]]],
  ['referee',[['watch',1.2],['staffwalk',1.5]]]);
for (const [kind, journeys] of cast) {
  for (const [pose,speed] of journeys) {
    const m=man(kind);
    m.setBase(pose);
    m.place(0,0,0);
    m.walks=true;
    m.wantZ=speed;
    const hz = speed===2.9 ? 60 : speed===2.7 ? 144 : speed===2 ? 30 : 60;
    const label = [kind,pose,speed,hz].join(' ');
    const legs=m.feet.map(()=>({down:true,steps:0,lift:0,slide:0,total:0}));
    let last=-1, lo=Infinity, hi=-Infinity;
    for (let frame=0;frame<5*hz;frame++) {
      m.update(1/hz);
      if (frame<hz) continue;
      lo=Math.min(lo,m.body.X[1]); hi=Math.max(hi,m.body.X[1]);
      for (let i=0;i<2;i++) {
        const f=m.feet[i], q=legs[i];
        if (!f.on) q.lift=Math.max(q.lift,f.y);
        else if (!q.down) {
          if (q.steps) {
            assert.notEqual(i,last,label+' repeated foot');
            assert.ok(q.lift>.04,label+' insufficient clearance '+q.lift);
          }
          q.steps++;
          last=i;
          q.lift=q.slide=0;
        } else if (q.steps) {
          const slip = Math.hypot(f.x-q.x,f.z-q.z);
          q.slide+=slip;
          worst=Math.max(worst,q.slide);
          q.total+=slip;
          // Bound individual corrections as well as sustained drift.
          assert.ok(q.slide<.03,label+' planted slip '+q.slide);
        }
        q.down=f.on; q.x=f.x; q.z=f.z;
      }
    }
    assert.ok(legs.every(l=>l.steps>=3),label+' stalled');
    for (const leg of legs) assert.ok(leg.total / leg.steps < .01,label+" mean slip "+leg.total / leg.steps);
    if (!m.fighter) assert.ok(hi-lo<.10,label+' hip excursion '+(hi-lo));
    count++;
  }
}
console.log(count,'walks, worst planted slip', (1000*worst).toFixed(1),'mm');

// A straight walk can pass while his feet cross on a corner, or the
// rear foot keeps tapping after the body stops. Exercise both directions,
// including the switch from the entrance walk to a fighting stance.
const {sin, cos, abs, atan2, hypot, min, max} = Math;
let transitions = 0;
for (const kind of ['attendant', 'referee', 'murmillo']) {
  for (const [scene, hz, sign] of [['pivot',60,1], ['pivot',30,-1], ['step',60,1], ['corner',60,1], ['close',30,1]]) {
    arena.setSeed(7);
    const m = man(kind), label = [kind, scene, hz].join(' ');
    if (m.fighter && scene !== 'corner') m.base = m.kit.guard;
    else m.setBase(m.fighter ? 'carry' : kind === 'referee' ? 'watch' : 'stand');
    m.modeL = m.hasShield ? 1 : 0;
    m.modeR = m.gear?.weapon ? 1 : 0;
    m.walks = false;
    m.place(0,0,0);
    for (let i=0; i<hz/2; i++) m.update(1/hz);
    const prev = m.feet.map(f => ({x:f.x, z:f.z, on:f.on}));
    let width=1, slip=0, steps='', last=0, gaze=-1, ankle=0, near=1, far=-1;
    const time = scene === 'pivot' ? 3 : 4.5;
    for (let frame=0; frame<time*hz; frame++) {
      const t = frame/hz;
      if (scene === 'pivot') m.wantYaw = t>.35 ? sign*Math.PI*.91 : 0;
      if (scene === 'step') m.wantX = t<=.3 ? 0 : t<1.6 ? .9 : t<3 ? -.9 : 0;
      if (scene === 'corner') {
        m.walks = true;
        m.wantYaw = t<1.95 ? 0 : 1.57;
        const speed = t>.25 && t<2.8 ? 1.4 * (abs(t-1.95)<.22 ? .52 : 1) : 0;
        m.wantX = speed*sin(m.yaw);
        m.wantZ = speed*cos(m.yaw);
      }
      if (scene === 'close') {
        m.walks = t<1.6;
        m.wantZ = t<=.3 ? 0 : t<1.6 ? 1.4 : t<2 ? .65 : 0;
        m.wantYaw = t<1.6 ? 0 : 1.35;
      }
      m.update(1/hz);
      const [left,right] = m.feet;
      width = min(width, (left.x-right.x)*cos(m.yaw) - (left.z-right.z)*sin(m.yaw));
      for (let i=0; i<2; i++) {
        const f = m.feet[i], p = prev[i], d = hypot(f.x-p.x, f.z-p.z);
        if (p.on && f.on) slip += d;
        if (!p.on && f.on) { steps+='LR'[i]; last=t; }
        ankle = max(ankle, abs(arena.wrap(f.yaw-m.yaw)));
        p.x=f.x; p.z=f.z; p.on=f.on;
      }
      if (scene === 'pivot' && t>.45 && t<.75) {
        const [x,y,z,w] = m.body.G.subarray(20,24); // head, relative to facing
        gaze = max(gaze, sign*atan2(2*(x*z+w*y),1-2*(x*x+y*y)));
      }
      if (scene === 'step' && t>.6 && t<1.5) {
        const hand = m.body.X[29]-m.body.X[2]; // left wrist depth relative to hips
        near=min(near, hand); far=max(far, hand);
      }
    }
    assert.ok(width>.055, label+' crossed feet '+width);
    assert.ok(slip<.025, label+' planted slip '+slip);
    assert.ok(ankle<1.5, label+' twisted ankle '+ankle);
    assert.ok(steps.includes('L') && steps.includes('R'), label+' stalled '+steps);
    assert.ok(last<time-.3 && m.feet.every(f=>f.on), label+' failed to settle '+last);
    if (scene === 'pivot') {
      assert.ok(gaze>.1, label+' gaze lag '+gaze);
      assert.ok(!/(LL|RR)/.test(steps) && steps.length<=7, label+' tapping '+steps);
      assert.ok(abs(arena.wrap(m.yaw-m.wantYaw))<.03, label+' incomplete pivot');
    }
    if (scene === 'step' && !m.fighter) assert.ok(far-near>.065, label+' stiff left arm '+(far-near));
    transitions++;
  }
}
console.log(transitions, 'walk transitions passed');
