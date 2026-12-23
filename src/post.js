// From the scene to the picture: contact shading, a trace of glare, film curve. Falls back to plain rendering.
import * as THREE from 'three/webgpu';
import { Fn, acesFilmicToneMapping, agxToneMapping, emissive, faceDirection, float, getViewPosition, interleavedGradientNoise, luminance, max, mix, mrt, neutralToneMapping, normalViewGeometry, output, pass, perspectiveDepthToViewZ, renderOutput, saturation, screenCoordinate, screenUV, step, smoothstep, uniform, uniformArray, vec2, vec3, vec4 } from 'three/tsl';
import { PLAN, L1 } from './spec.js';
import { locate } from './plan.js';
import { sunDirection } from './sun.js';
import { Occlusion, widen } from './occlusion.js';
import { late, lateAir, lateGrade } from './late.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

const KNEE = [0.62, 0.3], SHOULDER = [0.045, 0.115], SPREAD = [1.2, 1.7]; // S  outside and inside the building: brightness above which light places are pulled down as a whole, how gently, and how far the surroundings may differ from the spot itself
const COLOUR = [0.91, 1.04], DEEP = [0, 0.16], NOON = [0.11, 0.24], WHITE = [[1.02, 1, 0.975], [0.925, 0.995, 1.125]];                             // S  the same: strength of colour, and how much the dark half is deepened; NOON: how much more of both there is for an eye on the sand, where the sun stands high and shade is hard; and inside, what the eye makes of sunlight and of the soft light in the shade, which comes from the sky
const GLARE = 0.012, SAMPLES = 4;
const WARM = [1.6, 1.68, 1.76], CLOSER = 0.55;  // S  how strongly corners darken; the light that is left there has met the stone more often: red lasts longest. CLOSER: how much stronger it is for an eye in the arena
const STREET = 0.36, VEIL = [0.052, 0.05, 0.045];           // S  share of its light that the street keeps for an eye in the arena: seen through sixty metres of dark gate it was a white hole. VEIL: the light in the dusty air between here and there. Nothing else is touched, and it goes as the visitor walks into the gate
// The air of the bowl. Sun, dust of ten thousand people and of the sand hang in it: with every metre a little of what stands beyond is lost, and lit air takes its place. Warm and brighter against the sun.
// It is added here, by the depth of the picture, so it holds for stone, people and cloth alike and costs the materials nothing. Only for an eye in the open bowl: rooms and corridors stay clear.
const AIR = { from: 7, lose: 0.0009, linen: 0.45, high: [9, 32], dull: [0.4, 0.33, 0.235], bright: [1.04, 0.81, 0.52] }; // S  m  clear up to here; share lost for each metre; linen: how much thicker it looks under the awning, whose cloth glows, and between which heights that begins; colours away from the sun and towards it
const CLOUD = { wide: 3.4, high: 1.0, much: 0.15, tint: [0.5, 0.4, 0.27] };   // S  m  the low dust where two men fight: half width, half height; the most it hides; colour
export const fights = uniformArray([new THREE.Vector4(0, -900, 0, 0), new THREE.Vector4(0, -900, 0, 0)], 'vec4'); // where the pairs fight: x, y, z and how much dust they raise, 0 to 1. Set by arena.js
const PALE = 0.22;            // S  share of light that a surface sends back, for the light from near things
// What the second picture holds: the share of soft light, and the normal towards the eye for the contact shading. For materials that write their own.
export const second = (share, n = normalViewGeometry.mul(faceDirection)) => vec4(share, n.xy.mul(0.5).add(0.5), 1);
// See-through things change the colour but leave the second picture as it is. The dents in the sand multiply, so they write their own.
const leave = (scene) => scene.traverse((o) => { for (const m of [o.material].flat()) if (m?.transparent && !m.mrtNode && m.blending !== THREE.CustomBlending) { m.mrtNode = mrt({ share: vec4(0) }); m.needsUpdate = true; } });
export function makePicture({ scene, camera, renderer, params, balance, light }) {
  const picture = { ok: true, draw() {} }, fail = (e) => { if (!picture.ok) return; picture.ok = false; console.warn('Plain rendering, because the finishing steps failed:', e?.message ?? e); };
  try {
    // The scene is drawn once, with four samples per pixel. The second image says which share of the light is soft
    // light; only that part is darkened in corners, never direct sunlight.
    const view = pass(scene, camera, { samples: SAMPLES }); view.setMRT(mrt({ output, share: second(luminance(emissive).div(luminance(output.rgb).max(0.0001)).clamp(0, 1)) })); view.getMRT().setBlendMode('share', new THREE.BlendMode(THREE.MaterialBlending)); view.getTexture('share').type = THREE.UnsignedByteType;
    const colour = view.getTextureNode('output'), share = view.getTextureNode('share'), depth = view.getTextureNode('depth'), size = uniform(new THREE.Vector2(1, 1)), exposure = uniform(1), inside = uniform(1), yard = uniform(0), airy = uniform(0), back = uniform(camera.projectionMatrixInverse), stand = uniform(camera.matrixWorld), two = (v) => mix(v[0], v[1], inside), near = uniform(camera.near), far = uniform(camera.far);
    const corner = new Occlusion(depth, share, colour, camera), dark = corner.result();
    const glare = bloom(colour, 1, 0.6, 0);
    // ?film= shows the other curves for comparison. "photo" is the ACES curve with a little less colour.
    const film = { photo: (c) => { const g = saturation(acesFilmicToneMapping(c, exposure), two(COLOUR).add(yard.mul(NOON[0]))).clamp(0, 1), d = luminance(g).sqrt(); return g.mul(d.sub(0.62).mul(two(DEEP).add(yard.mul(NOON[1]))).mul(d.oneMinus()).mul(3).add(1)); }, aces: (c) => acesFilmicToneMapping(c, exposure), agx: (c) => agxToneMapping(c, exposure.mul(2)), neutral: (c) => neutralToneMapping(c, exposure.mul(1.3)), log: (c) => c.mul(exposure).max(1e-5).log2().add(10).div(14) }[params.get('film') ?? 'photo'];
    const space = renderer.outputColorSpace; // read now: it is switched off while the picture is being built
    const finish = (contact) => Fn(() => {
      const see = getViewPosition(screenUV, depth.r.min(0.99999), back).toVar(), far_ = see.length().toVar(), at = stand.mul(vec4(see.mul(far_.min(220).div(far_)), 1)).xyz.toVar(), oval = at.xz.div(vec2(PLAN.outerLong / 2 + 0.4, PLAN.outerShort / 2 + 0.4)), street = step(1, oval.dot(oval)).mul(step(at.y, L1 + 9)).mul(yard).toVar();
      const raw = colour.rgb.mul(street.mul(STREET - 1).add(1)).add(vec3(...VEIL).mul(street)).toVar(), near_ = contact ? widen(dark, corner._size, perspectiveDepthToViewZ(depth.r, near, far).negate()).toVar() : vec3(1, 0, 0), a = near_.x, own = raw.div(max(raw.r, raw.g, raw.b).max(1e-4)).mul(PALE);
      const lit = raw.mul(mix(vec3(1), vec3(a).pow(vec3(...WARM).mul(yard.mul(CLOSER).add(1))), share.r)).add(own.mul(vec3(near_.y, near_.z, near_.z.mul(0.72))).mul(share.r)).toVar();
      const eye = stand.mul(vec4(0, 0, 0, 1)).xyz, ray = at.sub(eye).toVar(), long = ray.length().max(0.01).toVar(), go = ray.div(long).toVar(), against = go.dot(vec3(...sunDirection())).mul(0.5).add(0.5).toVar(), solid = step(far_, 215).mul(airy).toVar(); // the sky keeps its own haze
      const lost = long.sub(AIR.from).max(0).mul(-AIR.lose).mul(smoothstep(...AIR.high, at.y).mul(AIR.linen).add(1)).exp().oneMinus().mul(solid), veil = mix(vec3(...AIR.dull), vec3(...AIR.bright), against.pow(3)); lit.assign(mix(lit, veil, lost));
      for (let i = 0; i < 2; i++) { const f = fights.element(i), to = f.xyz.sub(eye).toVar(), t = to.dot(go).toVar(), off = go.mul(t.clamp(0, long)).sub(to).div(vec3(CLOUD.wide, CLOUD.high, CLOUD.wide)).toVar(); lit.assign(mix(lit, vec3(...CLOUD.tint).mul(against.mul(against).mul(1.1).add(0.75)), off.dot(off).negate().exp().mul(smoothstep(-CLOUD.wide, CLOUD.wide, long.sub(t))).mul(f.w).mul(CLOUD.much).mul(solid))); }
      lateAir(lit, { go, long: far_, at, depth, glare, share: share.r });
      const c = lit.add(glare.rgb.mul(GLARE));
      if (params.has('showao')) return vec4(vec3(a), 1); if (params.has('showglow')) return vec4(vec3(near_.y, near_.z, near_.z.mul(0.72)).mul(exposure), 1);
      const lens = screenUV.sub(0.5).length().pow(2).mul(-0.16).add(1); 
      // An eye in a dark gate still sees the sand outside. Places much brighter than the view is set for are pulled down together, by the brightness of
      // their surroundings, so that the drawing inside them stays. Nothing below KNEE changes. Inside, where the sand fills half the view, it begins earlier: the sand keeps its colour and drawing beside men in the shade.
      const here = luminance(c).max(1e-4), round = luminance(glare.rgb).mul(street.mul(STREET - 1).add(1)).div(3).clamp(here.div(two(SPREAD)), here.mul(two(SPREAD))).mul(exposure).toVar(), knee = two(KNEE), soft = two(SHOULDER), over = round.sub(knee).max(0), pull = over.div(soft).add(1).log().mul(soft).add(round.min(knee)).div(round).toVar(); pull.assign(mix(pull, 1, late.on.mul(0.8)));
      const g = film(c.mul(lens).mul(balance).mul(mix(vec3(1), mix(vec3(...WHITE[0]), vec3(...WHITE[1]), share.r), inside)).mul(pull)).clamp(0, 1).toVar(); lateGrade(g);
      return renderOutput(vec4(g, 1), THREE.NoToneMapping, space).add(vec4(vec3(interleavedGradientNoise(screenCoordinate).sub(0.5).div(255)), 0)); // the noise hides steps in the sky
    });
    const lines = {}, line = (contact) => { if (!lines[contact]) { const l = (lines[contact] = new THREE.RenderPipeline(renderer, finish(contact)())); l.outputColorTransform = false; } return lines[contact]; }; picture.contact = !params.has('noao'); picture.fine = (v) => { corner.half = v; }; // contact shading can be switched off while running
    // Builds the shaders of an object, or of the whole scene, for exactly the images that the scene is drawn into. The renderer is
    // only turned to them for the moment in which the list is made, so this may run while the page draws.
    picture.compile = (object, tell) => { leave(object); view.renderTarget.samples = SAMPLES; view.renderTarget.texture.type = renderer.getOutputBufferType(); renderer.getDrawingBufferSize(size.value); view.setSize(size.value.x, size.value.y); const t = renderer.getRenderTarget(), m = renderer.getMRT(); renderer.setRenderTarget(view.renderTarget); renderer.setMRT(view.getMRT()); const back = () => { renderer.setRenderTarget(t); renderer.setMRT(m); }, p = renderer.compileAsync(object, camera, object === scene ? null : scene, tell).finally(back); back(); return p; };
    let first = true; picture.draw = () => { try { if (first) { first = false; leave(scene); } renderer.setMRT(null); /* a compile that is under way leaves its own between two steps */ renderer.getDrawingBufferSize(size.value); exposure.value = renderer.toneMappingExposure; near.value = camera.near; inside.value = THREE.MathUtils.clamp((1.06 - Math.hypot(camera.position.x / 94, camera.position.z / 78)) / 0.1, 0, 1); { const e = Math.hypot(camera.position.x / (PLAN.arenaLong / 2), camera.position.z / (PLAN.arenaShort / 2)); yard.value = camera.position.y < 4 ? THREE.MathUtils.clamp((1.4 - e) / 0.35, 0, 1) : 0; } airy.value = !light || params.has('noair') ? 0 : inside.value * THREE.MathUtils.smoothstep(light.at(camera.position).sky * Math.PI, 0.02, 0.09) * THREE.MathUtils.smoothstep(locate(camera.position.x, camera.position.z).d, 14, 18); far.value = camera.far; line(picture.contact).render(); } catch (e) { fail(e); renderer.setRenderTarget(null); renderer.setMRT(null); renderer.render(scene, camera); } };
  } catch (e) { fail(e); }
  return picture;
}
