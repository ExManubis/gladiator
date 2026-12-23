// How much of the soft light reaches a point, seen from the picture itself, and the light that near things throw onto each other.
// One pass at half the size covers both the crease under a strap and the ground under a man: along each line the readings lie close
// together at first and then further apart. Each reading hides a piece of the sky as thick as the thing is likely to be, kept as 32 bits
// (Therrien and others, "Screen space indirect lighting with visibility bitmask", 2023), so a sword or a net does not darken like a wall.
// Gives a texture at half size: r: share of the light that arrives, g: distance, b and a: red and green light from near things.
import { HalfFloatType, Node, NodeMaterial, NodeUpdateType, QuadMesh, RenderTarget, RendererUtils, Vector2 } from 'three/webgpu';
import { Fn, If, Loop, atan, bitAnd, bitNot, bitOr, context, countOneBits, cross, dot, float, floor, getViewPosition, int, length, max, min, mix, mod, normalize, passTexture, screenCoordinate, shiftLeft, shiftRight, sin, smoothstep, sqrt, texture, uint, uniform, uv, vec2, vec3, vec4, PI } from 'three/tsl';

const REACH = 1.0;             // S  m  as far as things in the picture darken each other; the baked light knows the rest
const LINES = 2, STEPS = 6;    // directions for each pixel, readings on each side of it: 24 readings of the depth
const FAR = 60;                // m  no contact shading beyond; the people on the seats have their own
const quad = new QuadMesh(), full = new Vector2(); let kept;

