// HeroMan plants his ball joint. The older Man plants his ankle. The
// height field in sand.js has the heel at -.60 and the ball at +.42.
const clamp = (x) => Math.max(0, Math.min(1, x));
export function soleOffset(man, i) {
  const toe = i ? man?.body?.toeR : man?.body?.toe;
  return 0.07 - (toe?.[2] ?? 0);
}

// Sample once on landing, before the next swing replaces sx,sz. Keep
// direction of travel separate from the angle of the bare foot.
export function stepContact(man, x, z, yaw, force) {
  const i = man?.feet?.findIndex((f) => f.x === x && f.z === z) ?? -1;
  const f = man?.feet?.[i], offset = soleOffset(man, i);
  const vx = man?.vx ?? 0, vz = man?.vz ?? 0, speed = Math.hypot(vx, vz);
  const strideX = x - (f?.sx ?? x), strideZ = z - (f?.sz ?? z);
  const reach = Math.hypot(strideX, strideZ);
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const dx = speed > .32 ? vx / speed : reach > .06 ? strideX / reach : sin;
  const dz = speed > .32 ? vz / speed : reach > .06 ? strideZ / reach : cos;
  // A hard change of direction ploughs a little bank ahead of the
  // loaded edge. A quiet step in guard should barely disturb the sand.
  const brake = clamp((speed - dx * (man?.wantX ?? vx) - dz * (man?.wantZ ?? vz) - .25) / 1.4);
  const weight = man?.fighter ? (man.modeL === 1 ? 1 : .65) : 0;
  const load = clamp(.48 * force + .21 * clamp(speed / 2.3) + .16 * clamp(reach / 1.15) + .22 * brake + .12 * weight);
  const gain = .43 + .82 * load, rate = 1.09 - .10 * weight - .13 * load;
  return {
    x: x + sin * offset, z: z + cos * offset, side: i < 0 ? 0 : i ? -1 : 1,
    dx, dz, brake, load, gain, rate,
  };
}
