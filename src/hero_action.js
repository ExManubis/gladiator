// Local rotations in radians at full preparation. Each action unwinds to the authored
// contact pose, then carries through on a miss or checks at the point of resistance.
// Spine pitch, turn, side bend, shoulder pitch, turn, roll, elbow, recovery time.
const strokes = {
  cutR:   [-.04, -.24, -.09, -.12, -.18, -.07, .12, .29],
  cutL:   [-.02,  .23,  .08, -.08,  .15,  .06, .10, .24],
  cutD:   [-.19, -.05, -.04, -.23, -.04, -.04, .15, .34],
  cutU:   [ .17, -.10,  .09,  .16, -.09,  .05, .09, .27],
  hook:   [ .06,  .18,  .10,  .04,  .14,  .10, .14, .29],
  thrust: [-.05, -.16, -.03,  .05, -.12,  .03, .17, .19],
  low:    [ .10, -.15,  .06,  .12, -.08,  .04, .15, .21],
  over:   [-.11, -.12, -.04, -.13, -.09, -.04, .14, .23],
  bash:   [-.08,  .16,  .02,  .00,  .00,  .00, .00, .25],
};
strokes.cutR2 = strokes.cutR;
strokes.thrust2 = strokes.thrust;
strokes.low2 = strokes.low;
const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x*x*(3-2*x);
export function accent(m, L, C, add) {
  const a = m.act, s = strokes[a.name];
  if (!s || !a.hit || !a.ready) return;
  const t = m.t, hit = a.hit, ready = a.ready;
  const pole = m.kind === 'retiarius' || m.kind === 'hoplomachus';
  const power = pole ? .70 : m.kind === 'thraex' ? 1.09 : 1;
  const unwind = hit - .06;
  const load = smooth(t / ready) * smooth((unwind - t) / Math.max(.05,unwind-ready));
  const recovery = Math.min(s[7], a.clip.time - hit);
  const u = (t - hit) / Math.max(.01,recovery);
  const tail = u > 0 && u < 1 ? Math.sin(Math.PI * Math.pow(u,.74)) ** 2 : 0;
  const follow = m.struck ? (m.checkBlade ? .58 : .19) : -.55;
  const body = power * (load + tail * follow);
  const arm = power * (load + tail * (m.checkBlade ? .8 : follow));
  if (!body && !arm) return;
  const pitch = s[0]*body, yaw = s[1]*body, roll = s[2]*body;
  add(L,0,pitch*.15,yaw*.24,roll*.12);
  for (let i=1;i<=3;i++) add(L,i*4,pitch*.28,yaw*.25,roll*.29);
  add(L,C.neck_01*4,-pitch*.73,-yaw*.82,-roll*.75);
  add(L,C.clavicle_r*4,s[3]*arm*.36,s[4]*arm*.42,s[5]*arm*.4);
  add(L,C.upperarm_r*4,s[3]*arm*.64,s[4]*arm*.58,s[5]*arm*.6);
  add(L,C.lowerarm_r*4,0,s[6]*arm,0);
}
