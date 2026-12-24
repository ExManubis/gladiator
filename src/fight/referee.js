// The gaze target is in world space. Keep the two officials' attention
// independent of the random stream that decides the course of the bout.
export class RefereeGaze {
  constructor(second) {
    this.second = second;
    this.point = null;
  }

  update(bout, dt, official, instruction) {
    const [a,b] = bout.fighters;
    const mx = (a.man.x + b.man.x) / 2, mz = (a.man.z + b.man.z) / 2;
    const ground = (a.man.y + b.man.y) / 2;
    const hit = bout.lastContact;
    const age = hit ? bout.t - hit.time : Infinity;
    let x = mx, y = ground + 1.33, z = mz, speed = 9;
    if (instruction) {
      // The speaker or a scored exchange takes precedence over a new cut.
      x = instruction.x;
      z = instruction.z;
      y = instruction.head?.[1] ?? y;
      speed = 14;
    } else if (hit && age < hit.hold) {
      const after = Math.max(0, Math.min(1, (age - .16) * 4.5));
      const target = hit.man;
      x = hit.at[0] + (target.x - hit.at[0]) * after;
      z = hit.at[2] + (target.z - hit.at[2]) * after;
      y = hit.at[1] + (target.head[1] - hit.at[1]) * after;
      speed = this.second ? 13 : 17;
    } else {
      const first = this.second ? b : a, other = this.second ? a : b;
      const active = first.state === 'drive' ? first : other.state === 'drive' ? other :
        first.attacking ? first : other.attacking ? other : null;
      if (active) {
        const grip = active.man.mid;
        const reach = active.state === 'drive' ? .26 : .08;
        x = grip[0] + (active.man.tip[0] - grip[0]) * reach;
        y = grip[1] + (active.man.tip[1] - grip[1]) * reach;
        z = grip[2] + (active.man.tip[2] - grip[2]) * reach;
        speed = 12;
      } else {
        // During a lull, check one guard, hold, then glance at the other.
        const side = Math.tanh(3 * Math.sin(bout.fought * (this.second ? 1.92 : 2.37) + this.second * 2.8));
        x += .23 * side * (a.man.x - b.man.x);
        z += .23 * side * (a.man.z - b.man.z);
        y += .12 * Math.abs(side);
      }
    }
    const p = this.point ??= [mx,ground + 1.33,mz];
    const blend = 1 - Math.exp(-dt * speed);
    p[0] += (x - p[0]) * blend;
    p[1] += (Math.max(ground + .39,Math.min(ground + 2.02,y)) - p[1]) * blend;
    p[2] += (z - p[2]) * blend;
    official.watch(...p);
  }
}
