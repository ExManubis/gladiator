// The numbers of the awning, shared by the cloth (awning.js) and by the shadow it throws (shadows.js, exposure.js).
import { FACADE as F, TOP } from './spec.js';
import { D } from './seating.js';

export const AWNING = {                          // S  all of it, unless noted
  mastOut: 0.62,                          // m outside the wall face, over the brackets
  foot: 0.185, head: 0.115,               // m, radius. The sockets are 0.37 to 0.50 m wide (attested)
  ring: { in: 3, y: 37 },                 // m outwards from the arena edge, and height
  sag: 2.4,                               // m in the middle of a rope. The Bologna study has 3 m on longer ropes
  rope: 0.018, ringRope: 0.034, tie: 0.011, // m, radius. The study asks for 25 mm ropes and a much heavier ring
  cloth: { from: 1.2, to: 45, dip: 0.13, below: 0.07 }, // m inwards from the wall; dip as a share of the width
  loops: 1.5,                             // m between the places where the cloth is tied to the rope
  linen: '#d3cab8',                       // undyed. Lucretius saw yellow, red and rust awnings in theatres; Pliny knew dyed linen too
  through: '#e6cda3', letThrough: 0.3,   // share of the sunlight that comes out below
  wind: 0.07,                             // m, most movement of the cloth
};
const A = AWNING, dRing = D(A.ring.in), TIE = TOP + F.mastAbove - 0.42, IN = 0.24 - A.mastOut;
// Height of the ropes, d metres inwards from the wall. Takes a number or a shader node.
export const ropeY = (d) => {
  if (typeof d === 'number') { const t = (d - IN) / (dRing - IN); return TIE + (A.ring.y - TIE) * t - A.sag * 4 * t * (1 - t); }
  const t = d.sub(IN).div(dRing - IN); return t.mul(A.ring.y - TIE).add(TIE).sub(t.mul(t.oneMinus()).mul(A.sag * 4));
};
export const ROOF = { from: A.cloth.from, to: A.cloth.to, ringY: A.ring.y, hang: 0.25, strip: 1.9 }; // hang: how far the cloth hangs below the ropes on average; strip: width of a strip, for the light between strips
