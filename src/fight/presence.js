// Small movements between the recorded actions, in the defender's frame.
// The bout owns contact, balance and all foot plants. Read those results
// once per picture. Never move a target or predict an uncommitted attack.
import { clamp, ease } from '../arena_man.js';

const approach = (a,b,rate,dt) => a+(b-a)*(1-Math.exp(-rate*dt));
const pulse = (t,peak,end) => ease(t/peak)*(1-ease((t-peak)/(end-peak)));
const groups = ['waist','chest','head','sword','elbow','wrist','board'];

// Closest point of one moving section of the blade to the face. Keep the
// signed offset in the defender's frame, including a pass over the brow.
function pass(p, a, b, head, yaw) {
  const x = a[0]-head[0], y = a[1]-head[1]-.035, z = a[2]-head[2];
  const u = b[0]-a[0], v = b[1]-a[1], w = b[2]-a[2];
  const t = clamp(-(x*u+y*v+z*w)/(u*u+v*v+w*w || 1));
  const X = x+t*u, Y = y+t*v, Z = z+t*w, d = X*X+Y*Y+Z*Z;
  if (d>=p.d || X*Math.sin(yaw)+Z*Math.cos(yaw)<-.09) return;
  p.d = d;
  p.side = clamp((X*Math.cos(yaw)-Z*Math.sin(yaw))/.19,-1,1);
  p.high = clamp(Y/.2);
}

