// The trident turns between two hands. Positions of the point and the
// rear grip in metres, right, up and forward. Keep both hands on the same
// shaft and let the combat pose take over at contact.
const lines = {
  cutR:   [[ .81, .27,1.0, .30,-.40,-.22], [-.72,-.34,1.13, .33,-.32,-.19]],
  cutL:   [[-.90, .22,.97, .35,-.31,-.18], [ .64,-.29,1.17, .36,-.39,-.22]],
  cutD:   [[ -.10, .57,1.08, .27,-.28,-.18], [-.21,-.46,1.21, .29,-.30,-.04]],
  thrust: [[-.24,-.04,.91,  .37,-.40,-.38], [-.09,-.20,1.34, .18,-.31,-.02]],
  low:    [[-.21,-.34,.91,  .36,-.48,-.38], [-.11,-.49,1.32, .19,-.37,-.02]],
  hook:   [[ .64, .02,.98,  .28,-.35,-.28], [-.64,-.18, .98, .35,-.29,-.20]],
};
lines.thrust2 = lines.thrust;
lines.low2 = lines.low;
const parry = [-.78,.44,.78, .43,-.29,-.14];
const ease = t => t<=0 ? 0 : t>=1 ? 1 : t*t*(3-2*t);
export function forkWind(m, me, p, r, place, point, rear, offsets, dt, carry) {
  const a = m.act, path = lines[a?.name];
  const halt = me?.halt;
  const checked = path && halt && halt.what!=='stab' && me.move===a;
  let goal, weight;
  if (!a && lines[me?.order?.guardLine]) {
    goal = lines[me.order.guardLine][0];
    weight = .43;
  } else if (a?.name==='parry') {
    goal = parry;
    weight = me?.cover ?? ease(m.t/.17);
  } else if (checked) {
    // Let the collision pose carry both grips as the clip backs away.
    weight = 0;
  } else if (path && a.ready && a.hit) {
    const top = me?.top || a.ready, t = m.t-a.hit;
    if (t<=0) {
      goal = path[0];
      weight = ease(m.t/top)*(1-ease((m.t-top)/(a.hit-top)));
    } else {
      goal = path[1];
      weight = m.struck ? .36*ease(t/.18)*(1-ease((t-.15)/.17))
        : ease(t/.135)*(1-ease((t-.19)/.21));
    }
  }
  // Fade the offsets even if a parry ends abruptly or changes into a jab.
  // P and R must not jump to the guard before the two hands have let go.
  const blend = 1-Math.exp(-dt*(a && goal ? 35 : 15));
  const kick = checked ? Math.sin(Math.PI*ease((halt.t-halt.hold)/.18))*(me.impact?.force ?? 1) : 0;
  const glance = checked && halt.what==='metal';
  for (let i=0; i<6; i++) {
    const rest = i<3 ? point[i] : rear[i-3];
    let delta = goal ? (goal[i]-rest)*weight : 0;
    // Lever the point about the forward grip. Start the rear hand
    // inward while the tines are still high, then settle both together.
    if (path===lines.cutD && !checked && goal===path[0]) {
      const top=me?.top || a.ready;
      const u=ease((m.t-top)/Math.max(.01,a.hit-top));
      const lever=4*u*(1-u);
      if (i===1) delta+=.16*lever;
      if (i===3) delta-=.10*lever;
      if (i===4) delta+=.09*lever;
    }
    if (kick && i%3===2) delta -= (glance ? .045 : .13)*kick;
    if (kick && glance && i===0) delta += (me.line==='cutR' ? -.19 : .19)*kick;
    offsets[i] += (delta-offsets[i])*blend;
  }
  // With the rear hand close to the hip a small pull there makes a
  // longer arc at the point. Both hands are still solved on one shaft.
  const free = !carry || checked ? 0 : !a ? 1 :
    path && a.hit ? 1-ease((m.t-(me?.top || a.ready))/(a.hit-(me?.top || a.ready))) : 0;
  const side = free*(carry?.side || 0);
  const lift = free*(carry ? .065*carry.lift-.1*carry.tired+.016*carry.heave+.018*carry.shake : 0);
  place(p, point[0]+offsets[0]+.105*side, point[1]+offsets[1]+lift, point[2]+offsets[2]);
  place(r, rear[0]+offsets[3]-.028*side, rear[1]+offsets[4]+.3*lift, rear[2]+offsets[5]);
}
