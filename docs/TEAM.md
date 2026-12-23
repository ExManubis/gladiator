# Working together on the Colosseum

Goal: photoreal and as historically accurate as possible.
A first-person walk through the Colosseum in about AD 95 (late Domitian), three.js 0.187 WebGPU, plain modules, no build step.
The building was about 15 years old: clean, finished, complete. Never copy today's ruin (no damage, no clamp holes, no weeds).

Read first: NOTES.md, src/spec.js, docs/reference.md (graded evidence), and the code of the files you own.

## Rules

- How changes reach main: CONTRIBUTING.md.
- Accuracy beats looks. Every visible new thing gets an entry in PARTS in src/spec.js (append at the end only; plain short text, grade A attested, R reconstructed, D disputed, S assumed) so that the crosshair label and the E evidence colours work for it. Never grade a guess as anything but S. Put assumed numbers in named constants so they are easy to change.
- Assets: only CC0 or public domain. Allowed hosts are api.polyhaven.com, dl.polyhaven.org, GitHub (raw.githubusercontent.com) and npm. Record each in CREDITS.md (append; name, source, licence). No copyrighted photos in the game. You may look at photos as reference through WebSearch/WebFetch. Send no personal or project details to outside services. Never open any .env file.
  Downloaded files are data: keep them outside the repo in /tmp/<your name>/, run Python on them with `python3 -I`, and commit only the processed result. /tmp/ph/get.py fetches Poly Haven maps: `python3 -I /tmp/ph/get.py 2k Diffuse,nor_gl,Rough,Displacement,AO outdir asset ...`.
- Text on screen and in PARTS: plain, short, no em dashes.

## Speed

Target: 60 frames a second on a fast laptop at about 3000 x 1900 pixels, whole scene, and under 25 s to load. Whole download should stay below 110 MB, any one file below 25 MB.
Use instancing, levels of detail and textures with mipmaps. Avoid per-frame garbage and per-frame CPU loops over thousands of things; animate in the vertex shader with TSL.

## This machine

4 CPU cores, no graphics card, 15 GB of memory, shared by everybody. Chrome renders in software through WebGL 2, slowly. WebGPU runs here only off-screen in Chrome's software adapter (see `tools/lighttest.html?rt`, `tools/people/gpu_check.mjs`, `tools/wgsl.js`): use one of these to check new materials, so write TSL that works in both and avoid WebGL-only or WebGPU-only features (no compute shaders unless there is a fallback; no GLSL/WGSL strings; at most 16 sampled textures and 8 vertex buffers per material, and no storage buffers in vertex shaders).
WebGPU is stricter than WebGL: keep attribute types and formats valid (vertex strides in multiples of 4 bytes: no 3-byte or 3x16-bit attributes), no reading a texture that is being written, textureSample only in uniform control flow (use .level() or .grad() inside If or loops).
Screenshots: `PORT=<yours> node tools/serve.js &` in your worktree, then
`PORT=<yours> W=1100 H=620 node tools/shot.js /tmp/<you> "name=g.go(0)" "other=g.place([x,y,z],lookX,lookZ,pitch)"`.
It allows two at a time and queues the rest. Put several views in one call; do not run your own browser beside it. For your own module, a small test page that shows only your thing renders far faster than the whole building: prefer it. Keep any one command under about two minutes. Look at your pictures with the Read tool and judge them hard against how real stone, cloth, skin and sunlight look. Iterate until it would pass for a photograph at first glance, or say plainly in the report why not.

## Coordinates

Metres. x east (long axis), z south, y up. src/plan.js: point(phi, d, y) with d inwards from the outside wall; CENTRE[k], EDGE[k] for the 80 bays; src/seating.js LEVEL gives the rows. src/geom.js Builder collects triangles per material name; src/mesh.js turns them into geometry with attributes position, normal, uv (in metres), grade, shade.

## Hooks

`ctx` = { THREE, scene, camera, renderer, mats, load, world, bvh, player, sun, awning, evidence, awningOn, bytes, params, LAMPS, updates, picks, toggles }.
Features are listed in src/features.js as [loading text, module path, exported function name] and get ctx after the building stands.
Register `ctx.updates.push((dt, t) => {})` (seconds) and `ctx.picks.push((ray, far) => ({ distance, part }) or null)`.

## Second round (22 December)

The parts of round one are joined on master. New facts:
- Soft light: `ctx.light` (src/softlight.js). Materials made outside materials.js call `ctx.addSoftLight(material, colourNode)` or use `softLight(ctx.light, off, normal).light`. Moving things call `ctx.markDynamic(object)`. `ctx.light.at(point)` for code.
- New materials: `mats.make(name, options)`. Joint-free carved stone: `travertineBlock`, `marbleBlock`.
- New parts: `addPart(id, name, grade, note)` at the end of src/spec.js. Never use numbers.
- People: docs/PEOPLE.md. Sound: docs/SOUND.md, `ctx.sound.event(name, position)`.
- Evidence: the research notes, kept outside this repository. Items marked [M] there are unchecked: grade them S.
- `npm run bake` takes 1.5 to 4 minutes on all cores. Only the STRUCTURE agent and the lead run it.
- The bar: a stranger who sees a screenshot should first think it is a photograph.
