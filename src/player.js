// Walking. The body is an upright capsule that floats just above the ground, so stairs and seat rows
// are climbed smoothly while anything higher than STEP stops you.
import { Vector3, Box3, Line3, Ray, DoubleSide } from 'three';

export const EYE = 1.62, RADIUS = 0.28, STEP = 0.5, HEAD = 1.75;
const GRAVITY = 14, JUMP = 4.4;

export class Player {
  constructor(bvh) {
    this.bvh = bvh; this.pos = new Vector3(); this.vel = new Vector3(); this.grounded = false; this.eye = 0;
    this.seg = new Line3(); this.box = new Box3(); this.ray = new Ray(); this.t = new Vector3(); this.c = new Vector3(); this.fly = false;
  }
  place(x, y, z) { this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.eye = y; }

  // Highest floor under the feet within reach, or null.
  ground(reach) {
    let best = null;
    for (const [dx, dz] of [[0, 0], [0.16, 0], [-0.16, 0], [0, 0.16], [0, -0.16]]) {
      this.ray.origin.set(this.pos.x + dx, this.pos.y + STEP + 0.05, this.pos.z + dz); this.ray.direction.set(0, -1, 0);
      const h = this.bvh.raycastFirst(this.ray, DoubleSide, 0, STEP + 0.05 + reach);
      if (h && Math.abs(h.face.normal.y) > 0.5 && (best === null || h.point.y > best)) best = h.point.y;
    }
    return best;
  }
  // Push the capsule out of walls.
  collide() {
    const s = this.seg, p = this.pos;
    for (let i = 0; i < 3; i++) {
      s.start.set(p.x, p.y + STEP + RADIUS + 0.02, p.z); s.end.set(p.x, p.y + HEAD - RADIUS, p.z);
      this.box.makeEmpty().expandByPoint(s.start).expandByPoint(s.end); this.box.min.addScalar(-RADIUS); this.box.max.addScalar(RADIUS);
      let hit = false;
      this.bvh.shapecast({
        intersectsBounds: (b) => b.intersectsBox(this.box),
        intersectsTriangle: (tri) => {
          const d = tri.closestPointToSegment(s, this.t, this.c);
          if (d < RADIUS && d > 1e-6) {
            const push = this.c.sub(this.t).multiplyScalar((RADIUS - d) / d);
            if (!this.grounded || push.y < 0) { if (push.y < 0 && this.vel.y > 0) this.vel.y = 0; }
            push.y = 0; s.start.add(push); s.end.add(push); this.box.min.add(push); this.box.max.add(push); p.add(push); hit = true;
          }
        },
      });
      if (!hit) break;
    }
  }
  // wish: horizontal velocity in m/s
  update(dt, wish, jump = false) {
    dt = Math.min(dt, 0.1); const n = Math.max(1, Math.ceil((dt * Math.max(wish.length(), Math.abs(this.vel.y), 1)) / 0.12)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.pos.x += wish.x * h; this.pos.z += wish.z * h; this.collide();
      if (this.grounded && jump) { this.vel.y = JUMP; this.grounded = false; }
      if (this.grounded) {
        const g = this.ground(STEP + 0.05); if (g !== null) { this.pos.y = g; this.vel.y = 0; continue; } this.grounded = false;
      }
      this.vel.y -= GRAVITY * h; const dy = this.vel.y * h; this.pos.y += dy;
      if (this.vel.y <= 0) { const g = this.ground(Math.max(0.02, -dy)); if (g !== null && g >= this.pos.y - 0.02) { this.pos.y = g; this.vel.y = 0; this.grounded = true; } }
    }
    // the camera glides over steps
    const gap = this.pos.y - this.eye; this.eye += Math.abs(gap) > 1.2 ? gap : gap * (1 - Math.exp(-dt * 14));
  }
}
