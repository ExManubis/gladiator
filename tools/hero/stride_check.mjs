// The guard is intentionally staggered. These checks cover full-speed travel
// outside weapon range, after the first two seconds of acceleration.
import assert from 'node:assert/strict';
import { gait } from './gait_check.mjs';
const mean = xs => xs.reduce((a,b)=>a+b,0)/xs.length;
let failures=0;
for(const kind of ['murmillo','thraex','secutor','retiarius']) {
  for(const way of ['forward','back','left','right','slant']) {
    const sample=gait(kind,way,7);
    const gap=sample.gap.map(mean), wait=sample.wait.map(mean), hips=sample.hips.map(mean);
    const spread=pair=>Math.abs(pair[0]-pair[1]);
    const good=Math.min(...gap)>.18 && spread(gap)<.09 && spread(wait)<.045 && spread(hips)<1.5;
    console.log(good?'OK':'FAIL',kind,way,'gap (m), interval (s), pelvis height (cm)',... [gap,wait,hips].map(a=>a.map(v=>v.toFixed(3)).join('/')));
    if (!good) failures++;
  }
}
assert.equal(failures,0);
