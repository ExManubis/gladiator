import { clamp, ease, wrap } from '../arena_man.js';
import { LIFT, LAND, REST, CRACK, OPENED, timber } from './beam.js';

export const OPENING = [.82, -.2]; // S  radians left and up from the way out: the first picture is the man at the whetstone, with the other fighter beside it
const phase = (x, a, b) => ease((x-a)/(b-a));
const pulse = (x, a, b, c) => phase(x,a,b)*(1-phase(x,b,c));

// Look targets are world positions. Blend directions, not distances: a
// nearby hand should not lose framing to the far stands during a dissolve.
export function direct(I, parts, dt) {
  const { S, a, b, input, view, bout } = I, { t, beat, eye } = S;
  const walking = beat === 'walk' || beat === 'sand';
  const fitting = beat === 'helmet';
  const weight = phase(input.idle, fitting ? .48 : 1.35, fitting ? 1 : 2.15);
  // Ease into a tighter field while the carriers take the load.
  // Relax it as the doors part. Manual look releases the framing.
  const gate = beat === 'call' && !S.short;
  const focus = gate ? phase(t,0,2.4)*(1-phase(t,CRACK+1.1,OPENED+.2)) : 0;
  const exchange = beat === 'wait' ? phase(t,1.3,3.55)*(1-phase(t,4.6,6.45)) : 0;
  const opening = beat === 'dark' ? 1 : beat === 'wait' ? 1-phase(t,.5,2.6) : 0;
  const narrow = Math.min(1,view.camera.aspect/1.35);
  const lens = weight*narrow*(focus*.17+exchange*.16+opening*.2);
  view.entranceFocus = (view.entranceFocus ?? 0)
    + (lens-(view.entranceFocus ?? 0))*(1-Math.exp(-dt*5));
  if (!weight || (walking && !I.auto && (I.me.order.forward || I.me.order.right))) {
    I.pan = I.tilt = 0;
    return;
  }
  let yaw = Math.PI/2, pitch = -.035;
  function see(x,y,z,k=1) {
    const dx = eye.x-x, dz = eye.z-z, d = Math.hypot(dx,dz);
    if (k <= 0 || d < .13) return;
    yaw += wrap(Math.atan2(dx,dz)-yaw)*k;
    pitch += (clamp(Math.atan2(y-eye.y,d),-.51,.32)-pitch)*k;
  }
  const porter = parts.men?.men?.find(h => h.name === 'bring')?.m;
  if (beat === 'dark' || beat === 'wait') {
    // Hands and steel first, then the face above them.
    const up = beat === 'wait' ? phase(t,.1,1.9) : 0;
    see(52,.98+.42*up,1.42-.25*up,opening);
  }
  if (beat === 'wait') {
    // Catch the glance before the reply. Leave time to turn back for the fitting.
    see(b.head[0]-.23,b.head[1]-.08,b.head[2],phase(t,2.25,3.55)*(1-phase(t,4.92,6.36)));
    if (porter) {
      see(...porter.head,phase(t,5.75,7.38));
      const hands = parts.men.hands;
      if (hands && parts.men.holding) {
        see((hands[0][0]+hands[1][0])*.5,(hands[0][1]+hands[1][1])*.5,
          (hands[0][2]+hands[1][2])*.5,.38*pulse(t,6.2,7.35,8));
      }
    }
  } else if (fitting) {
    if (porter) see(...porter.head,1-phase(t,.2,1.1));
    const helm = parts.helm;
    if (helm?.at && helm.gaze) see(helm.at.x,helm.at.y,helm.at.z,helm.gaze*.8);
    pitch -= .075*pulse(t,3.08,4.12,5.46);
  } else if (beat === 'call' && !S.short) {
    const bar = timber(t);
    // Lead the turn slightly and follow the outside man back to his door.
    const action = timber(t+.26), back = phase(t,REST+.22,CRACK-.25);
    see(action.x,bar.y+.07,action.z*.90,1-back);
    see(44.37,1.42,.42,back); // a little to his side, so that he stands against the light
  } else if (walking) {
    const ref = bout.refs[0].m;
    // Keep the rival on the left third as the lanes separate.
    // Aim along the tunnel even after passing the old fixed look point.
    see(a.x-14,eye.y-.48,0);
    const reveal = phase(a.x,44,38)*(1-phase(a.x,35,27));
    see(-26,18,3,reveal);
    see(ref.x,ref.head[1],ref.z,phase(a.x,34,24));
    const company = phase(a.x-b.x,.2,1.45)*(1-phase(a.x,28,20));
    const bearing = wrap(Math.atan2(eye.x-b.x,eye.z-b.z)-yaw);
    yaw += clamp(bearing-.32,0,.24)*company;
    pitch -= company*(.072+.035*reveal);
    const named = S.secondAt != null ? pulse(t,S.secondAt-.85,S.secondAt+.75,S.secondAt+3.1) : 0;
    see(b.head[0], b.head[1]-.1, b.head[2], Math.max(.84*named,phase(a.x,6,-3)));
  }
  const rate = fitting ? 5.2 : 3.65, top = walking ? .55 : 1.08;
  const blend = 1-Math.exp(-dt*9);
  I.pan = (I.pan || 0)*(1-blend)+blend*clamp(wrap(yaw-view.yaw)*rate,-top,top);
  I.tilt = (I.tilt || 0)*(1-blend)+blend*clamp((pitch-view.pitch)*rate,-.67,.67);
  view.yaw = wrap(view.yaw+I.pan*weight*dt);
  view.pitch += I.tilt*weight*dt;
}