export class Presence {
  constructor(fighter) {
    this.f = fighter;
    this.t = this.ready = this.guard = this.load = this.turn = 0;
    this.shift = this.test = this.fatigue = this.shield = 0;
    this.pass = {d:1,side:0,high:0};
    this.startle = this.hit = this.collapse = null;
    this.p = { waist:[0,0,0], chest:[0,0,0], head:[0,0,0],
      sword:[0,0,0], elbow:[0,0,0], wrist:[0,0,0], board:[0,0,0], blink:0 };
  }
  hear(kind,who,d) {
    const f = this.f;
    if (who===f.foe) {
      if (kind==='drive') this.pass.d = 1;
      if (kind==='miss' && this.pass.d<.43*.43 && !f.gaveUp) {
        const {side,high} = this.pass;
        this.startle = {t:0,side,high,k:ease((.43-Math.sqrt(this.pass.d))/.21)};
      }
    } else if (who===f) {
      if (kind==='blow' && d.death) this.collapse = {t:0,side:f.lastHit?.side || 1};
      if (kind==='fall' && this.collapse) { this.collapse = null; this.dead = true; }
      if (d.same || !['wound','armour','block','parry','shove'].includes(kind)) return;
      const m = f.man, v = d.dir, yaw = m.yaw;
      const x = v ? (v[0]*Math.cos(yaw)-v[2]*Math.sin(yaw))/(Math.hypot(...v)||1) : 0;
      const guarded = kind==='block' || kind==='parry';
      const side = Math.abs(x)>.15 ? x : (guarded ? f.guardHit : f.lastHit)?.side || 0;
      const knock = d.what==='head' ? .84 : .54;
      const k = clamp(d.k ?? 1,.3,1.35)*(d.cut==='graze' ? .26 : d.knock ? knock : 1);
      // In a quick return, start the next reaction in the previous
      // recoil, even if it is still twisting him the other way.
      if (this.hit || this.startle) {
        this.handoff ??= new Float32Array(groups.length*3);
        let i=0;
        for (const key of groups) for (const v of this.p[key]) this.handoff[i++]=v;
        this.mix = 1;
      }
      this.hit = {kind,part:d.blade ? 'shaft' : d.what || '',t:0,side,k};
      this.startle = null;
    }
  }
  update(dt,fighting) {
    const f = this.f, m = f.man, other = f.foe, p = this.p;
    const {waist,chest,head,sword,elbow,wrist,board} = p;
    const alive = fighting && !f.gaveUp;
    this.ready = approach(this.ready,+alive,alive ? 6 : 13,dt);
    this.t += dt;
    if (this.ready<.001 && !this.collapse && !this.hit) return null;
    const run = this.ready, cover = f.cover || 0;
    const distance = f.far(), moving = clamp(Math.hypot(m.vx,m.vz)/1.6);
    const tired = this.fatigue = approach(this.fatigue,ease((54-f.breath)/50),4,dt);
    const pressure = other?.attacking && distance<2.6 ? 1 : 0;
    const blade = other?.blade;
    if (alive && other?.state==='drive' && !other.landed && blade?.speed>1.3 && distance<2.8) {
      for (let i=0;i<blade.now.length;i++) pass(this.pass,blade.was[i],blade.now[i],m.head,m.yaw);
    }
    const free = alive && f.state==='free' && f.reel<=0 && !f.caught && !m.act;
    const idle = this.guard = approach(this.guard,free ? 1-cover*.91 : 0,free ? 6 : 24,dt);
    const t = this.t, step = m.feet?.[0]?.on===false ? -1 : m.feet?.[1]?.on===false ? 1 : 0;
    const shift = this.shift = approach(this.shift,step || Math.sin(t*2.7+.51*Math.sin(2*t)),7,dt);
    const sway = shift*idle, breath = Math.sin(m.breath || 0)*idle;
    // Test the distance with the weapon shoulder during a lull. The
    // closing step comes from the actual feet, not an offset to the root.
    const between = ease((distance-1.22)/.46)*(1-ease((distance-2.7)/1.1));
    const check = ease((Math.sin(t*3.3+.8*Math.sin(t*1.3))-.34)/.66);
    const test = this.test = approach(this.test,free && !pressure ?
      check*between*(1-.65*moving)*(1-.55*tired) : 0,12,dt);
    const wound = f.wounds;
    const gut = clamp((wound.belly || 0)*1.6+(wound.chest || 0)*.62)*idle;
    const sore = clamp((wound.armR || 0)+(wound.handR || 0))*idle;
    const left = clamp((wound.armL || 0)+(wound.handL || 0))*idle;
    const limp = clamp((wound.thighL || 0)+(wound.shinL || 0)-
      (wound.thighR || 0)-(wound.shinR || 0),-1,1)*idle;
    // Read a committed draw. An arm already coming forward must rejoin
    // its original path before the earliest possible contact.
    const drawing = f.state==='draw' || f.state==='hold';
    const loaded = drawing && f.top ? ease(m.t/f.top) : 0;
    const load = this.load = approach(this.load,loaded,loaded ? 22 : 29,dt);
    const wind = load*run;
    const line = f.line, across = line==='cutL' ? 1 : -1;
    const high = line==='cutD', low = line==='cutU' || line==='low';
    const coil = this.turn = approach(this.turn,across*loaded,loaded ? 20 : 26,dt);
    const twist = coil*run;
    // Only brace if he is actually bringing up his guard. A feint or
    // an attack out of reach should not telegraph an imaginary block.
    const prepare = pressure && (f.order.cover || cover>.3) && !f.knock && !f.attacking;
    const brace = this.shield = approach(this.shield,prepare ? cover : 0,prepare ? 18 : 24,dt);
    const highGuard = other?.line==='cutD' ? 1 : other?.line==='cutU' ? -.4 : .4;
    waist[0] = 1.1*breath + 3.6*test + 2*tired*idle + 4.2*gut;
    waist[1] = 2.2*sway + 3.8*test + 2*twist;
    waist[2] = 2.6*sway + 3.8*limp;
    chest[0] = .9*breath + 2.1*test + 2.8*gut + (low ? 5 : high ? -6 : -2)*wind + 3*brace;
    chest[1] = 2.3*sway + 2.7*test + 5.2*twist - 3.4*brace + 4*(left-sore);
    chest[2] = .8*sway - 2*twist + 1.7*limp;
    head[0] = -.72*(waist[0]+chest[0]) + 3.7*brace + 2.8*wind;
    head[1] = -.84*(waist[1]+chest[1]);
    head[2] = -.65*(waist[2]+chest[2]);
    sword[0] = 2.6*sway - 8.5*test + 10*sore + (low ? 8 : high ? -12 : -6)*wind;
    sword[1] = -2.5*sway + 5*test + 6*sore + 8*twist;
    sword[2] = -2.6*test - 4.5*wind;
    elbow[0] = -2.2*breath + 4.7*test - 5.4*sore - (high ? 5 : 2)*wind;
    elbow[1] = -1.8*sway - 5*twist;
    elbow[2] = -3*wind;
    wrist[0] = 3.6*sway + 4.8*test + 2*breath;
    wrist[1] = -3.1*test + 4.6*twist;
    wrist[2] = 3.2*sway - 6.2*twist;
    board[0] = -1.8*breath + 4.2*gut + 6*left - (6+5*highGuard)*brace + 2.8*wind;
    board[1] = 1.8*sway + 3*test - 7*sore - 3.5*brace - 4*twist;
    board[2] = -2.7*sway - 3.8*gut + 4.8*brace;
    p.blink = 0;
    this.react(p,dt);
    if (this.mix) {
      this.mix = Math.max(0,this.mix-dt/.064);
      let i=0;
      const keep = ease(this.mix);
      for (const key of groups) for (let j=0;j<3;j++)
        p[key][j] += (this.handoff[i++]-p[key][j])*keep;
    }
    // At striking distance the visible weapon must agree with the
    // swept edge used for contact. Also clear any lingering stagger.
    if (f.state==='drive' || (f.state==='back' && f.t<.09)) {
      const fraction = f.state==='back' ? ease(f.t/.09)
        : Math.min(1-ease(f.t/.091),ease(((f.toward ?? .21)-.069)/.085));
      for (const key of groups) for (let j=0;j<3;j++) p[key][j] *= fraction;
    }
    return p;
  }
  react(p,dt) {
    const {waist,chest,head,sword,elbow,wrist,board} = p;
    const a = this.startle;
    if (a) {
      const t = a.t += dt, k = a.k*pulse(t,.089,.37)*this.ready;
      head[0] += (-9+21*a.high)*k;
      head[1] -= 18*a.side*k;
      head[2] += 9*a.side*k;
      chest[0] += (a.high*8-5)*k;
      chest[2] += 6*a.side*k;
      board[0] -= 7*k;
      p.blink = pulse(t,.045,.18)*a.k;
      if (t>=.37) this.startle = null;
    }
    const hit = this.hit;
    if (hit) {
      const {kind,side,part} = hit;
      const guard = kind==='block' || kind==='parry', leg = /^(thigh|shin)/.test(part);
      const t = hit.t += dt, k = hit.k*(kind==='parry' ? .51 : guard ? .73 : 1);
      const jolt = k*pulse(t,.068,.25), swing = k*pulse(t,.18,.45);
      const catchStep = k*pulse(t,.27,.62), back = k*pulse(t,.48,.75);
      const crown = part==='head' || part==='neck';
      const fold = part==='belly' || leg;
      // The hit turns the head, the shoulders follow. On the way back,
      // the eyes seek the other man while the back is still unwinding.
      head[0] += (crown ? -16 : fold ? 5 : -5)*jolt + 8*swing - 4*back;
      head[1] += side*((crown ? 19 : 6)*jolt - 10*catchStep);
      head[2] -= side*(crown ? 11 : 4)*jolt;
      chest[0] += (fold ? 10 : -7)*swing + (fold ? -3 : 4)*back;
      chest[1] += side*(12*swing-4*back);
      waist[0] += (leg ? 6 : 3)*catchStep;
      waist[2] += leg ? (/L$/.test(part) ? 8 : -8)*catchStep : -7*side*catchStep;
      sword[0] += (guard ? -3 : 7)*catchStep;
      sword[1] -= (guard ? 3 : 7)*swing;
      elbow[0] -= 6*jolt;
      wrist[1] += 9*side*jolt;
      if (part==='shaft') {
        sword[1] += side*13*jolt;
        elbow[0] -= 16*swing;
        wrist[1] += side*11*jolt;
      } else {
        board[0] += (guard ? 8 : -8)*jolt + (guard ? -6 : 8)*catchStep;
        board[1] += (guard ? 13*side : 8)*swing;
        board[2] -= 9*side*jolt;
      }
      p.blink = Math.max(p.blink,Math.min(1,1.3*jolt));
      if (t>=.75) this.hit = null;
    }
    if (this.collapse) {
      const t = this.collapse.t += dt, side = this.collapse.side;
      // The blade pins him until the fall clip takes his weight. Let
      // tension go in the hands first, the chin follows the chest.
      const stiff = pulse(t,.066,.25), loose = pulse(t,.39,.86);
      head[0] += -9*stiff + 14*pulse(t,.48,.89);
      head[2] += side*10*loose;
      chest[0] += -3*stiff + 5*loose;
      elbow[0] += 12*loose;
      wrist[0] += 13*pulse(t,.26,.74);
      board[0] += 6*loose;
      p.blink = ease(t/.12);
      if (t>.89) { this.dead = true; this.collapse = null; }
    }
  }
}
