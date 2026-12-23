// Packs pictures on the graphics card into ASTC, 4 x 4 pixels in 16 bytes: a quarter of the memory. For phones only, which have little of it; a computer keeps the pictures as they are.
// Everything is done by the card itself, when a picture arrives. Nothing more is downloaded, and nothing of a strict page policy is in the way.
// Each block is tried in several ways and the one with the least error is kept: one line of colours with 8 or 16 steps on it, or one channel with steps of its own (normal maps need that).
// Bits as in the Khronos Data Format Specification, chapter ASTC: block mode, colour ends in base 3 or 5, weights from the top down.

// ---- numbers of the ends: how many bits, times 3 or 5
function decode(bits, base, C, B) { // the value 0..255 of every code; B: which bits of m stand where, as a function
  const n = (1 << bits) * base, out = new Uint8Array(n); for (let c = 0; c < n; c++) { const m = c & ((1 << bits) - 1), D = c >> bits, A = m & 1 ? 511 : 0; let T = D * C + B(m >> 1); T ^= A; out[c] = (A & 0x80) | (T >> 2); } return out;
}
const R192 = decode(6, 3, 5, (h) => (h << 4) | (h >> 4)), R160 = decode(5, 5, 6, (h) => (h << 5) | (h >> 3)), R48 = decode(4, 3, 22, (h) => (h << 6) | h); // h: the bits of m but the lowest
const nearest = (R) => { const o = new Uint32Array(256); for (let v = 0; v < 256; v++) { let b = 0; for (let c = 1; c < R.length; c++) if (Math.abs(R[c] - v) < Math.abs(R[b] - v)) b = c; o[v] = b | (R[b] << 8); } return o; };
const bit = (v, i) => (v >> i) & 1, trits = (T) => { let C, a, b, c, d, e; if (((T >> 2) & 7) === 7) { C = (((T >> 5) & 7) << 2) | (T & 3); e = d = 2; } else { C = T & 31; if (((T >> 5) & 3) === 3) { e = 2; d = bit(T, 7); } else { e = bit(T, 7); d = (T >> 5) & 3; } }
  if ((C & 3) === 3) { c = 2; b = bit(C, 4); a = (bit(C, 3) << 1) | (bit(C, 2) & ~bit(C, 3) & 1); } else if (((C >> 2) & 3) === 3) { c = 2; b = 2; a = C & 3; } else { c = bit(C, 4); b = (C >> 2) & 3; a = (bit(C, 1) << 1) | (bit(C, 0) & ~bit(C, 1) & 1); } return a + 3 * b + 9 * c + 27 * d + 81 * e; };
const quints = (Q) => { let a, b, c, C; if (((Q >> 1) & 3) === 3 && ((Q >> 5) & 3) === 0) { const z = bit(Q, 0); c = (z << 2) | ((bit(Q, 4) & ~z & 1) << 1) | (bit(Q, 3) & ~z & 1); a = b = 4; } else { if (((Q >> 1) & 3) === 3) { c = 4; C = (((Q >> 3) & 3) << 3) | ((~(Q >> 5) & 3) << 1) | (Q & 1); } else { c = (Q >> 5) & 3; C = Q & 31; } if ((C & 7) === 5) { b = 4; a = (C >> 3) & 3; } else { b = (C >> 3) & 3; a = C & 7; } } return a + 5 * b + 25 * c; };
const back = (f, from, n) => { const o = new Uint32Array(n); for (let v = from - 1; v >= 0; v--) o[f(v)] = v; return o; }; // the smallest code: its upper bits are nothing where fewer numbers are left
const TABLE = () => { const t = new Uint32Array(1024 + 243 + 125); t.set(nearest(Uint8Array.from({ length: 256 }, (_, i) => i)), 0); t.set(nearest(R192), 256); t.set(nearest(R160), 512); t.set(nearest(R48), 768); t.set(back(trits, 256, 243), 1024); t.set(back(quints, 128, 125), 1267); return t; };

