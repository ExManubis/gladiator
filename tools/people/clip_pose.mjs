// Bone matrices of one clip at one moment, for placing things in hands and for draping. stdin: {joints, clip, t, pole, toga, cloak, shield, seatUp}; stdout: rows of 12 numbers
import { bakeClips, FPS } from '../../src/people_clips.js'; import { readFileSync } from 'node:fs';
const q = JSON.parse(readFileSync(0)), b = bakeClips(q.joints, { ...q, groups: ['seat', 'both', 'fight'] }), i = b.info[q.clip], o = (i.start + Math.round(q.t * FPS)) * b.width * 4; console.log(JSON.stringify(Array.from(b.data.slice(o, o + (b.width - 1) * 4))));
