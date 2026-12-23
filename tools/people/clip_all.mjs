// Bone matrices of many moments of every clip. stdin: {joints, toga, cloak, shield, pole, seated, seatUp, per}; stdout: {name: [[matrix rows], share of sitting]}
import { bakeClips } from '../../src/people_clips.js'; import { readFileSync } from 'node:fs';
const q = JSON.parse(readFileSync(0)), b = bakeClips(q.joints, { ...q, groups: q.seated ? ['seat', 'both'] : ['both', 'fight'] }), out = {}, W = b.width;
for (const [n, c] of Object.entries(b.info)) { const m = q.per ?? 6; out[n] = []; for (let i = 0; i < m; i++) { const o = (c.start + Math.round(i / m * (c.frames - 1))) * W * 4; out[n].push([Array.from(b.data.slice(o, o + (W - 1) * 4)), b.data[o + (W - 1) * 4]]); } }
console.log(JSON.stringify(out));
