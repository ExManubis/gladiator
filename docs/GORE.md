# Wounds and blood

Goal: realistic wounds. Cuts bleed, and blood drops into the sand.
Aim: a surgeon or a forensic examiner who sees a still or ten seconds of film finds it believable. Realistic, not more: no fountains, no splashes, no loose limbs.
How much a wound bleeds follows its depth, its kind and its place. Adult fighters in a historical fight; evidence in the research notes (combat, skeletons), which are kept outside this repository.
All numbers are S (assumed) unless a source is named here. Put them in named constants.

## What a hit reports (from src/fight, agreed with the combat part)
`{ what, at, by, k, wound 0..58, bare, cut: 'thrust'|'slash'|'fork'|'graze', dir, axis, len, depth, path?, speed, bone, death?, same? }`. World, metres. dir: way the edge or point moves against the body. axis: guard to point. path: 2 to 8 points on the body.
Event `through` when a slash leaves the body: `{ at, dir, speed, line }`. `block` and `parry` carry cut, dir, axis, len, path on the board. Every new field may be missing: fall back quietly.

## Parts
| file | what | interface |
|---|---|---|
| src/gore.js | how a wound bleeds, plain numbers, no three.js, runs in node | `openWound(hit) -> w` with `{ part, kind, depth, len, gape (m), rate(age) ml/s, pulse, spray (ml thrown at the blow), clots (s) }`; `bleedAt(w, age, { strain 0..1 })` ml/s |
| src/gore_skin.js | cuts, runs and smears on skin | `makeSkinBlood(hero, { ctx, renderer })` -> `{ map, wound(w, hit), splash(at, dir, ml, spread), step(dt, wounds), nodes(), drips [{ x, y, z, ml }] filled each step with what falls off the body, clear(), dispose() }` |
| src/gore_sand.js | drops, trails and pools on sand | `sandBlood(ctx)` (one for everybody, counts its users) -> `{ drop(x, z, ml, vx, vz, height, wait), pour(x, z, ml), foot(x, z, yaw, side, man), scuff(...), tick(dt), clear(), release(), mesh: null }` |
| src/gore_air.js | drops in flight | `airBlood(ctx, { land(x, z, ml, vx, vz, height) })` -> `{ fling(at, dir, speed, ml, spread), fall(x, y, z, vx, vy, vz, ml), tick(dt), clear(), release(), mesh }` |
| src/gore_kit.js | cloth, padding, metal, shield, weapon | `makeKitBlood(hero, { ctx })` -> `{ soak(at, ml), splash(at, dir, ml, spread), blade(hit), scratch(hit), step(dt), clear(), dispose() }`. Exchanges nodes with `own()` in src/fight/marks.js |
| src/fight/marks.js | joins them, keeps the old calls (`wound sweat dust blade scuff update clear dispose state`) | lead |

## Limits
- 120 frames a second on a fast laptop; graphics memory is already near 3 GB. All of this together: at most 60 MB, at most 5 draws more, no work for each picture that grows with the number of wounds in the shader. Small updates 10 to 20 times a second, not each picture. No garbage in loops.
- WebGPU and WebGL 2 both. TSL only; no compute, no GLSL or WGSL strings; at most 16 sampled textures in a material (skin uses many already: count them with tools/fight/marks_gpu.mjs); attributes in multiples of 4 bytes; never read a picture that is being written; `textureSample` only in uniform control flow.
- No new files in assets unless there is no other way. No fetch in src.
- In a comment the word "from" followed by a quoted word breaks tools/pack.js.
- When the player is the man, his arms, hands, legs and belly are seen from his own eyes at 0.3 to 0.8 m.
- Nothing here changes a rule of the fight.

## Evidence and numbers
For src/gore.js; check: `node tools/gore/bleed_check.mjs`. Grades here: **A** read in the source · **R** worked out of it · **D** disputed · **S** assumed. Pages were read on 2026-12-23 through automated extraction, not by eye: check a number in the original before showing it to anybody.
**The main gap: no source gave a measured rate in ml/s for a human wound of skin, scalp, muscle, vein or artery.** Every bleeding rate is therefore S, tied to R where the table says so.

