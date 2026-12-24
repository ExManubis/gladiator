// node tools/crowd/motion_check.mjs — inspect the exact animation rows used by the crowd.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bakeClips, BONES, FPS } from '../../src/people_clips.js';

const { outfits } = JSON.parse(readFileSync(new URL('../../assets/people/people.json', import.meta.url)));
const walkers = ['poor3', 'poor4', 'poor1', 'woman2', 'citizen1'];
let worst = 0, shortest = 9, highest = 0;
for (const name of walkers) {
  const outfit = outfits.find((o) => o.name === name), J = outfit.joints;
  const { data, info, width, height } = bakeClips(J, outfit);
  assert.ok(height <= 2048);
  assert.equal(info.sit_recoil.loop, false);
  assert.ok(data.every(Number.isFinite));
  const position = (bone, row, axis) => {
    const id = BONES.indexOf(bone), j = J[id], at = row * width * 4 + id * 12 + axis * 4;
    return data[at] * j[0] + data[at + 1] * j[1] + data[at + 2] * j[2] + data[at + 3];
  };
  const recoil = info.sit_recoil.start, hand = (n) => position('hand_r', recoil + n, 1);
  const rise = hand(8) - hand(0);
  assert.ok(rise > .2 && hand(8) - hand(32) > .2, name + ' hand must rise and return');
  shortest = Math.min(shortest, rise);
  const { start, frames, speed } = info.walk;
  for (const side of ['l', 'r']) {
    const at = (i) => start + (i + (side === 'l' ? 0 : frames / 2)) % frames;
    // From foot-flat through toe-off the planted ball must stay still
    // in the street as the root travels. At heel strike the ball is up.
    let lo = Infinity, hi = -Infinity, lift = 0;
    for (let i = 0; i < frames; i++) {
      const row = at(i), bone = 'ball_' + side, y = position(bone, row, 1);
      if (i >= 2 && i <= 10) {
        const z = position(bone, row, 2) + i * speed / FPS;
        lo = Math.min(lo, z); hi = Math.max(hi, z);
        assert.ok(y > -.005 && y < .022, name + ' planted ball above ground');
      }
      if (i > 10) lift = Math.max(lift, y);
    }
    assert.ok(lift > .045 && lift < .16);
    assert.ok(hi - lo < .005, name + ' slides while walking');
    worst = Math.max(worst, hi - lo);
    highest = Math.max(highest, lift);
  }
}
console.log(walkers.length, 'outfits, 10 feet. Max stance drift', (worst * 1000).toFixed(2), 'mm, highest swing', (highest * 100).toFixed(1), 'cm, minimum recoil lift', (shortest * 100).toFixed(1), 'cm.');
