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
  bash:   [-.08,  .19,  .04,  .02,  .07,  .03, .10, .25],
  netCast:[-.09, -.21,  .08, -.12, -.16,  .08, .11, .38],
};
strokes.cutR2 = strokes.cutR;
strokes.hook2 = strokes.hook;
strokes.edge = strokes.bash;
strokes.thrust2 = strokes.thrust;
strokes.low2 = strokes.low;
const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x*x*(3-2*x);
export function accent(m, L, C, add) {
  const a = m.act, s = strokes[a.name];
  if (!s || !a.hit || !a.ready) return;
  const t = m.t, hit = a.hit, ready = a.ready;
  const pole = m.kind === 'retiarius' || m.kind === 'hoplomachus';
  const power = pole ? .70 : m.kind === 'thraex' ? 1.09 : 1;
  // The hips start unwinding while the elbow is still gathering.
  // Leave the contact interval entirely to the original strike. On
  // a miss, the arm travels on after the trunk has started to brake.
  const finish = hit-.06, span = Math.max(.05,finish-ready);
  const coil = smooth(t/ready);
  const trunk = smooth((finish-t)/(span*1.3));
  const lead = smooth((finish-t)/span);
  const hand = smooth((finish-t)/(span*.77));
  const recovery = Math.min(s[7], a.clip.time-hit);
  const u = (t-hit)/Math.max(.01,recovery);
  const carry = peak => smooth(u/peak)*smooth((1-u)/(1-peak));
  const follow = m.struck ? (m.checkBlade ? .58 : .19) : -.69;
  const body = power*(coil*lead + carry(.35)*follow);
  const hips = power*(coil*trunk + carry(.26)*follow);
  const arm = power*(coil*hand + carry(.50)*(m.checkBlade ? .80 : follow));
  // The sword shoulder winds back first. The elbow remains folded
  // as the ribs unwind, then opens into the recorded hit. Separate
  // the braking of the torso and the arm on a missed swing.
  const slash = s===strokes.cutR || s===strokes.cutL;
  const overhead = s===strokes.cutD, point = s===strokes.thrust;
  if (!pole && (slash || overhead || point)) {
    const load = smooth(t/(ready*.81));
    const drive = smooth((t-ready*.82)/(finish-ready*.82));
    const gather = load*(1-drive);
    const lag = 4*drive*(1-drive);
    const release = m.struck || m.checkBlade ? 0 : carry(.57);
    const sweep = s===strokes.cutL ? -1 : 1;
    const wind = power*(gather-.55*release);
    const twist = (slash ? -.125 : -.062)*sweep*wind;
    const lift = (overhead ? -.115 : point ? .045 : -.04)*wind;
    for (let i=1;i<=3;i++) add(L,i*4,lift*.22,twist*.31,0);
    add(L,C.neck_01*4,-lift*.6,-twist*.82,0);
    add(L,C.clavicle_r*4,lift,twist*.78+.068*lag,0);
    add(L,C.upperarm_r*4,lift*.55,twist*.54,sweep*.058*gather);
    add(L,C.lowerarm_r*4,0,(point ? .13 : .19)*gather+.115*lag-.055*release,0);
  }
  if (overhead) {
    // Lift from the collar, then unwind the ribs before the forearm.
    // Local X runs along the arm. Keep most rotation in the forearm
    // and reserve a small deviation for the hand and its attached grip.
    const two = m.kind==='retiarius';
    const scale = two ? .56 : pole ? .72 : m.kind==='thraex' ? 1.12 : 1;
    const raised = smooth(t/(ready*.94));
    const drop = smooth((t-ready*.85)/Math.max(.05,finish-ready*.85));
    const loaded = raised*(1-drop);
    const snap = 4*drop*(1-drop);
    const free = m.struck || m.checkBlade ? 0 : carry(.48);
    const wind = scale*(loaded-.48*free);
    const roll = scale*(.28*loaded+.12*snap-.18*free);
    add(L,C.clavicle_r*4,-.085*wind,-.09*wind,.07*wind);
    add(L,C.upperarm_r*4,.08*wind,.095*wind,-.19*wind);
    add(L,C.lowerarm_r*4,roll,.09*wind,-.055*wind);
    add(L,C.hand_r*4,.28*roll,.06*wind,.10*wind);
  }
  if (!body && !arm) return;
  const pitch = s[0]*body, yaw = s[1]*body, roll = s[2]*body;
  add(L,0,s[0]*hips*.15,s[1]*hips*.32,s[2]*hips*.12);
  for (let i=1;i<=3;i++) add(L,i*4,pitch*.30,yaw*.27,roll*.31);
  add(L,C.neck_01*4,-pitch*.73,-yaw*.82,-roll*.75);
  add(L,C.clavicle_r*4,s[3]*arm*.36,s[4]*arm*.42,s[5]*arm*.4);
  add(L,C.upperarm_r*4,s[3]*arm*.64,s[4]*arm*.58,s[5]*arm*.6);
  add(L,C.lowerarm_r*4,0,s[6]*arm,0);
  // A bash leads with the shield shoulder. The sword arm stays tucked.
  if (s===strokes.bash) {
    add(L,C.clavicle_l*4,-.055*body,.09*body,.03*body);
    add(L,C.upperarm_l*4,.08*arm,.065*arm,0);
  }
}
