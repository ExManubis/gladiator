// Small, delayed movements in the player's guard. Work in eye space so
// looking around has a little mass without ever filtering the aiming ray.
import { clamp, ease, wrap } from '../arena_man.js';

const approach = (a,b,rate,dt) => a+(b-a)*(1-Math.exp(-rate*dt));
const bound = x => clamp(x,-1,1);

export class WeaponWeight {
  constructor() {
    this.pose = new Float64Array(11);
    this.reset();
  }
  reset() {
    this.yaw = this.pitch = this.roll = undefined;
    this.side = this.lift = this.drag = this.curl = 0;
    this.tired = this.tension = this.phase = this.heave = this.shake = 0;
  }
  update(me,dt,yaw,pitch) {
    if (!me) return;
    const time = Math.max(.001,dt);
    const x = wrap(yaw-(this.yaw ?? yaw)), y = pitch-(this.pitch ?? pitch);
    this.yaw = yaw;
    this.pitch = pitch;
    // Let the sword continue for a moment when the player stops turning.
    // The travel and its release use different clocks. Ignore teleports.
    const turn = Math.abs(x)<.65 ? bound(x/(time*3.1)) : 0;
    const nod = Math.abs(y)<.48 ? bound(-y/(time*2.6)) : 0;
    this.side = approach(this.side,turn,Math.abs(turn)>.05 ? 22 : 10,dt);
    this.lift = approach(this.lift,nod,Math.abs(nod)>.05 ? 22 : 10,dt);
    const fatigue = ease((58-(me.breath ?? 100))/51);
    this.tired = approach(this.tired,fatigue,3.8,dt);
    const load = me.state==='hold' ? ease(me.t/.44) : 0;
    this.tension = approach(this.tension,load,load ? 9 : 19,dt);
    const t = this.phase += dt;
    // One slow heave of the chest, with much smaller corrections in a
    // loaded forearm. The elbow sinks before the hand when out of breath.
    this.heave = Math.sin(me.man.breath || 0);
    this.shake = (this.tension*(.34+.66*this.tired) + .13*this.tired) *
      (.62*Math.sin(34*t) + .38*Math.sin(49*t+.7));
  }
  arm(stroke,me,dt) {
    const p = this.pose;
    p.set(stroke.pose);
    // Track the twist of the haft separately from the wrist position.
    // Let it trail through a change of guard, then catch the hand on
    // the drive. The bound also covers the two opposite rising cuts.
    const roll = p[9], delta = roll-(this.roll ?? roll);
    this.roll = roll;
    if (dt>0) {
      const speed = bound(delta/(dt*540));
      this.drag = approach(this.drag,speed,25,dt);
      this.curl = approach(this.curl,this.drag,19,dt);
    }
    const slack = (1-stroke.contact)*(1-.68*(me?.cover || 0));
    const free = slack*(me?.attacking || me?.state==='back' ? .35 : 1);
    const {side,lift,heave,tired,tension,shake} = this;
    const breathe = heave*(.48+1.6*tired);
    p[0] += free*(4.6*side + .52*shake);
    p[1] += free*(3.6*lift - 6.7*tired + breathe) + slack*(.76*shake-.9*tension);
    p[2] += free*(.6*breathe - 2*tired) + slack*.5*shake;
    p[3] += free*1.1*side;
    p[4] += free*(.5*breathe - 2.4*tired) + slack*1.8*tension;
    p[5] -= slack*1.4*tension;
    p[6] += free*2.3*side + slack*(1.9*tension + .72*shake);
    p[7] += free*(1.9*lift - 8.3*tired + .84*breathe) - slack*1.5*tension;
    p[8] -= slack*(1.6*tension + .58*shake);
    p[9] += free*(10*side + 4*tired) + slack*(2.5*shake - 11*this.curl);
    p[10] += free*(5*lift + 4.5*tired) + slack*(1.3*shake - 2.8*tension);
    return p;
  }
}