const CODE = /* wgsl */`
struct Job { wide: u32, high: u32, row: u32, srgb: u32 };
@group(0) @binding(0) var picture: texture_2d<f32>;
@group(0) @binding(1) var<uniform> job: Job;
@group(0) @binding(2) var<storage, read_write> blocks: array<vec4u>;
@group(0) @binding(3) var<storage, read> table: array<u32>;
var<private> px: array<vec4f, 16>;
var<private> clear_: bool;                      // some of it is see-through
struct Try { error: f32, way: u32, own: u32, a: vec4u, b: vec4u, w: array<u32, 16>, v: array<u32, 16> };
var<private> best: Try;
var<private> bits: array<u32, 4>;

fn put(value: u32, count: u32, at: u32) { for (var i = 0u; i < count; i++) { let p = at + i; bits[p >> 5u] |= ((value >> i) & 1u) << (p & 31u); } }
fn stepOf(q: u32, steps: u32) -> f32 { if (steps == 4u) { return array<f32, 4>(0., 21., 43., 64.)[q] / 64.; } if (steps == 8u) { return array<f32, 8>(0., 9., 18., 27., 37., 46., 55., 64.)[q] / 64.; } let w = (q << 2u) | (q >> 2u); return f32(select(w, w + 1u, w > 32u)) / 64.; }
fn ends(v: vec4f, way: u32) -> vec4u { let i = vec4u(clamp(round(v), vec4f(0.), vec4f(255.))) + way * 256u; return vec4u(table[i.x], table[i.y], table[i.z], table[i.w]); }
fn nearestStep(t: f32, steps: u32) -> u32 { return u32(clamp(round(t * f32(steps - 1u)), 0., f32(steps - 1u))); }

// steps on the line, way: which numbers the ends may have, own: the channel with steps of its own, 4 for none
fn attempt(steps: u32, way: u32, own: u32) {
  var mask = vec4f(1., 1., 1., select(0., 1., clear_)); var alone = vec4f(0.); if (own < 4u) { mask[own] = 0.; alone[own] = 1.; }
  var mean = vec4f(0.); for (var i = 0; i < 16; i++) { mean += px[i]; } mean /= 16.;
  var c0 = vec4f(0.); var c1 = vec4f(0.); var c2 = vec4f(0.); var c3 = vec4f(0.); var lo = vec4f(255.); var hi = vec4f(0.);
  for (var i = 0; i < 16; i++) { let d = (px[i] - mean) * mask; c0 += d * d.x; c1 += d * d.y; c2 += d * d.z; c3 += d * d.w; lo = min(lo, px[i]); hi = max(hi, px[i]); }
  var axis = (hi - lo) * mask; if (c0.y + c1.z < 0. && c0.y < 0.) { axis.y = -axis.y; } if (c0.z < 0.) { axis.z = -axis.z; } if (c0.w < 0.) { axis.w = -axis.w; }
  for (var k = 0; k < 6; k++) { let n = vec4f(dot(c0, axis), dot(c1, axis), dot(c2, axis), dot(c3, axis)); let l = max(max(abs(n.x), abs(n.y)), max(abs(n.z), abs(n.w))); if (l > 1e-6) { axis = n / l; } }
  let l = length(axis); if (l > 1e-6) { axis /= l; } var from_ = 1e9; var to = -1e9; for (var i = 0; i < 16; i++) { let t = dot(px[i] - mean, axis); from_ = min(from_, t); to = max(to, t); }
  var A = (mean + axis * from_) * mask + lo * alone; var B = (mean + axis * to) * mask + hi * alone; if (!clear_) { A.w = 255.; B.w = 255.; }
  for (var round_ = 0; round_ < 3; round_++) {
    let a = ends(A, way); let b = ends(B, way); var p = vec4f(a >> vec4u(8u)); var q = vec4f(b >> vec4u(8u)); if (!clear_) { p.w = 255.; q.w = 255.; }
    let d = (q - p) * mask; let dd = max(dot(d, d), 1e-4); let e = dot((q - p) * alone, vec4f(1.)); let ee = select(e, 1., abs(e) < 0.5);
    var T: Try; T.way = way; T.own = own; T.a = a; T.b = b; T.error = 0.;
    var ww = 0.; var uw = 0.; var uu = 0.; var sa = vec4f(0.); var sb = vec4f(0.); var ww2 = 0.; var uw2 = 0.; var uu2 = 0.;
    for (var i = 0; i < 16; i++) {
      T.w[i] = nearestStep(dot(px[i] - p, d) / dd, steps); let w = stepOf(T.w[i], steps); var v = w; if (own < 4u) { T.v[i] = nearestStep(dot((px[i] - p) * alone, vec4f(1.)) / ee, steps); v = stepOf(T.v[i], steps); }
      let W = mask * w + alone * v; let r = mix(p, q, W) - px[i]; T.error += dot(r * r, mask + alone); let U = vec4f(1.) - W; sa += U * px[i]; sb += W * px[i];
      ww += w * w; uw += w * (1. - w); uu += (1. - w) * (1. - w); ww2 += v * v; uw2 += v * (1. - v); uu2 += (1. - v) * (1. - v);
    }
    if (T.error < best.error) { best = T; }
    let D = ww * uu - uw * uw; let D2 = ww2 * uu2 - uw2 * uw2; var nA = p; var nB = q; if (D > 1e-4) { nA = (sa * ww - sb * uw) / D; nB = (sb * uu - sa * uw) / D; } if (own < 4u && D2 > 1e-4) { nA[own] = (sa[own] * ww2 - sb[own] * uw2) / D2; nB[own] = (sb[own] * uu2 - sa[own] * uw2) / D2; }
    A = clamp(nA, vec4f(0.), vec4f(255.)); B = clamp(nB, vec4f(0.), vec4f(255.)); if (!clear_) { A.w = 255.; B.w = 255.; }
  }
}
fn write(at: u32) {
  let steps = array<u32, 4>(8u, 16u, 4u, 4u)[best.way] ; var S = steps; if (best.way == 1u && clear_) { S = 8u; } let nb = select(select(2u, 3u, S == 8u), 4u, S == 16u); let dual = best.own < 4u;
  // the brighter end must come second, or the reader takes the block for another kind
  let x = best.a >> vec4u(8u); let y = best.b >> vec4u(8u); let turn = y.x + y.y + y.z < x.x + x.y + x.z; let a = select(best.a, best.b, turn) & vec4u(255u); let b = select(best.b, best.a, turn) & vec4u(255u);
  bits = array<u32, 4>(0u, 0u, 0u, 0u); let R = select(select(4u, 7u, S == 8u), 4u, S == 16u); put(((R & 1u) << 4u) | (R >> 1u) | (2u << 5u) | (select(0u, 1u, S == 16u) << 9u) | (select(0u, 1u, dual) << 10u), 11u, 0u); put(select(8u, 12u, clear_), 4u, 13u);
  let c = array<u32, 8>(a.x, b.x, a.y, b.y, a.z, b.z, a.w, b.w); let n = select(6u, 8u, clear_); var p = 17u;
  if (best.way == 0u) { for (var i = 0u; i < n; i++) { put(c[i], 8u, p); p += 8u; } }
  else if (best.way == 2u) { for (var g = 0u; g < n; g += 3u) { let T = table[1267u + (c[g] >> 5u) + 5u * (c[g + 1u] >> 5u) + 25u * (c[g + 2u] >> 5u)]; put(c[g] & 31u, 5u, p); put(T & 7u, 3u, p + 5u); put(c[g + 1u] & 31u, 5u, p + 8u); put((T >> 3u) & 3u, 2u, p + 13u); put(c[g + 2u] & 31u, 5u, p + 15u); put(T >> 5u, 2u, p + 20u); p += 22u; } }
  else { let m = select(4u, 6u, best.way == 1u); for (var g = 0u; g < n; g += 5u) { var T = 0u; var k = 1u; for (var i = g; i < min(n, g + 5u); i++) { T += k * (c[i] >> m); k *= 3u; } T = table[1024u + T]; for (var i = g; i < min(n, g + 5u); i++) { put(c[i] & ((1u << m) - 1u), m, p); p += m; let j = i - g; let s = array<u32, 5>(0u, 2u, 4u, 5u, 7u)[j]; let q = array<u32, 5>(2u, 2u, 1u, 2u, 1u)[j]; put((T >> s) & ((1u << q) - 1u), q, p); p += q; } } }
  var k = 0u; for (var i = 0u; i < 16u; i++) { var w = best.w[i]; if (turn) { w = S - 1u - w; } for (var j = 0u; j < nb; j++) { put((w >> j) & 1u, 1u, 127u - k); k++; } if (dual) { var v = best.v[i]; if (turn) { v = S - 1u - v; } for (var j = 0u; j < nb; j++) { put((v >> j) & 1u, 1u, 127u - k); k++; } } } if (dual) { put(best.own, 2u, 126u - k); }
  blocks[at] = vec4u(bits[0], bits[1], bits[2], bits[3]);
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = (vec2u(job.wide, job.high) + 3u) / 4u; if (any(id.xy >= size)) { return; } clear_ = false;
  for (var i = 0u; i < 16u; i++) { var c = textureLoad(picture, min(id.xy * 4u + vec2u(i & 3u, i >> 2u), vec2u(job.wide, job.high) - 1u), 0); if (job.srgb == 1u) { c = vec4f(select(1.055 * pow(max(c.rgb, vec3f(1e-9)), vec3f(1. / 2.4)) - 0.055, c.rgb * 12.92, c.rgb <= vec3f(0.0031308)), c.a); } px[i] = clamp(c, vec4f(0.), vec4f(1.)) * 255.; if (px[i].w < 254.5) { clear_ = true; } }
  best.error = 1e30; if (clear_) { attempt(8u, 1u, 4u); attempt(4u, 3u, 3u); } else { attempt(8u, 0u, 4u); attempt(16u, 1u, 4u); attempt(4u, 2u, 0u); attempt(4u, 2u, 1u); attempt(4u, 2u, 2u); }
  write(id.y * job.row + id.x);
}`;

