// A foot on the ground. Its print (x, z, heading) is where the ball lies when the sole is flat: heel up, the foot turns about the ball; toes up, about the heel. So a print that stays gives a foot that stays, whatever the ankle does.
import { cos, sin } from './turns.js';
const HEEL = 0.045; // as in tools/gait/build.py
// where the ankle is. toe: from ankle to ball in the T-pose, flat: height of the ball over the sole, y: height of the sole over the sand, p: pitch, k: size of the man
export function ankleAt(out, x, z, y, yaw, p, toe, flat, k = 1) {
  const c = cos(p), s = sin(p), h = flat - toe[1]; let f, u;
  if (p > 0) { f = -(toe[1] * s + toe[2] * c); u = flat - (toe[1] * c - toe[2] * s); } else { const b = HEEL * k; f = -toe[2] - b + h * s + b * c; u = h * c - b * s; }
  const cy = cos(yaw), sy = sin(yaw), l = -toe[0]; out[0] = x + l * cy + f * sy; out[1] = y + u; out[2] = z - l * sy + f * cy; return out;
}
