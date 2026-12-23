// The four-arc oval of src/plan.js as shader nodes.
import { atan, float, mix, positionWorld, vec2 } from 'three/tsl';
import { PLAN } from './spec.js';
import { ARENA, CX, CZ } from './plan.js';
const ALPHA = Math.atan2(CZ, CX), R1 = PLAN.outerLong / 2 - CX, R2 = PLAN.outerShort / 2 + CZ;
// For a point [x, z]: its angle phi, its distance r from the centre of its arc, and that distance for the outside wall (outer) and the arena.
export const ringAt = (p = positionWorld.xz) => {
  const tight = float(p.x.abs().sub(CX).mul(Math.sin(ALPHA)).greaterThan(p.y.abs().mul(Math.cos(ALPHA)))).toVar(), c = mix(vec2(0, p.y.sign().mul(-CZ)), vec2(p.x.sign().mul(CX), 0), tight), e = p.sub(c).toVar(), outer = mix(float(R2), float(R1), tight).toVar();
  return { phi: atan(e.y, e.x), r: e.length(), outer, arena: outer.sub(ARENA) };
};
