// Fast ray casting for the bake: walks the tree of three-mesh-bvh over flat arrays, without making objects.
import { SAH } from 'three-mesh-bvh';
import { collision } from '../src/mesh.js';

export function tracer(builder) {
  const { bvh, mat, names } = collision(builder, undefined, SAH), n = mat.length, pos = bvh.geometry.attributes.position.array, order = bvh._indirectBuffer, T = new Float32Array(n * 12), M = new Uint8Array(n);
  const f = new Float32Array(bvh._roots[0]), u = new Uint32Array(bvh._roots[0]), stack = new Int32Array(128), near = new Float32Array(128); if (bvh._roots.length > 1) throw new Error('one root expected');
  for (let i = 0; i < n; i++) { // corner, two edges, unit normal
    const s = order[i] * 9, o = i * 12, ax = pos[s], ay = pos[s + 1], az = pos[s + 2], bx = pos[s + 3] - ax, by = pos[s + 4] - ay, bz = pos[s + 5] - az, cx = pos[s + 6] - ax, cy = pos[s + 7] - ay, cz = pos[s + 8] - az;
    let nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx; const l = Math.hypot(nx, ny, nz) || 1; T.set([ax, ay, az, bx, by, bz, cx, cy, cz, nx / l, ny / l, nz / l], o); M[i] = mat[order[i]];
  }
  const box = (k, ox, oy, oz, ix, iy, iz, far) => {
    let a = (f[k] - ox) * ix, b = (f[k + 3] - ox) * ix, t0 = a < b ? a : b, t1 = a < b ? b : a; a = (f[k + 1] - oy) * iy; b = (f[k + 4] - oy) * iy; let p = a < b ? a : b, q = a < b ? b : a; if (p > t0) t0 = p; if (q < t1) t1 = q;
    a = (f[k + 2] - oz) * iz; b = (f[k + 5] - oz) * iz; p = a < b ? a : b; q = a < b ? b : a; if (p > t0) t0 = p; if (q < t1) t1 = q; return t1 >= t0 && t1 >= 0 && t0 <= far ? (t0 > 0 ? t0 : 0) : Infinity;
  };
  const hit = { t: 0, tri: -1, mat: 0, nx: 0, ny: 0, nz: 0 };
  // Nearest hit between 1 mm and far, or false. With any = true it stops at the first hit found.
  function cast(ox, oy, oz, dx, dy, dz, far, any = false) {
    const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12); let sp = 0, best = -1; if (box(0, ox, oy, oz, ix, iy, iz, far) === Infinity) return false; stack[sp] = 0; near[sp++] = 0;
    while (sp) {
      let k = stack[--sp]; if (near[sp] > far) continue;
      for (;;) {
        const w = u[k + 7];
        if (w >>> 16 === 0xffff) {
          for (let i = u[k + 6], e = i + (w & 0xffff); i < e; i++) { const o = i * 12, ex = T[o + 3], ey = T[o + 4], ez = T[o + 5], gx = T[o + 6], gy = T[o + 7], gz = T[o + 8], px = dy * gz - dz * gy, py = dz * gx - dx * gz, pz = dx * gy - dy * gx, det = ex * px + ey * py + ez * pz; if (det > -1e-10 && det < 1e-10) continue; const inv = 1 / det, tx = ox - T[o], ty = oy - T[o + 1], tz = oz - T[o + 2], U = (tx * px + ty * py + tz * pz) * inv; if (U < -1e-6 || U > 1.000001) continue; const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, V = (dx * qx + dy * qy + dz * qz) * inv; if (V < -1e-6 || U + V > 1.000001) continue; const t = (gx * qx + gy * qy + gz * qz) * inv; if (t > 0.001 && t < far) { far = t; best = i; if (any) return true; } }
          break;
        }
        const l = k + 8, r = k + u[k + 6] * 8, a = box(l, ox, oy, oz, ix, iy, iz, far), b = box(r, ox, oy, oz, ix, iy, iz, far);
        if (a <= b) { if (a === Infinity) break; if (b !== Infinity) { stack[sp] = r; near[sp++] = b; } k = l; } else { if (a !== Infinity) { stack[sp] = l; near[sp++] = a; } k = r; }
      }
    }
    if (best < 0) return false; const o = best * 12; hit.t = far; hit.tri = best; hit.mat = M[best]; hit.nx = T[o + 9]; hit.ny = T[o + 10]; hit.nz = T[o + 11]; return true;
  }
  return { cast, hit, names };
}
