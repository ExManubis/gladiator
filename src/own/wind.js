// The first three numbers move the fist in camera space, in metres.
// The last three open the blade toward the starting side of the arc.
// The contact pose belongs to the actual strike and takes over before impact.
const shape = {
  cutR:   [ .064, .052, .030,  .48,-.22, .10],
  cutL:   [-.185, .046, .005, -.62,-.22, .08],
  cutD:   [-.055, .148, .023, -.12, .31, .245],
  cutU:   [-.022,-.055,-.035,  .06,-.73,-.22],
  thrust: [-.028, .015, .062, -.15,-.44,-.30],
  low:    [-.017,-.036, .038, -.12,-.64,-.16],
  over:   [-.035, .120, .043, -.18,-.34,-.16],
  hook:   [-.114, .076, .014, -.45,-.17, .10],
};
shape.cutR2 = shape.cutR;
shape.thrust2 = shape.thrust;
shape.low2 = shape.low;
const smooth = x => x<=0 ? 0 : x>=1 ? 1 : x*x*(3-2*x);
export function wind(m, fist, dir, rise, amount) {
  const a = m.act, s = a && shape[a.name];
  if (!s || !a.ready || !a.hit || m.t >= a.hit-.045) return;
  const k = amount * smooth(m.t/a.ready) * smooth((a.hit-.045-m.t)/Math.max(.05,a.hit-a.ready-.045));
  const c=Math.cos(rise), u=Math.sin(rise);
  fist.x += k*s[0]; fist.y += k*(c*s[1]-u*s[2]); fist.z += k*(u*s[1]+c*s[2]);
  dir.x += k*s[3]; dir.y += k*(c*s[4]-u*s[5]); dir.z += k*(u*s[4]+c*s[5]);
  dir.normalize();
}
export function forkWind(m, p, place, point) {
  const a = m.act, s = a && shape[a.name];
  if (!s || !a.ready || !a.hit) return;
  const k = smooth(m.t/a.ready)*smooth((a.hit-.055-m.t)/Math.max(.06,a.hit-a.ready-.055));
  place(p,point[0]+s[3]*.63*k,point[1]+s[1]*1.8*k,point[2]-s[2]*2*k);
}
