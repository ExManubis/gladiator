# People library

`src/people.js` draws people in the dress of AD 95: 26 spectators and staff, 6 gladiators. It works in WebGPU and in WebGL 2.

## Use

```js
import { loadPeople } from './people.js';
const people = await loadPeople(ctx);              // ctx: scene, bytes (light.bin), mats.bronze.envMap, updates
const m = await people.makeInstanced('citizen1', 'mid', 200);   // one draw call, one outfit, one level
m.setPerson(i, { x, y, z, yaw, clip: 'sit_talk', phase: 3.1, speed: 1, scale: 1, skin: 1, hair: 1, cloth: '#e8dcc0' });
m.touch(); m.bounds(); ctx.scene.add(m);           // touch() after a change, bounds() once everyone is placed
m.play(i, 'up_cheer', people.clock.value); m.touch(i, 1);       // blends over 0.35 s on the GPU

const far = await people.makeImpostors(40000);     // everyone far away, all outfits, one draw call
far.setPerson(i, { x, y, z, yaw, outfit: 'poor1', state: 'clap', phase, cloth, skin, scale });

const f = await people.makeFigure('murmillo');     // one gladiator. lod 'hero' by default
f.place(0, 0, 4, Math.PI); f.play('advance'); ctx.scene.add(f.mesh); // each frame: f.travel(dt)
```

- **Origin and seat.** The origin is on the floor below the hips. At yaw 0 a figure looks along +z. A seated figure expects the top of the seat 0.44 m above the origin and its front edge just behind the knees, about 0.28 m in front of the origin. Standing clips of the `seat` group step 0.26 m forward, off the bench. For another seat height add the difference to `y`; the feet then float or sink.
- **Outfits.** `people.outfits[name]` has `label`, `grade`, `seated`, `clipNames`, `lods`. Textures and meshes load on first use, so a level nobody asks for costs nothing.
- **Tints** multiply the painted cloth: white leaves it alone, 0 to 2 per channel. Give togas only slight tints, they were white. `cloth2` is the inner garment. `skin` and `hair` are brightness.
- **More faces (new).** `face: 0..1` in `setPerson` moves the face towards a second face, made for each outfit. 0 is the first face and the default, 1 the second, values between are mixtures. So 32 outfits give 64 faces. `mid` and `hero` only; `far` keeps the first face.
- **Hair (new).** `hair` is a number (brightness) or three numbers that multiply the outfit's own hair colour, up to 64. `cut`: `full` (default), `short` (clear nape), `thin` (bald crown), `bald`. Works in every level; the far crowd in `src/crowd.js` has the same. Colours and shares are guesses (HAIR, CUTS in `src/crowd_seats.js`). Beards keep their painted colour.
- **Dirt (new).** `grime: 0..1` dulls skin and cloth. Default 0. Use 0.3 to 0.7 for poorer seats and slaves, 0.2 to 0.4 for gladiators after a fight.
- **Blinking** runs by itself, out of step between neighbours. The mouth opens in the talk, cheer, fist and wave clips.
- **Time** is `people.clock` in seconds. It advances through `ctx.updates`. Nothing runs per person on the CPU.
- **Light** comes from `softLight` in `src/materials.js`, like the building. The evidence view works.

## Levels

| level | triangles | use | what it is |
|---|---|---|---|
| `hero` | about 20,000 | under 4 m, and gladiators | 2048 px textures, photographed skin, hair on cards, lashes, wet eyes |
| `mid` | 2,500, or 4,000 in toga, stola or mantle | 4 to 18 m | 512 px textures |
| `far` | about 800 | 18 to 45 m | colour per corner, no textures |
| impostors | 2 | beyond 45 m | 8 directions, 2 heights, 8 poses, colour and direction pictures |