// The expression rig follows these impulses with its own attack and release.
export function acting(S, parts) {
  const { beat, t, profile } = S, foe = S.foe.man;
  const call = beat === 'call', wait = beat === 'wait';
  const glare = call ? phase(S.gate,.06,.65) : beat === 'walk' ? 1-phase(t,1.5,4) : 0;
  const look = wait ? phase(t,2.8,3.5)*(1-phase(t,4.8,5.55)) : 0;
  // Air comes in from the sand. The surge passes the crew first and
  // dissipates as each body clears the arch.
  const wind = m => phase(S.gate,.04,.62)*phase(m.x,38,43)*(1-phase(m.x,46,55))
    *(.72+.18*Math.sin(t*3.1-m.x*.85)+.1*Math.sin(t*6.4+m.z));
  S.me.man.ceremony = { wind: wind(S.me.man) };
  foe.ceremony = {
    wind: wind(foe),
    effort: look*(profile.aggressive ? .77 : profile.friend ? .04 : .34),
    eyes: .27*glare+.12*look, air:.23*profile.nerves,
    blink: wait ? pulse(t,2.95,3.02,3.17) : 0
  };
  for (const h of parts.men?.men ?? []) {
    if (h.gone) { delete h.m.ceremony; continue; }
    const carrier = h.name === 'north' || h.name === 'south';
    const u = t-(h.name === 'north' ? .1 : 0);
    const lift = call && carrier && !S.short ? pulse(u,LIFT-.5,LIFT+.18,2.92) : 0;
    const set = call && carrier && !S.short ? pulse(u,LAND-.65,LAND,REST+.39) : 0;
    const push = call && carrier ? pulse(S.gate,0,.24,.89) : 0;
    const fit = h.name === 'bring' && beat === 'helmet' ? pulse(t,1.2,3.4,4.9) : 0;
    const dressing = h.name === 'bring' && beat === 'helmet';
    const focus = dressing ? pulse(t,1.9,3.98,5.1) : 0;
    const blink = dressing ? Math.max(pulse(t,.73,.81,.97),pulse(t,4.76,4.84,5.02))
      : call && carrier ? pulse(u,LAND-.07,LAND+.03,LAND+.2) : 0;
    h.m.ceremony = { wind: wind(h.m), effort: Math.max(lift,.75*set,.88*push,.45*fit),
      lid: dressing ? .13*phase(t,.15,.65)*(1-phase(t,4.2,5)) + .07*focus : 0,
      eyes: glare*.22+.09*fit+.10*focus, air:.2*lift+.15*set+.09*fit, blink };
  }
}
