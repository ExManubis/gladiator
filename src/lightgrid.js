// The baked soft light: its shape, its units and how the file is packed. Shared by the bake and the page.
// Each cell holds, for the awning drawn and for the awning away:
//   sky light     mean radiance (one number, colour SKY.colour) and its main direction
//   bounced light mean radiance in red, green, blue and its main direction
//   lamp light    one number
// "Mean radiance" is averaged over all directions; the direction is the radiance-weighted mean of the directions, length 0 to 1.
import { getFile } from './assets.js';
export const GRID = { min: [-104, -8, -88], size: [208, 63, 176], cell: 1, off: 0.95 };
export const SUNLIGHT = { power: 10, colour: [1, 0.93, 0.815] };          // light on a surface facing the sun
export const SKY = { power: 1.9, colour: [0.75, 1.0, 1.42] };             // light on open flat ground, colour as in the sky picture
export const CLOTH = { through: [0.31, 0.25, 0.165], back: [0.55, 0.49, 0.38] }; // S  linen: share of light let through, share sent back
export const LAMP_COLOUR = [1, 0.66, 0.39];                             // S  oil flames, about 2000 K, seen by an eye that is half used to them; src/exposure.js does the rest
export const RANGE = { sky: 1, bounce: 1.3, lamp: 0.5 };                  // largest values stored
// Share of light each material sends back, as linear red, green, blue.
export const ALBEDO = {
  travertine: [0.58, 0.51, 0.41], plaster: [0.7, 0.66, 0.59], red: [0.68, 0.63, 0.55], marble: [0.68, 0.65, 0.58], marbleColour: [0.6, 0.45, 0.24], marbleWall: [0.7, 0.67, 0.6], marbleYellow: [0.6, 0.45, 0.24], marbleGrey: [0.42, 0.46, 0.41], granite: [0.32, 0.31, 0.3], marbleFloor: [0.6, 0.54, 0.44],
  paving: [0.5, 0.45, 0.38], square: [0.5, 0.45, 0.38], cippus: [0.5, 0.45, 0.37], shield: [0.3, 0.2, 0.1], sand: [0.42, 0.35, 0.26], tuff: [0.33, 0.27, 0.2], brick: [0.36, 0.2, 0.13], brick2: [0.36, 0.22, 0.15], timber: [0.3, 0.2, 0.12], roof: [0.36, 0.17, 0.1], earth: [0.32, 0.25, 0.17],
  stucco: [0.6, 0.49, 0.34], stucco2: [0.46, 0.26, 0.15], cloth: [0.55, 0.49, 0.38], purple: [0.2, 0.03, 0.09], red2: [0.36, 0.05, 0.03], statue: [0.7, 0.68, 0.64], coffer: [0.66, 0.61, 0.53], tuffBlock: [0.34, 0.28, 0.2],
};
export const CELLS = GRID.size[0] * GRID.size[1] * GRID.size[2], CHANNELS = 11;
export const pack = (v, max) => Math.round(255 * Math.cbrt(Math.min(1, Math.max(0, v / max))));

// The file is the bytes channel by channel, each as the difference from its neighbour; the second state as the difference from the first.
export function squeeze(a, b) {
  const out = new Uint8Array(2 * CHANNELS * CELLS); let o = 0;
  for (const s of [0, 1]) for (let c = 0; c < CHANNELS; c++) { let last = 0; for (let i = 0; i < CELLS; i++) { const j = i * CHANNELS + c, v = (s ? b[j] - a[j] : a[j]) & 255; out[o++] = v - last; last = v; } }
  return out;
}
// Gives three RGBA textures' worth of bytes for each state: [awning drawn, awning away], each { sky, bounce, dir }.
export function unsqueeze(f) {
  let o = 0; const states = [];
  for (const s of [0, 1]) {
    const t = { sky: new Uint8Array(CELLS * 4), bounce: new Uint8Array(CELLS * 4), dir: new Uint8Array(CELLS * 4).fill(255) }, map = [[t.sky, 0], [t.sky, 1], [t.sky, 2], [t.sky, 3], [t.bounce, 0], [t.bounce, 1], [t.bounce, 2], [t.bounce, 3], [t.dir, 0], [t.dir, 1], [t.dir, 2]];
    map.forEach(([to, c], n) => { const first = s ? states[0][n < 4 ? 'sky' : n < 8 ? 'bounce' : 'dir'] : null; let v = 0; for (let i = 0, j = c; i < CELLS; i++, j += 4) { v = (v + f[o++]) & 255; to[j] = first ? v + first[j] : v; } });
    states.push(t);
  }
  return states;
}
export async function loadLight(url) {
  const r = await getFile(url), s = r.body.pipeThrough(new DecompressionStream('gzip')); return unsqueeze(new Uint8Array(await new Response(s).arrayBuffer()));
}
