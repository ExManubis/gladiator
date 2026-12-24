// The neck absorbs most of a step. Keep this final adjustment separate
// from the eye used to aim and from the spring tracking the whole body.
// Distances in metres, angles in radians.
import { clamp } from '../arena_man.js';
const follow = (a,b,rate,dt) => a+(b-a)*(1-Math.exp(-rate*dt));

export class HeadMotion {
  constructor() {
    this.planted = [true,true];
    this.reset();
  }
  reset() {
    this.step = this.bank = this.bob = this.sway = 0;
    this.just = 1;
    this.speed = this.effort = this.lift = 0;
    this.roll = this.pitch = this.x = this.y = 0;
    this.planted.fill(true);
  }
  update(m,me,dt,side,up,quiet) {
    const speed = this.speed = follow(this.speed,clamp(Math.hypot(m.vx,m.vz)/1.7),10,dt);
    const effort = this.effort = follow(this.effort,clamp((59-(me?.breath ?? 100))/54),4,dt);
    this.just += dt;
    for (let i=0;i<2;i++) {
      const on = m.feet?.[i]?.on ?? true;
      if (!quiet && on && !this.planted[i] && this.just>.105 && speed>.09) {
        this.just=0;
        this.step=(.2+.8*speed)*(me?.state==='drive' ? 1.24 : 1);
        this.bank=i ? 1 : -1;
      }
      this.planted[i]=on;
    }
    const t=this.just;
    const k=quiet ? 0 : this.step*Math.exp(-t*18)*Math.sin(t*29);
    const still = quiet ? 1.27 : 1;
    // Remove the fast part of the actual head excursion, especially on
    // the planted side. A crouch or a change of height still gets through.
    this.sway = follow(this.sway,clamp(-side,-.045,.045)*speed*.32*still,13,dt);
    this.bob = follow(this.bob,clamp(-up,-.045,.045)*speed*.28*still,16,dt);
    const breath = quiet ? 0 : Math.sin((m.breath || 0)-.16);
    this.lift = follow(this.lift,breath*(.0018+.004*effort),14,dt);
    this.x=this.sway+.0035*this.bank*k;
    this.y=this.bob-.011*k+this.lift;
    this.roll=.0047*this.bank*k;
    this.pitch=-.0025*k+.26*this.lift;
  }
}
