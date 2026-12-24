// node tools/hero/sand_step_check.mjs — tread position and impulse on the game rigs.
import assert from 'node:assert/strict';
import { man } from '../fight/setup.mjs';
import { stepContact } from '../../src/sand_step.js';

let count = 0, worst = 0;
for (const kind of ['murmillo', 'thraex', 'attendant', 'referee']) {
  const m = man(kind), yaw = .63, n = count, seen = new Set();
  m.place(-1, 0, yaw);
  m.walks = true;
  m.wantYaw = yaw;
  m.wantX = 1.5 * Math.sin(yaw);
  m.wantZ = 1.5 * Math.cos(yaw);
  m.setBase(kind === 'attendant' ? 'walk' : kind === 'referee' ? 'watch' : 'carry');
  m.emit = (name, x, z, a, k) => {
    if (name !== 'step') return;
    const p = stepContact(m, x, z, a, k);
    const i = m.feet.findIndex((f) => f.on && f.x === x && f.z === z);
    assert.ok(i >= 0);
    assert.equal(p.side, i ? -1 : 1);
    seen.add(p.side);
    assert.ok(p.load > 0 && p.load <= 1 && p.gain > 0 && p.rate > 0);
    assert.ok(Math.abs(Math.hypot(p.dx, p.dz) - 1) < 1e-5);
    // Compare the ball depression at +.42 to the ball joint at the event.
    const ball = .42 * .126;
    const error = Math.hypot(p.x + Math.sin(a) * ball - x, p.z + Math.cos(a) * ball - z);
    worst = Math.max(worst, error);
    assert.ok(error < .015, kind + ' footprint misses by ' + error);
    count++;
  };
  for (let i = 0; i < 180; i++) m.update(1 / 60);
  assert.ok(count - n >= 3);
  assert.equal(seen.size, 2);
}

const landing = (m) => stepContact(m, 0, 0, 0, .4);
const plain = landing({}), run = landing({ vx: -1.7 }), shield = landing({ vx: -1.7, fighter: true, modeL: 1 });
const brake = landing({ vx: -1.7, wantX: 0 });
assert.equal(plain.z, .07); // ankle-based legacy Man
assert.equal(run.dx, -1);
assert.ok(plain.gain < run.gain && run.gain < shield.gain && run.gain < brake.gain);
assert.ok(run.rate > shield.rate && brake.brake > .9 && run.brake === 0);
console.log(count, 'landings across four rigs. Worst nominal ball offset', (worst * 1000).toFixed(1), 'mm.');