const kept = new WeakMap(), FROM = { 'rgba8unorm': 'astc-4x4-unorm', 'rgba8unorm-srgb': 'astc-4x4-unorm-srgb' };
export const canPack = (device) => !!device?.features.has('texture-compression-astc');
// A new texture with the same levels and layers, or null when this one cannot be packed. The old one is left as it is.
export function pack(device, old) {
  const format = FROM[old.format]; if (!format || old.width % 4 || old.height % 4 || old.dimension !== '2d' || !canPack(device)) return null;
  let K = kept.get(device); if (!K) { const table = device.createBuffer({ size: 4 * (1024 + 243 + 125), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(table, 0, TABLE()); kept.set(device, (K = { table, pipe: device.createComputePipeline({ label: 'astc', layout: 'auto', compute: { module: device.createShaderModule({ code: CODE }), entryPoint: 'main' } }) })); }
  const levels = old.mipLevelCount, layers = old.depthOrArrayLayers, made = device.createTexture({ label: `${old.label} astc`, size: [old.width, old.height, layers], mipLevelCount: levels, format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC });
  const row = (w) => Math.ceil(Math.ceil(w / 4) / 16) * 16, blocks = device.createBuffer({ size: row(old.width) * Math.ceil(old.height / 4) * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), jobs = [];
  for (let layer = 0; layer < layers; layer++) for (let level = 0; level < levels; level++) {
    const w = Math.max(1, old.width >> level), h = Math.max(1, old.height >> level), W = Math.ceil(w / 4), H = Math.ceil(h / 4), job = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); jobs.push(job); device.queue.writeBuffer(job, 0, new Uint32Array([w, h, row(w), format.endsWith('srgb') ? 1 : 0]));
    const e = device.createCommandEncoder(), p = e.beginComputePass(); p.setPipeline(K.pipe); p.setBindGroup(0, device.createBindGroup({ layout: K.pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: old.createView({ dimension: '2d', baseMipLevel: level, mipLevelCount: 1, baseArrayLayer: layer, arrayLayerCount: 1 }) }, { binding: 1, resource: { buffer: job } }, { binding: 2, resource: { buffer: blocks } }, { binding: 3, resource: { buffer: K.table } }] }));
    p.dispatchWorkgroups(Math.ceil(W / 8), Math.ceil(H / 8)); p.end(); e.copyBufferToTexture({ buffer: blocks, bytesPerRow: row(w) * 16, rowsPerImage: H }, { texture: made, mipLevel: level, origin: [0, 0, layer] }, [W * 4, H * 4, 1]); device.queue.submit([e.finish()]);
  }
  blocks.destroy(); for (const j of jobs) j.destroy(); return made; // what is on its way is still done
}

