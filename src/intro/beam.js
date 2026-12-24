// Seconds from the gate call. The same rigid frame drives the timber,
// both carriers and the contact sounds. Local +Z runs along the beam.
export const LIFT = 1.65, LAND = 6.05, REST = 6.3, CRACK = 8.95, OPENED = 11.85;
export const RACK = [47.98, 1.31, 1.77];
const smooth = x => (x = Math.min(1, Math.max(0, x)), x*x*(3-2*x));
export function timber(t) {
  const phase = (a,b) => smooth((t-a)/(b-a));
  const up = phase(LIFT,2.38), pull = phase(2.15,5.62), turn = phase(2.86,5.56);
  const lower = phase(5.43,LAND);
  const stride = Math.sin(Math.PI*pull);
  const yaw = Math.PI/2*turn, tilt = .033*Math.sin(Math.PI*up) + .008*stride*Math.sin(10*t)
    - .016*Math.sin(Math.PI*lower);
  const x = 44.51 + (RACK[0]-44.51)*pull + .19*stride;
  const z = Math.min(RACK[2]*phase(3.21,5.69), 1.86 - 1.55*Math.cos(Math.PI/2*turn));
  const y = 1.12 + .25*up + .29*pull - .35*lower + .017*stride*Math.sin(12*t)
    + .018*Math.sin(Math.PI*phase(LAND,REST));
  const s = Math.sin(yaw), c = Math.cos(yaw), u = Math.sin(tilt), v = Math.cos(tilt);
  return {x,y,z,s,c,u,v, point(q, height = 0, depth = 0) {
    const along = q*v - height*u;
    return [x+s*along+c*depth, y+q*u+height*v, z+c*along-s*depth];
  }};
}