export class Occlusion extends Node {
  static get type() { return 'Occlusion'; }
  // info: g and b hold the normal of the surface towards the eye
  constructor(depth, info, colour, camera) {
    super('vec4'); Object.assign(this, { _depth: depth, _info: info, _colour: colour, _camera: camera, half: 0.5 }); this.updateBeforeType = NodeUpdateType.FRAME;
    const make = (n) => { const t = new RenderTarget(1, 1, { depthBuffer: false, type: HalfFloatType }); t.texture.name = `Occlusion.${n}`; return t; }; this._one = make('a'); this._two = make('b');
    this._back = uniform(camera.projectionMatrixInverse); this._size = uniform(new Vector2(1, 1)); this._tall = uniform(1);
    this._look = new NodeMaterial(); this._look.name = 'Occlusion'; this._even = [0, 1].map((i) => { const m = new NodeMaterial(); m.name = `Occlusion even ${i}`; return m; }); this._out = passTexture(this, this._one.texture);
  }
  result() { return this._out; }
  updateBefore({ renderer }) {
    kept = RendererUtils.resetRendererState(renderer, kept); renderer.getDrawingBufferSize(full); const w = Math.max(1, Math.round(full.x * this.half)), h = Math.max(1, Math.round(full.y * this.half)); this._one.setSize(w, h); this._two.setSize(w, h); this._size.value.set(w, h); this._tall.value = this._camera.projectionMatrix.elements[5] * h * 0.5;
    const run = (m, to) => { quad.material = m; quad.name = m.name; renderer.setRenderTarget(to); quad.render(renderer); };
    run(this._look, this._one); run(this._even[0], this._two); run(this._even[1], this._one); RendererUtils.restoreRendererState(renderer, kept);
  }
  setup(builder) {
    const { _depth: depth, _info: info, _colour: colour, _back: back, _size: size, _tall: tall } = this, spot = (at) => getViewPosition(at, depth.sample(at).r, back);
    this._look.fragmentNode = Fn(() => {
      const at = uv().toVar(), P = spot(at).toVar(), z = P.z.negate().toVar(), sum = float(0).toVar(), all = float(1e-4).toVar(), glow = vec3(0).toVar();
      If(z.lessThan(FAR), () => {
        const V = normalize(P.negate()).toVar(), e = info.sample(at).gb.mul(2).sub(1).toVar(), N = vec3(e, sqrt(max(0.0025, float(1).sub(dot(e, e))))).normalize().toVar(); P.addAssign(N.mul(z.mul(0.0012)));
        const cell = mod(floor(screenCoordinate.xy), 4).toVar(), n = cell.x.mul(4).add(cell.y).toVar(), turn = mod(n.mul(7).add(cell.y.mul(2)), 16).add(0.5).div(16).toVar(), shift = mod(n.mul(5).add(cell.x.mul(3)).add(2), 16).add(0.5).div(16).toVar(); // each of 4 by 4 pixels looks another way
        const reach = min(tall.mul(REACH).div(z), size.y.mul(0.38)).toVar(), first = float(1.3), grow = max(reach.div(first), 1.001).log2().toVar();
        Loop({ start: int(0), end: int(LINES), type: 'int', condition: '<', name: 'line' }, ({ line }) => {
          const a = float(line).add(turn).mul(PI).div(LINES).toVar(), d = vec2(a.cos(), a.sin()).toVar(), D = vec3(d, 0), T = normalize(D.sub(V.mul(dot(D, V)))).toVar(), x = dot(N, T).toVar(), y = dot(N, V).toVar(), much = length(vec2(x, y)).toVar(), tilt = atan(x, y).toVar(), taken = uint(0).toVar();
          Loop({ start: int(0), end: int(2 * STEPS), type: 'int', condition: '<', name: 'step' }, ({ step }) => {
            const k = float(step).div(2).floor().toVar(), side = float(step).sub(k.mul(2)).mul(2).sub(1).toVar(), far = first.mul(grow.mul(k.add(shift).div(STEPS)).exp2()).toVar(), to = at.add(vec2(d.x, d.y.negate()).mul(side).mul(far).div(size)).toVar();
            const S = spot(to).sub(P).toVar(), l = length(S).max(1e-4).toVar(), fade = smoothstep(REACH, REACH * 0.35, l).toVar(), thick = l.mul(0.7).add(0.09).mul(fade), B = S.sub(V.mul(thick)).toVar();
            If(fade.greaterThan(0.01).and(to.x.greaterThan(0)).and(to.x.lessThan(1)).and(to.y.greaterThan(0)).and(to.y.lessThan(1)), () => {
              const front = atan(dot(S, T), dot(S, V)).sub(tilt).clamp(-Math.PI / 2, Math.PI / 2), rear = atan(dot(B, T), dot(B, V)).sub(tilt).clamp(-Math.PI / 2, Math.PI / 2), p = sin(front).mul(0.5).add(0.5).toVar(), q = sin(rear).mul(0.5).add(0.5).toVar(), lo = min(p, q).mul(32).toVar(), hi = max(p, q).mul(32).toVar();
              const from = floor(lo.add(shift)).clamp(0, 31).toVar(), count = floor(hi.add(shift)).sub(floor(lo.add(shift))).clamp(0, 32).toVar();
              If(count.greaterThan(0.5), () => { const bits = shiftLeft(shiftRight(uint(0xffffffff), uint(float(32).sub(count))), uint(from)).toVar(), fresh = bitAnd(bits, bitNot(taken)); glow.addAssign(min(colour.sample(to).rgb, vec3(4)).mul(float(countOneBits(fresh))).mul(much).div(32)); taken.assign(bitOr(taken, bits)); });
            });
          });
          sum.addAssign(float(countOneBits(taken)).div(32).oneMinus().mul(much)); all.addAssign(much);
        });
      }).Else(() => { sum.assign(1); all.assign(1); });
      const seen = mix(sum.div(all).clamp(0, 1), 1, smoothstep(FAR * 0.3, FAR, z)); return vec4(seen, z, glow.rg.div(all));
    })();
    // two runs of five readings, along and across, which together weigh each of the 4 by 4 ways the same; what lies at another distance does not count
    this._even.forEach((m, i) => { const t = texture((i ? this._two : this._one).texture); m.fragmentNode = Fn(() => {
      const at = uv(), c = t.sample(at).toVar(), sum = vec3(c.r, c.b, c.a).toVar(), weight = float(1).toVar(), step = (i ? vec2(0, 1) : vec2(1, 0)).div(size), slope = float(0.02).add(c.g.mul(0.012));
      for (const k of [-2, -1, 1, 2]) { const s = t.sample(at.add(step.mul(k))).toVar(), w = s.g.sub(c.g).abs().div(slope.mul(Math.max(1, Math.abs(k) * 0.7))).negate().exp().mul(Math.abs(k) === 2 ? 0.5 : 1).toVar(); sum.addAssign(vec3(s.r, s.b, s.a).mul(w)); weight.addAssign(w); }
      sum.divAssign(weight); return vec4(sum.x, c.g, sum.y, sum.z);
    })(); });
    const shared = builder.getSharedContext(); for (const m of [this._look, ...this._even]) { m.contextNode = context(shared); m.needsUpdate = true; } return this._out;
  }
  dispose() { super.dispose(); this._one.dispose(); this._two.dispose(); this._look.dispose(); this._even.forEach((m) => m.dispose()); }
}
// The result at full size: the four nearest readings, those at the right distance counting most.
export const widen = (t, size, z) => Fn(() => {
  const at = uv().mul(size).sub(0.5).toVar(), base = floor(at).toVar(), f = at.sub(base).toVar(), sum = vec3(0).toVar(), weight = float(0).toVar();
  for (const y of [0, 1]) for (const x of [0, 1]) { const s = t.sample(base.add(vec2(x + 0.5, y + 0.5)).div(size)).toVar(), w = (x ? f.x : f.x.oneMinus()).mul(y ? f.y : f.y.oneMinus()).add(0.02).mul(float(1).div(s.g.sub(z).abs().div(z.mul(0.008).add(0.01)).add(0.02))).toVar(); sum.addAssign(vec3(s.r, s.b, s.a).mul(w)); weight.addAssign(w); }
  return sum.div(weight);
})();
