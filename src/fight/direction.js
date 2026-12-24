// Directions name the side the attack starts on. Unlike a flick, a guard
// survives pauses and button releases. Only deliberate travel changes it.
const side = {right:'cutR', left:'cutL', up:'cutD', down:'cutU'};
const opposite = {cutR:'cutL', cutL:'cutR', cutD:'cutU', cutU:'cutD'};

export class Direction {
  locked = true;
  line = 'cutR';
  height = 0;
  x = 0;
  y = 0;
  last = -Infinity;

  clear() { this.x = this.y = 0; this.last = -Infinity; }
  follow(line, can) {
    if (can(opposite[line])) this.line = opposite[line];
    else if (line === 'cutD' && can('cutR')) this.line = 'cutR';
    this.clear();
  }
  move(x, y, now, can) {
    if (now-this.last > .105) this.clear();
    if (!x && !y) return;
    this.last = now;
    if (x*this.x + y*this.y < 0) this.x = this.y = 0;
    this.x += x;
    this.y += y;
    const ax = Math.abs(this.x), ay = Math.abs(this.y);
    // About 15 mouse counts at default sensitivity. Keep the current
    // axis in the diagonal band so an angled movement won't chatter.
    if (Math.max(ax,ay) < .031) return;
    const horizontal = ax > ay*1.18 || (ax*1.18 >= ay && /[RL]$/.test(this.line));
    const choice = horizontal ? (this.x>0?'right':'left') : (this.y>0?'down':'up');
    if (can(side[choice])) this.line = side[choice];
    this.x = this.y = 0;
  }
  look(dt, view, gap, pitch, arrows) {
    this.height = Math.min(.60,Math.max(-.7,this.height-arrows*dt));
    const follow = 1-Math.exp(-dt*13);
    view.yaw += Math.max(-5*dt, Math.min(5*dt,gap*follow));
    const target = Math.min(.8, Math.max(-1,pitch+this.height));
    view.pitch += (target-view.pitch)*follow;
  }
}