The far sheet is 4032 x 3010 px, cells of 56 x 70 px (41 px per metre). `impostor.py` draws creases and folds into the colour (FOLD, CREASE, LAP) and tilts the directions (TILT); `zoom` gives the poses with raised arms more room. Hair is stored as light and dark only.

Crowd levels: full figures to 6.5 m, light ones to 24 m, then pictures. For a visitor on the sand the first two rows are full figures up to 30 m. Darkness between bodies is worked out once for each person at the start (`shades` in `src/crowd.js`).

Impostor states: `idle`, `talk`, `lean`, `clap`, `cheer`, `stand`. They swap pictures, they do not blend. They get sun, shadow and tints but cast no shadow.

## Clips

- `seat` (outfits with `seated: true`): `sit_idle sit_talk sit_lean sit_clap sit_cheer sit_fist sit_wave stand_up up_cheer up_clap sit_down`
- `seat`, new: `sit_idle2` (13 s) `sit_idle3` (11 s, leaning forward) `sit_look` (17 s, eyes follow the fight). Mix them with `sit_idle` (9 s) and a random `phase`, then no row moves in step
- everyone: `stand_idle stand_idle2 walk point blow signal` (`blow` suits the musician, `signal` the referee)
- `fight` (gladiators and the referee): `guard advance circle strike cut block stagger fall appeal victory`

`strike cut block stagger` return to `guard`, `fall` goes to `appeal`, when `travel(dt)` is called. All clips are made up here, from pictures of the poses; none is recorded movement.

## Outfits and evidence

A attested, R reconstructed, D disputed, S guess.

| outfit | dress | grade | based on |
|---|---|---|---|
| `senator1` `senator2` | tunic with broad purple stripes, toga; `senator2` has the purple border of a magistrate | R | stripes and border are well attested in texts; the drape follows Flavian statues |
| `knight1` | narrow stripes, toga | R | same |
| `citizen1` to `citizen4` | plain toga over a tunic | R | Suetonius, Augustus 44; Martial 4.2 has all ranks at a show in white |
| `citizen5` | mantle of the Greek East | R | common on statues; his seat among the togas is a guess |
| `poor1` `poor2` | closed dark cloak (paenula) | R | Suetonius, Augustus 44 bars dark dress from the middle seats |
| `poor3` `poor4` | belted tunic | R | |
| `lady1` `lady2` | tunic, stola, palla, hair in high front curls | R | Flavian portraits. The stola was going out of daily use, so its presence is D |
| `woman1` `woman2` `woman3` | long tunic, mantle, pinned hair | R | |
| `emperor` | Domitian, about 44: purple toga with gold edge, broad stripes, gold laurel | S | a purple toga and gold crown are attested for his Capitoline games (Suetonius, Domitian 4), not for this place. The face is only roughly like his portraits |
| `vestal` | white gown and mantle, head veiled, purple edge | R | the Vestals had their own seats (Suetonius, Augustus 44). The exact veil at a show is a guess |
| `praetorian` | tunic, brown travelling cloak, boots, no armour shown | S | guardsmen near the emperor often went without armour; this set of clothes is a guess |
| `boy1` `boy2` | about ten years, toga with purple edge | R | freeborn boys wore it and had their own block of seats, with their tutors beside them (Suetonius, Augustus 44) |
| `sailor` | blue-grey tunic | S | fleet men worked the awning; this colour at this place is a guess |
| `attendant` | white tunic | R | |
| `musician` | tunic, curved horn (cornu) | R | the Zliten mosaic shows a band; its date is disputed, about AD 80 to 200 |
| `referee` | white tunic with stripes, staff | R | mosaics, most of them later than AD 95 |
| `murmillo` | crested visored helmet, large curved shield, one short greave, short sword | R | bronzes from the Pompeii barracks, before AD 79 |
| `thraex` | griffin helmet, small square shield, high greaves, curved sica | R | same |
| `hoplomachus` | plumed helmet, small round shield, spear | R | same |
| `provocator` | visored helmet, breastplate, one greave | R | reliefs |
| `secutor` | smooth helmet, small eye holes | R | the type is better known from the second century |
| `retiarius` | trident, net, shoulder guard (galerus), no helmet | R | a galerus was found at Pompeii. The look of the net is a guess |