| Number used | Basis | Grade |
|---|---|---|
| Drop 0.05 ml; falls at most 7.65 m/s | [MacDonell 1971](https://ojp.gov/pdffiles1/Digitization/1747NCJRS.pdf): 0.0495 to 0.0516 ml, 25.1 ft/s | A |
| Drops off weapons 0.037 to 0.12 ml, small off a sharp point | [Dripping from weapons](https://www.phfscience.nz/digital-library/blood-drop-size-in-passive-dripping-from-weapons): 4.15 to 6.15 mm | R |
| Stain on something smooth up to 19 mm; height says little above 2 m | MacDonell: 15 to 19 mm on smooth card. Our curve below 2 m | A; curve R |
| Stain on sand 10 to 12 mm from 0.3 to 1.5 m | Spread grows with the quarter power of the Weber number, [drops on sand](https://ar5iv.arxiv.org/html/1502.07103) (2.8 mm drops, other liquid). Size and share of blood in soaked sand (0.32): nothing on blood in sand found | S |
| Cast-off: 17, 3, 0.8 microlitres at 5, 9, 14 m/s, along the path of the point | Size goes with 1/speed: [Keele](https://eprints.keele.ac.uk/6729/). Leaves the point along its path; knives swing at 12.6 to 14.5 m/s: [Swansea](https://cronfa.swansea.ac.uk/Record/cronfa40975/Download/0040975-13072018092208.pdf). The factor 0.016 S. MacDonell's slow cast-off (5 ft/s) does not fit Swansea | R, D |
| Cut 2 mm deep stops in 7 to 8 minutes, at rest | A cut 10 x 1 mm stops [within 8 minutes](https://www.ncbi.nlm.nih.gov/books/NBK537233/); median [424 s](https://pmc.ncbi.nlm.nih.gov/articles/PMC7008283) in healthy people | R |
| Skin 0.004 ml/s for each cm of cut; graze 0.0006, stops in 90 s | none | S |
| Muscle 0.016 ml/s for each square cm of cut | Working thigh muscle gets [98 ml a minute per 100 ml](https://pmc.ncbi.nlm.nih.gov/articles/PMC1190975); 1 cm of it is taken to drain into the cut | R, weak |
| Scalp 5 times other skin, half longer to stop | [StatPearls](https://www.statpearls.com/point-of-care/36281): copious supply, can lead to shock. Words only | S |
| Arteries: thigh 6, neck 8, upper arm 3, forearm 1.2 ml/s, falling to a third; veins 0.5 to 3 | Only a check on size: pigs with 2 to 3 cm of femoral artery and vein cut out lost [1.06 kg](https://pmc.ncbi.nlm.nih.gov/articles/PMC3786550) untreated. Ours: 650 ml from the thigh in 5 minutes | S |
| Pulse 2.9 a second, up to 0.45 of the flow | Boxers sparring at [about 178](https://pmc.ncbi.nlm.nih.gov/articles/PMC10858063). Strength of the beat S; pulsing itself is a [hard sign](https://litfl.com/trauma-extremity-arterial-hemorrhage/) of a hit artery | R, S |
| Belly stab lets 12 % of its blood out, chest 35 %, limbs 55 to 60 % | [Narrow slits bleed less](https://www.forensicmed.co.uk/wounds/sharp-force-trauma/stab-wounds/) because their edges lie together. Shares not measured | S |
| Stab as long as the blade is wide, less 1.5 mm; two pointed ends (two edges) | Same page: shrinks by up to 2 mm; twisting makes V shapes | A |
| Gape 9 % of the length along the skin's lines, 32 % across, at most 30 mm | Direction: [along gapes less](https://maths.universityofgalway.ie/~destrade/Publis/destrade_39.pdf), tension about 5 to 1. One stab was [39 mm long, 15 wide](https://pmc.ncbi.nlm.nih.gov/articles/PMC9375752). Hunt 2003 found gaping does not follow the lines well | S, D |
| Trident: three holes 5 cm apart | Ephesus, skeletons.md | R; hole of 9 mm S |
| Blood gels after about 4 minutes; drying goes inwards from the edge | [Pools](https://link.springer.com/10.1038/s41598-021-90954-5): clots after "several minutes"; [drops](https://arxiv.org/html/2402.12334v2): edge gels in the first fifth of the time, colour turns at two thirds | R |
| Thin layers dry in 5 to 10 minutes, a bead in 30, a pool in 4 hours | Bead: [half an hour](https://pmc.ncbi.nlm.nih.gov/articles/PMC7248111). Pool of 5 g: 6 h 18 min at 37 C. Thin films, sun, sand, cloth: not found | bead A, rest S |
| Colours: bright red, darker as it gels, brown to black | Order from the pool papers. Blood [browns at first quickly](https://pmc.ncbi.nlm.nih.gov/articles/PMC3137592), but over hours: within one fight only gelling and drying darken it. Values by eye | S |
| A run of 0.02 ml/s and 4 mm wide is 0.18 mm thick and flows 2.8 cm/s | Film under gravity, 4 mPa s. Real fronts creep; no experiment on skin found | R |

What a forensic examiner should see: the lips of a cut stay pale for a moment; an 8 cm cut 2 mm deep drops about once in 2 seconds and has all but stopped after 5 minutes; a deep one without a vessel gives 2 to 5 drops a second at first; a pulse only where an artery is met (chance by place, fixed by where the blow lands).
Not opened or without numbers: the Southern Medical Journal paper on scalp wounds and shock (abstract only), Rosendaal 1992 on bleeding times (catalogue page only), the table of absorption of whole blood (Bosschaart 2014, cut off), the axillary artery model in JoVE (empty), the skin retraction paper of 1977 (abstract only).
Model limits: the depth of the vessels, the chances of meeting them and the shares are one number for a whole part of the body; the lines of the skin assume an upright man, on arms they are unknown.
## Drops in the air
src/gore_air.js. Looked at with tools/gore/air.html (`g.film('slash', 'eye')` lays pictures 1/60 s apart side by side; `?post` adds the finishing steps), tested by `node tools/gore/air_check.mjs`, WebGPU by `node tools/gore/air_gpu.mjs`.
- A drop is known whole when it is born: place, speed, drag (from its size), end. The processor and the vertex shader use the same formula. When its time is up, `land` or `hit` is called once; if the store of 400 is full the oldest lands at once. Blood is never lost: what lands adds up to what was thrown.
- `fling(at, dir, speed, ml, spread, { cut, axis, len, path })`. dir: way of the edge, speed: of the edge in m/s (8 to 12), spread 0.2 to 0.5. Missing fields fall back. A slash gives rows of drops along dir, `cut: 'thrust'` or `'fork'` a few drops back against axis. Call it for a thrust when the blade is drawn, not when it goes in.
- `cast(tip, dir, speed, ml, axis)` once in a swing, at its fastest, with the speed of the point. `spurt(at, dir, ml, strength)` once for each beat; it never lands more than 0.4 m off. `fall(x, y, z, vx, vy, vz, ml)` for a single drop.
- `against([{ a, b, r, man }])`: capsules in the world, read when drops are born; keep the arrays and change their numbers. A capsule in which a drop is born does not catch it, so the wounded man may be in the list.
- One for each ctx, counted like the sand. The land and hit of the first caller hold, and every user passes dt once a picture. Pass the slowed time of the fight: in a held blow the drops then hang as beads instead of streaks.
- In a real cut most of what is seen is over in a tenth of a second and little of it is seen at all; the blood that tells is what runs afterwards. Keep to these amounts (S, by eye at 1.2 to 1.6 m, a drop of 2 mm is 0.004 ml, of 4 mm 0.034 ml):

| event | call | ml | speed | spread |
|---|---|---|---|---|
| graze | fling, cut graze | 0.03 to 0.1 | edge, 6 to 8 | 0.3 |
| slash, shallow (depth below 8 mm) | fling, cut slash | 0.2 to 0.4 | edge, 8 | 0.3 |
| slash, middle (8 to 20 mm) | fling, cut slash | 0.6 to 1.0 | edge, 9 | 0.35 |
| slash, deep (over 20 mm) | fling, cut slash | 1.4 to 2.0 | edge, 10 | 0.4 |
| thrust, when drawn | fling, cut thrust | 0.1 to 0.25 | any | 0.35 |
| fork, when drawn, each tine that went in | fling, cut fork | 0.05 to 0.1 | any | 0.3 |
| death thrust to the throat, when drawn | fling, cut thrust | 0.4, and spurt from then on | any | 0.45 |
| artery: throat | spurt, each beat, 6 to 10 beats | 2.0 falling to 0.4 | strength 0.9 falling to 0.2 | |
| artery: thigh, upper arm, deep | spurt, each beat, 8 to 15 beats | 1.4 falling to 0.3 | strength 0.7 falling to 0.2 | |
| bloody blade, event through | cast | 0.1 to 0.25 | point, 7 to 10 | |
| later swings of a wet blade | cast | half of the last, none after three | point | |
| drip off elbow, fingers, wound | fall | 0.05 (0.03 to 0.07) | 0 | |
| drip off the point | fall | 0.03 | 0 | |
## Sand
`src/gore_sand.js`, numbers at the top of the file (all S). No mesh in the scene (`mesh` is null): one picture of 26 m of ground (2048 x 2048, two bytes, 11 MB with its smaller copies, texels 2 mm in the middle, 7 mm at 2 m, 16 mm at 5 m) holds how much blood lies where and how fresh it is. The sand of `materials.js` reads it three times (`spilled`), so the grains break the edge, prints and shadows lie over the stain, and a wet pool mirrors sun and sky.
- Store: 6144 marks of 48 bytes. When full, old drops that lie together become one mark of specks with the same area, far ones first. Stains farther than about 11 m from the middle are not drawn, but come back when it moves there.
- Drawing: at most ten times a second and only while there is blood. New marks go on top; a growing pool, fresh drops and in turn one of 64 parts are drawn afresh, all of it when the visitor has moved 1.3 m.
- `drop(x, z, ml, vx, vz, height, wait)`: speed along the ground when it lands, metres fallen, seconds until it lands (0 for drops of gore_air.js). Drops on one place become a pool from 0.45 ml.
- `pour(x, z, ml)`: as often as wanted with what came since. Wet skin only while more comes than the sand drinks. A pool that was trodden takes no more, a new one starts on it.
- Prints, furrows, rakes and falling bodies: `makeTracks().add` calls `ctx.sandBlood.mark(...)`, so nobody else has to. `foot()` is only for places without tracks: do not call both. `scuff()` presses a furrow into the tracks, which then calls `mark()`.
- `tick(dt)` once for each user and picture, as before. `clear()` at the start of a bout.
- Test: `PAGE=tools/gore/sand.html node tools/shot.js dir "a=g.pool(30); g.look(0, 2)"`; WebGPU: `node tools/gore/sand_gpu.mjs out.png`. A ground that does not use the sand material (tools/fight/marks.html) shows no stains.
## Kit
`src/gore_kit.js`, joined to a man by `marks.js` (`marks.kit`). All numbers are S.
- **Weapon.** A picture of its own (0.8 mm a cell, two halves for the two sides), laid flat along the part that cuts, worked out on the processor: a film that stays, and up to 44 drops that creep to the lowest point, or outwards when the weapon is swung hard, gather at the edge and fall. `blade(hit)` reads `cut`, `depth`, `k` or `wound`, `len` and `dir` (which edge). `blade(0..1)` counts as one stab. Blows add up.
- **Cloth, leather, metal, shield.** One picture for each of the kit's own pictures (`worn`, `arms`, `board`, `helmet`), in the same uv, because no two pieces share a place there. The net does repeat itself and is left out. Red is the thickness, green the moment it became wet: drying costs no drawing. Brushes are given in metres on the piece and painted by the graphics card (MAX blending) at most 12 times a second, only while something grows or runs.
- Brushes and searches use the `_lod` form of a piece. It has the same uv, so near and far show the same marks and nothing pops.
- Linen is told from leather and bronze by brightness and metal: `LINEN` in `hero_body.js` for the processor, the same rule in the shader. A soak on bronze or leather goes to linen within 5 cm, or else runs down.
- **Scratches.** At most 12 lines for each picture, sharp at any distance; when full the smallest gives way. Bronze gets a bright line, a painted board pale wood round a dark cut.
- `drips` holds what fell in the last `step`, also with `vx vy vz` when it was thrown off a swung weapon. Read it straight after `step`; the objects are used again.
- `soak(at, ml)` returns false when there is no cloth within 7.5 cm. Call it again with small amounts while a wound bleeds.
- Test: `g.stab g.slash g.hang g.eye g.cut g.mark g.toShield g.splash g.soak g.board` in `tools/fight/marks.js`; `KIT=1` in `marks_gpu.mjs`; `at T gore stab|slash|drops` in `film.mjs`.
