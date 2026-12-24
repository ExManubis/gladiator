// Exercise the same movement orders and attack phases as the player and AI.
import assert from 'node:assert/strict';
import { arena, man } from '../fight/setup.mjs';
import { Fighter } from '../../src/fight/fighter.js';

function check(kind, move, hz) {
  arena.setSeed(5);
  const a = man(kind), b = man('murmillo');
  for (const m of [a, b]) {
    m.base = m.kit.guard;
    m.modeR = 1;
    m.modeL = m.hasShield ? 1 : m.fork ? 2 : 0;
  }
  a.place(0, 0, 0);
  b.place(0, 1.9, Math.PI);
  const f = new Fighter(a), g = new Fighter(b);
  f.foe = g;
  g.foe = f;
  const label = [kind, move, hz].join(' ');
  const side = move === 'left' ? -1 : move === 'right' ? 1 : 0;
  const back = move === 'back', attack = !back && !side, moving = move === 'moving';
  let order = '', launched = false, planted = false, width = Infinity, slip = 0;
  const last = a.feet.map(q => [q.x, q.z, q.on]);
  for (let n = 0; n < hz * (attack ? 1.2 : 2.5); n++) {
    const t = n / hz;
    // Keep the retreat in guard range. At distance ordinary strides take over.
    if (back) b.z = a.z + 1.9;
    Object.assign(f.order, {
      yaw: Math.atan2(b.x - a.x, b.z - a.z),
      right: side * .9, forward: back ? -.85 : moving && t < .32 ? .6 : 0,
      strike: attack && t > .1 && t < .35, line: attack && !moving ? move : 'thrust',
    });
    f.before(1 / hz);
    a.update(1 / hz);
    const [l, r] = a.feet;
    assert.ok(l.on || r.on, label + ' lost support at ' + t);
    if (side && l.on && r.on) {
      const outside = side < 0 ? l : r;
      const drift = side * ((outside.x - a.hw[0]) * Math.cos(a.yaw) - (outside.z - a.hw[2]) * Math.sin(a.yaw));
      assert.ok(drift < .19, label + " hips beyond support " + drift);
    }
    width = Math.min(width, (l.x - r.x) * Math.cos(a.yaw) - (l.z - r.z) * Math.sin(a.yaw));
    if (attack && !moving && (f.state === 'draw' || f.state === 'hold'))
      assert.ok(l.on && r.on, label + ' committed before release');
    // Passing strikes plant the opposite foot.
    const lead = a.feet[a.act?.clip.lead ?? 0];
    if (f.state === 'drive' && !lead.on) launched = true;
    if (launched && lead.on && f.state === 'drive') planted = true;
    a.feet.forEach((q, i) => {
      const [x, z, down] = last[i];
      if (down && !q.on) order += i ? 'R' : 'L';
      if (down && q.on) slip += Math.hypot(q.x - x, q.z - z);
      last[i] = [q.x, q.z, q.on];
    });
  }
  if (attack) {
    assert.ok(planted, label + ' missed plant during drive ' + order);
  } else {
    assert.ok(width > .1, label + ' narrow base ' + width);
    assert.ok(slip < .04, label + ' slid ' + slip);
    assert.ok(order.startsWith(side < 0 ? 'LR' : 'RL') && order.length >= 5, label + ' steps ' + order);
    if (back) assert.ok(a.z < -1, label + ' failed to retreat');
  }
}
for (const kind of ['murmillo', 'thraex', 'secutor', 'retiarius', 'provocator', 'hoplomachus']) {
  for (const move of ['left', 'right', 'back']) check(kind, move, 60);
}
for (const hz of [30, 60, 120]) {
  for (const move of ['thrust', 'over', 'cutR', 'moving']) check('murmillo', move, hz);
}
console.log('30 combat footwork checks passed');