Cloth colours other than white, dark and purple are guesses inside the range of ancient dyes. Faces are invented; none is a portrait.

## Limits

- Faces, togas, mantles and gladiators hold up from about 1.5 to 2 m in `hero`. Closer, eyes look a little fixed and the edges of folds look cut. Keep the visitor 1.5 m away.
- `mid` holds from about 5 m. `far` looks faceted below 18 m and has no wreath or curls. Impostors look soft below 30 m.
- Do not use `far` for gladiators with a shield: the painted front turns brown. Use `mid`.
- While somebody in a tunic stands up or sits down (1.5 s) up to about 50 cm2 of shin or knee can come through the cloth. Keep `stand_up` and `sit_down` of `poor1` to `poor4`, `sailor`, `attendant` and `musician` more than 6 m away.
- `sit_lean` lets 10 to 20 cm2 of thigh through the cloak of `poor1`, `poor2` and `praetorian`. In all other seated clips at most about 10 cm2 shows, mostly none (`poke.py`).
- Toga, stola and mantle wearers clap with the right hand against the left, which keeps holding the folds. They cheer with the right arm only. So do cloak wearers.
- A clip started with `play` blends in over 0.35 s of clock time. To begin in a pose use `set({ clip })` or `setPerson`.
- The legs of toga, stola and mantle wearers are left out above 0.3 m, so never show one lying down or with the cloth lifted.
- The net hangs from the hand and never opens. There is no throwing clip.
- `retiarius` holds the trident with both hands only in `guard`, `advance`, `circle`, `cut` and `block`.
- Two people in the same outfit share their folds. Vary `face`, tint, skin, hair, scale, clip and yaw between neighbours.
- All shields carry the same sun pattern. It is a guess.

## Seating the new figures

- `emperor`: the box on the short axis. `praetorian`: standing behind him (`stand_idle`, `stand_idle2`) or seated.
- `vestal`: the front rows opposite or near the box, a group of up to six. Use `face` and `skin` to vary them.
- `boy1`, `boy2`: in one block, with a `citizen5` as tutor beside every few boys. Their feet do not reach the floor from an adult seat. That is right.

## Rebuilding

Needs Python 3 with numpy, scipy, numba, pillow, embreex; the MakeHuman and MPFB2 repositories in `/tmp/people/dl`; and the npm package `ara3d-data` 1.4.0 unpacked in `/tmp/folk/ara` (paths at the top of `body.py` and `mhx.py`). Work files go to `PEOPLE_WORK`, by default `/tmp/folk`.

1. `cast.py name` settles the tunic, cloak or kilt on the body, standing and seated (about 1 minute). Then `garments.refine(name)`.
2. `lay.py name` lays toga, stola, mantle and veil over it, sheet by sheet, in the poses of the clips (1 to 3 minutes). Only for the outfits in its `recipe`.
3. `figure.py name` builds the levels and textures (about 1 minute). `head.py` supplies face, hair and lashes.
4. `meta.py` writes `people.json`. Always run it after a build, or meshes explode. `-hair` redraws the hair sheets.
5. `impostor.mjs dir`, `impostor.py dir`, `meta.py` redraw the far pictures. They need the dev server.
6. `poke.py [-v] [name]` looks for skin that comes through the clothes, in every clip.
7. `gpu_check.mjs out.png` draws every level through real WebGPU with Chrome's software adapter and prints errors.
8. `shot.mjs` with `view.html` takes pictures on a bare stage, in the sun and sky of the game.

`BONES` in `body.py` and in `src/people_clips.js` must stay in the same order. A clip may have a `toga` entry: another base and movement for those who hold their folds with the left arm.
