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
  const up = phase(LIFT,2.38), pull = phase(2.11,5.64), turn = phase(2.36,5.56);
  const lower = phase(5.43,LAND);
  const stride = Math.sin(Math.PI*pull);
  const step = 2*Math.PI*(t-2.15)*1.84;
  const set = phase(LAND, REST);
  const yaw = Math.PI/2*turn, tilt = .033*Math.sin(Math.PI*up) + .009*stride*Math.sin(step*.5)
    - .016*Math.sin(Math.PI*lower);
  const x = 44.51 + (RACK[0]-44.51)*pull + .19*stride;
  const z = Math.min(RACK[2]*phase(3.21,5.69), 1.86 - 1.55*Math.cos(yaw));
  const y = 1.12 + .25*up + .29*pull + (RACK[1]-1.66)*lower
    + .013*stride*Math.sin(step) + .007*Math.sin(Math.PI*set)*(1-set);
  const s = Math.sin(yaw), c = Math.cos(yaw), u = Math.sin(tilt), v = Math.cos(tilt);
  return {x,y,z,s,c,u,v, point(q, height = 0, depth = 0) {
    const along = q*v - height*u;
    return [x+s*along+c*depth, y+q*u+height*v, z+c*along-s*depth];
  }};
}
