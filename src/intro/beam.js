// Seconds from the gate call. The same rigid frame drives the timber,
// both carriers and the contact sounds. Local +Z runs along the beam.
export const LIFT = 1.65, LAND = 6.05, REST = 6.3, CRACK = 8.95, OPENED = 11.85;
export const RACK = [47.98, 1.31, 1.77];
const smooth = x => (x = Math.min(1, Math.max(0, x)), x*x*(3-2*x));
export function timber(t) {
  const phase = (a,b) => smooth((t-a)/(b-a));
  // Both carriers have to follow the same rigid frame. Start the
  // turn while clearing the hooks so the outside man does not have
  // to make up the whole arc during the fastest part of the carry.
  const up = .16*phase(LIFT,1.9) + .84*phase(1.81,2.38), pull = phase(2.11,5.64), turn = phase(2.36,5.56);
  const lower = phase(5.43,LAND);
  const stride = Math.sin(Math.PI*pull);
  // Cadence builds with distance, then shortens as they brake at the rack.
  const step = 2*Math.PI*(4.15*pull + .76*(t-2.11));
  const set = phase(LAND, REST);
  const yaw = Math.PI/2*turn, tilt = .033*Math.sin(Math.PI*up) + .009*stride*Math.sin(step*.5)
    - .016*Math.sin(Math.PI*lower);
  const x = 44.51 + (RACK[0]-44.51)*pull + .19*stride;
  // Round the point at which the far end passes the wall. A hard clamp
  // would abruptly change both men’s lateral speed at this point.
  const route = RACK[2]*phase(3.21,5.69), limit = 1.86 - 1.55*Math.cos(yaw);
  const z = Math.min(route,limit) - .02*Math.max(0,1-Math.abs(route-limit)/.08)**2;
  const y = 1.12 + .25*up + .29*pull + (RACK[1]-1.66)*lower
    + .019*stride*Math.sin(step) - .022*Math.sin(Math.PI*phase(2.28,2.67)) + .007*Math.sin(Math.PI*set)*(1-set);
  const s = Math.sin(yaw), c = Math.cos(yaw), u = Math.sin(tilt), v = Math.cos(tilt);
  return {x,y,z,s,c,u,v, point(q, height = 0, depth = 0) {
    const along = q*v - height*u;
    return [x+s*along+c*depth, y+q*u+height*v, z+c*along-s*depth];
  }};
}
