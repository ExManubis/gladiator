# Movement of the people on the sand

`tools/hero/moves.py` turns recorded people into `assets/hero/moves.bin` and `moves.json`; `src/hero_moves.js` plays them.

Build: `tools/hero/build_moves.sh`. Check: `check.py` (clips), `moves_check.mjs` (whole fights), `skin_check.mjs` (a model with other bones). Look: `tools/hero/moves_view.html?clip=murmillo/thrust`, `?fight=1`, `&body=people`.

## Format
- Every turn is measured from a T-pose (arms out, palms down, feet forward), so a clip fits any rest pose with the bone names of docs/HERO.md. x is his left, y up, z towards the opponent; the root is the ground between his feet.
- A picture is 81 numbers of 16 bits, 30 a second: 20 bones, weapon and shield as the three smaller parts of a quaternion; hip (3); each foot: ball x, height, z, heading, heel (5); bits (left foot stands, right foot stands, closing of each hand 0 to 31); distance of the left hand along a shaft.
- `moves.json`, for each clip: `at` first picture, `n` count, `loop`, `steps` [foot, start, length], `hit` second of the blow, `by`, `aim`, `meet` second at which a block is ready, `whoosh`, `speed` of the hand, `step`, `weapon`, `shield`, `both`, `finger`.

## Use
- `useMoves(await loadMoves())`, then `new HeroMan(kind, joints, gear)` where `new Man(...)` stood. Same orders, same fields. New: `man.eyes` (left, up, radians), `man.hooks` (called after each picture), event `whoosh`, bases `point`, `signal`, `cornu`, `procession`, moves `duck`, `hit1`, `hit2`, `stagger`.
- For a model of its own: `skin = new HeroSkin(bones, rest)`, `man = new HeroMan(kind, skin.joints, gear)`, each picture `skin.apply(man)`.
- `gearAt(man, 0 or 1, place, turn)`: weapon (grip; z along the blade, y to the palm) or shield (middle; z outwards, y up).
- `swinger(bone, options, set)`: a crest or strap that swings.

## What is known, and what is guessed
Nobody wrote down how gladiators fought. The movement is modern men, martial artists among them. Nothing here was checked against the literature again; the grades rest on general knowledge of the reliefs and of Junkelmann's trials with replicas.

| Thing | Grade | From |
|---|---|---|
| Left foot and shield in front, body behind the shield, knees bent | R | reliefs and mosaics; what a shield of 6 to 8 kg allows |
| Short thrusts past or over the edge of the shield | R | short straight blades; replica trials |
| Thraex reaches round the shield with his bent blade | R | the shape of the blade |
| Trident held in both hands | R | reliefs; its length |
| Hoplomachus with the spear at shoulder height | S | reliefs show several ways |
| Beaten man kneels, raises a finger | R | reliefs; the finger is often shown |
| Referee parts them with his staff | R | mosaics |
| Blows with the shield, leaning shield to shield | S | plausible, from replica trials |
| Speed, rhythm, footwork, all timing | S | the recorded men, slowed for the weight |

## How the fight is directed (2026-12-22)
- Before, the two circled at a steady 0.25 m/s and the step clips ran in slow motion. Now `footwork()` in src/arena_fight.js gives each man a short list of places: quick steps in, out, round or a dart, then a stand; the other answers 0.2 to 0.4 s later. A visitor who comes close makes them step away once, not drift.
- `beat()` in src/hero_moves.js spreads the speed of a blow and lets a weapon that struck stay for a moment. `jolt` is 2.4 times stronger; a man hit without a guard plays hit1 or hit2.
- `LEAD` 0.8 was measured: it gives the least dip of the hips in walks.
- Look: `node tools/hero/film.mjs out.jpg` makes a strip of pictures of a fight. HIT=1 starts at the next blow, HIT=hurt (miss, bash, grind) at the next of that kind, PRE=0.4 so many seconds before it.

## Measured movement (2026-12-22)
`node tools/hero/motion.mjs [seconds per pairing] [all]` runs the real fights without a picture, at 60 and 120 a second; `SEED=11`; `TRACE="A@60 murmillo 12 13"` prints every picture of one man. It ends with the worst moments, to be filmed with film.mjs. Before (60 s) → after (100 s), largest 1 % of the pictures unless said otherwise; m, s, degrees:

| type | slide mm | weight at lift | hip v | hip a | hip jerk | spin a | at change | foot a | tip v hit | miss cm | own body | statue s | sink cm |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| attendant | 0.00 → 0.98 | 0.56 → 0.68 | 1.39 → 1.66 | 12.9 → 24.0 | 1118 → 2863 | 79151 → 38075 | 30940 → 10752 | 40.7 → 40.5 | - → - | - → - | - → - | - → - | 0.97 → 2.80 |
| hoplomachus | 0.00 → 9.19 | 0.51 → 0.49 | 3.19 → 2.32 | 79.4 → 21.6 | 9344 → 963 | 81152 → 56944 | 37492 → 15298 | 53.5 → 20.4 | 2.47 → 2.28 | 7.17 → 9.89 | 3.36 → 1.16 | 0.45 → 0.55 | 3.08 → 1.84 |
| murmillo | 0.00 → 0.33 | 0.50 → 0.51 | 3.27 → 2.46 | 88.6 → 21.8 | 9241 → 1051 | 61879 → 44481 | 32067 → 11092 | 51.0 → 23.2 | 2.93 → 2.21 | 71.1 → 6.96 | 0.00 → 0.00 | 0.87 → 0.45 | 3.36 → 1.16 |
| provocator | 0.00 → 0.44 | 0.51 → 0.49 | 3.04 → 2.38 | 80.2 → 21.6 | 8597 → 1018 | 60535 → 54243 | 31251 → 10066 | 51.5 → 18.1 | 2.60 → 2.17 | 18.0 → 8.57 | 0.00 → 0.00 | 0.85 → 0.47 | 2.43 → 2.58 |
| referee | 0.00 → 0.00 | 0.50 → 0.50 | 0.96 → 1.28 | 14.3 → 9.13 | 1174 → 306 | 38022 → 17431 | 38942 → 8040 | 42.8 → 14.0 | - → - | - → - | - → - | - → - | 0.00 → 0.00 |
| retiarius | 0.00 → 0.24 | 0.50 → 0.51 | 2.72 → 2.72 | 91.0 → 23.2 | 9510 → 1089 | 92010 → 59086 | 30940 → 10245 | 45.6 → 27.4 | 3.22 → 2.35 | 7.98 → 1.21 | 10.2 → 9.63 | 0.48 → 0.58 | 1.83 → 4.65 |
| secutor | 0.00 → 27.6 | 0.51 → 0.50 | 3.77 → 2.66 | 93.2 → 22.1 | 13546 → 1127 | 67119 → 42288 | 32651 → 13632 | 54.6 → 26.9 | 4.12 → 1.58 | - → - | 0.00 → 0.00 | 0.54 → 0.28 | 4.98 → 1.99 |
| thraex | 0.00 → 4.87 | 0.50 → 0.49 | 2.64 → 2.43 | 82.4 → 21.6 | 8884 → 997 | 65441 → 48706 | 47385 → 28491 | 50.5 → 22.7 | 2.59 → 1.95 | 28.5 → 5.49 | 0.00 → 0.00 | 0.55 → 0.18 | 1.97 → 0.08 |

- Before, no foot slid because the hips snapped to wherever the feet were. Now the hips have weight, and a foot out of reach is pulled along for a moment; worst about 18 cm, the rear foot in a long lunge (secutor, retiarius).
- "own shield" of the first version was wrong: `fitShield` measured the plate askew (0.56 m half width where 0.31 is right). HeroMan now measures it along its own axes, which also moved every aim point on the shield.
- "weight at lift" stays near one half in fighters: they step out of a wide stance by falling into the step.

### How the runtime moves him
- Travel: `acc` is limited in size and in its change; speed is held back when the hips are further from a planted foot than a leg allows.
- Steps outside a walk: `plan()` picks the foot, moves the weight (`load`), then lifts (`lift2`); where it lands follows from the travel (`aim`, `stop`). The clip follows the feet. The front foot is kept free for a blow; the rear one closes up; after the lunge the front foot goes back first. Small turns pivot on the ball.
- Change of clip: the difference dies away with the speed the body had, slower in trunk and hips than in the arms (`carryOver`, `settle`).
- Hips: filtered in the world with limited force. Knees and elbows keep their side (`poles`). Head: held still in the world (`face2`), eyes on the opponent. He leans into his acceleration (`tilt`).
- Second hand on a shaft: takes hold and lets go over 0.2 s.

### Wounds, dodges, shoves and the clinch
`node tools/hero/blows_check.mjs [seconds per seed] [seeds] [list]` measures all of this without a picture. Before → after, 150 s, 3 and 4 seeds:

| | before | after |
|---|---|---|
| wounds whose weapon passes through the shield | 36 of 38, up to 30 cm | 6 of 59, up to 6 cm |
| dodge: weapon to the place where the chest was, step back / slip (median) | 0.70 / 0.72 m | 0.08 / 0.10 m |
| dodge: weapon to the nearest joint, step back / slip (median) | 0.83 / 0.55 m | 0.16 / 0.15 m |
| dodge begins before the hit | 0.33 s | 0.22 s |
| reaction at the wrong height | 4 of 39 | 5 of 66 |
| neither man moves after a wound (median) | 0.52 s | 0.03 s |
| shove: top speed of the hips after the contact (median) | 0.25 s | 0.08 s |
| shove: the shield leans at most | 34 degrees | 24 degrees |
| clinch: hips ahead of the front foot (median) | 10 cm | -8 cm |

- Wounds: at the start of the blow the pair chooses the way past the shield that needs least (over the rim, under it, past an edge). From 0.36 s before the hit the shield is carried out of that line (`Pair.part`), often because he guards the wrong height; what is left is cleared after both have moved (`Pair.rim`). The attacker draws back along the blade.
- The reaction follows the real height of the point (`woundOf`), not the plan.
- Dodges: the attacker aims at where the chest was when the dodge began. A long weapon in front of the man who gives way is turned aside by the shield that comes on (`Pair.swept`, `Pair.aside`).
- After a wound the hurt man gives ground, the attacker follows or goes back to his guard within 0.3 s.
- A shove (`pushed`) has its own curve of speed: full after 0.05 s, then falling. `upright` holds the shield.
- Clinch: first a step of the front foot (`press2`), then the hips; after that the two strain in turn, 1.1 to 1.7 times a second.
- `stood`: nobody walks away from a foot that still stands; worst slide over six seeds of motion.mjs 113 mm before, 68 mm after.

### Style of each type
`STYLE` and `BLOWS` in src/arena_fight.js: numbers and phrases only. Murmillo and secutor press behind the shield; the retiarius circles wide, darts and runs; thraex circles and hooks round the shield; hoplomachus keeps the distance; provocator is measured and trades thrusts. All of it is graded S: a reading of the equipment, not a source.
A blow on a shield slides off along the plate in about one case of four (`glide`).
Clips used when they exist: moves `thrust2`, `low2`, `over2`, `cut2`, `hook` (fall back through `PLAIN`), `feint`, `step`; loops `bounce` (idle of the light types), `dash` and `flee` (steps faster than 1.25 m/s, with `steps`).

## Reactions, going down, the end (tools/hero/moves_react.py)
- For every type: hitHead, hitBelly, hitArmR, hitLegL, hitLegR, foiled, voidBack, slipLeft, slipRight, pushed, hook, edge (not retiarius), downBack, down, downUp, downGuard, dropKnee, riseGuard, limp, spent, limpwalk, spentwalk, deathblow. Once: all/takeblow, all/lieface, referee/stepIn, holdBack, resume, retiarius/netCast, netHaul, secutor/caught, tearFree. They are laid on `stance(kind)`, so a new guard carries through at the next build.
- Fields: `path` [second, left, forward] every 0.1 s and `travel`, its end: the way of the root, in metres. The feet of the clip are relative to that moving root. `raw`: feet are to be taken from the clip as they are (lying, sitting, kneeling). `ready` cocked, `hit` the blow, `free` from when a new order may cut in, `open` [from, to] when he can be hit, `pull` [from, to] when the rim gives way, `land` seconds at which the body meets the sand, `mark` where the point arrives, `trident: 'left'` the trident is in the left hand alone and stored as the shield.
- `path` and `raw` need two additions in src/hero_moves.js; tools/hero/react_check.mjs holds working versions of both. Without them he steps on the spot, and lying men get standing feet.
- Order: downBack, base down, downUp, base downGuard, riseGuard. Or dropKnee, base downGuard. takeblow, then base dead (all/lieface), weapon and shield dropped before.
- Look: `python -I tools/hero/react_sheet.py out.jpg kind/clip[:from:to:count]`; numbers: `node tools/hero/react_check.mjs [word]`. check.py does not know `path` and calls those feet sliding.
- Grades: all of this is S. Net thrown with the right hand and trident kept in the left: a guess from the gear. Beaten man on one knee, blow from above into the neck: R for the posture on reliefs, S for the movement.
- Recorded men: ACCAD Male2 (E3, E6, E7, E10, E12, E16, E19, E20, E21, A7, D2, D13, D14); CMU 77_02, 90_18, 105_10, 105_24, 113_21, 139_19, 140_01, 140_06, 140_07, 140_09, 141_11.

## Third round: weight carried through (2026-12-22)
- Cuts go on after they land: `strike(through=dict(w, aim, way, waya, turn, over, rest, c))`. `w`, `aim`: how far wrist and blade travel on; `turn`: how much more the trunk turns; `way`, `waya`: another road home. thraex/cut carries the point 45 cm down and across and turns the trunk 22° more; cut2 and over the same way, the swordsmen's over lightly. `stay`: how long a thrust stands still (0.02 s, hoplomachus over 0.05).
- thraex/hook: the hand goes out and forward, then the wrist turns in, so that the point comes round the rim: at the hit the hand is at x -0.55, z 0.80, the point at x -0.24, z 1.19.
- `kind/press`: loop of 1.7-2.2 s for shield against shield, three heaves, feet planted. hoplomachus/brace: spear about 16° from level.
- `kind/kneelDown` (1.3 s) and `kind/kneel` (loop): the rim stands on the sand and he hangs on it. Hoplomachus has the shield on his knee and the spear's butt planted, the retiarius leans on the trident.
- `all/rise` (1.73 s, recorded Male2_D13): trunk forward, hand on the knee, hips over the front foot, a closing step; ends on people/tired. It was kneelDown backwards.
- hitHead, hitBelly, hitArmR, hitLegL, hitLegR, foiled: the body gives, steps, and `regain()` brings the guard back.
- `past_body()`: the butt of spear and trident passes beside him, not through him (own clips: 11.9 cm before, now under 2). `grasp()` keeps its bearing when a shaft goes through upright; hands no longer spin there. `second()`: the left hand slides back along the trident before its arm is straight.

Lines for src, tested on a copy with all four checks; the clips also work without them, but then `press`, `kind/kneel` and `rise` going forwards are not seen:
```js
// hero_moves.js, base(k)
kneel: FIGHTERS.includes(k) ? [`${k}/kneel`, 'people/walk', `${k}/kneelDown`, 'all/rise'] : ['all/kneel', 'people/walk', 'all/kneelDown', 'all/rise'],
kneelBare: ['all/kneel', 'people/walk', `${k}/kneelDown`, 'all/rise'], appeal: ['all/appeal', 'people/walk', `${k}/kneelDown`, 'all/rise'], press: [`${k}/press`, `${k}/carry`],
// hero_moves.js, choose(), where he gets up
const c = M.get(from[3] ?? up), own = !!from[3]; this.intro = { clip: c, t: own ? 0 : c.time, rate: own ? 1 : -1.3, to: null }; this.enter(c, this.intro.t, 0.16);
// arena_fight.js, bind, instead of the two setBase
for (const m of [A, B]) m.setBase(m.names?.press ? 'press' : (m.press ??= this.lean(m)), 1);
// arena_fight.js, down(): when he lets go of the shield, and again after the finger instead of setBase('kneel', 0.35)
if (B.hasShield) B.release(1); else { B.net = 1; B.left(0); } B.setBase(B.names?.kneelBare ? 'kneelBare' : 'kneel', 0.3);
// arena_fight.js, pointOn(): the hook has aim 'rim', a point 0.16 m behind the edge
[u, v] = aim === 'high' ? [0.12, 0.5] : aim === 'low' ? [0.1, -0.35] : aim === 'side' ? [0.45, 0.4] : aim === 'rim' ? [0.7, 0.1] : [0, 0.05], d = p.front - p.sag * u * u + (aim === 'rim' ? -0.16 : 0.012);
// arena_fight.js, where shields give way: the sica may pass the rim
const hooks = (m) => m.kind === 'thraex' && m.act?.name === 'hook' && m.t > 0.2 && m.t < 0.66, q = hooks(a) ? 0 : a.yield(b), r = hooks(b) ? 0 : b.yield(a);
```

Measured (motion.mjs 20): worst foot slide 52.5 mm without the lines, 57.4 with them (44.8 before); clinch gap median 2.8 cm, nine in ten under 8.3; attendant's hips 55 m/s² (152 before); blows on shields: nine in ten within 8.4 cm (11.3 before), 11.1 with the lines.
Still open: the retiarius' left forearm spins up to 5700°/s for a moment when a slip follows a thrust (the change of clips and the hand on the shaft in hero_moves.js; 700 inside the clips); weapon through own body up to 8 cm in the running fight; the attendant's foot still jumps in the rake walk, since the first step from a wide stand is out of the leg's reach; secutor's calf in the retreat not touched.

## Fourth round: feet, shields and answers (after a strict look at the strips)
Measure: `node tools/hero/lead_check.mjs [seconds] [seeds] [list]`; `CLIPS=<folder>/` for other clips, `TRACE="seed place from to"` for the feet picture by picture.
- Block and parry clips had not played since 2d40b68: the line stood behind a comment. Mind the long lines: `//` swallows the rest.
- Passing blows: a clip with `lead: 1` (`thrust2`, thraex `cut3`) lands with the right foot in front. `Pair.pass` picks one for `PASSES` of the sword blows, if the kit has it.
- Feet: the rear foot closes up before a long lunge (`gather`, from `Pair` through `carry`); the hips give way, not the feet (`tether`, `pull3`); trunk and hand reach for the rest (`short`). No step wider than 1.02 m in a blow, 0.84 m otherwise. `bend` corrects a leg whose knee turned.
- Shield up: `HEAVE` limits the lift to 0.2 m for a blade that goes under it; otherwise the blade goes past an edge. Large shields stay at the brow in `high`.
- `jolt(x, y, z, k, at)`: with `at` (the point of the weapon, in the world) the plate turns about its middle: pitch from the height of the blow, yaw from its distance to the side. Without `at` as before (src/fight). A hook only pulls open.
- Clinch: the two walk in, `met` only with less than 5 cm between the plates, then `touch` keeps them together. `pushed` ends after 0.45 s.
- Parry: `shaftTo` brings the shaft to the blade; a low blow is dodged instead (`begin`). A side slip to the left is not played against a passing thrust (his trident would go through the shield).
- `Pair` aims 6 cm nearer when a shield answers, 12 cm for `drop`: that man sinks and gives way.
## Fourth round: passing blows, recovery, living guards (2026-12-23)
- **Passing blows.** `thrust2` of murmillo, secutor, provocator and thraex and `thraex/cut3` carry the right foot past the left (`lead: 1`, values in `PASS`): in the clip it stands about 27 cm ahead at the hit, hips turned 56°, the left foot firm. The foot comes home lifted, heel first off the ground. The hoplomachus keeps his spear stance.
- **Recovery (`strike()`).** From hit+0.04 s the hips go back 12 to 29 cm within 0.3 s; the trunk rises first (from hit+0.02), then the arm, then the shield covers, then the feet (hit+0.24 on). After a cut that is drawn through the shield waits until hit+0.34, or the blade would come home through it; `cut3` has its own way home for the same reason.
- **Guards.** `WAIT` and `waiting()`: shifts of weight, small irregular movement of blade and shield, breath in the shoulders (`Move.heave`), glances; each type has its own values.
- **Weapon in the fist.** The place of the grip was right (kit and runtime agree within 2 mm); the shaft lay up to 42° slanted in the fist. `SHAFT` is now 26 (swords, spear), 24 (sica), 12 (trident). At the top of `over` the blade stands up instead of pointing at the viewer.
- **Left over from round three.** `kneelDown` lifts its feet earlier and no longer slides; the rake walk has a narrower stand and toes that come down in time (foot 917 to 119 m/s²); a leg in the air is never pulled straight, so the secutor's calf no longer spins; the retiarius' rear hand reaches less far.

Needed in src: `this.moving = null` as soon as a blow is on (`hero_moves.js`), else the step in progress keeps the feet of the guard and the right foot never passes; `thrust2` and `cut3` in the phrases of `arena_fight.js`; the slowed recovery (`A.speed = s * 0.25`) only for a moment after the hit, and the speed restored when the exchange ends.

Measured: with the fight code of that day (not yet joined) 55 to 61 % of the sword blows pass, right foot 35 to 52 cm ahead (median by type); without its `moving` line the passing does not show. motion.mjs 20: worst slide 32 mm with the src of this branch.
Still open: blade through own shield at the hit in some low blows (secutor up to 31 cm; the old clips do the same under the same code, it is the steering of the point to the target); the retiarius' left forearm and the forearm in some thrusts still turn 2000 to 3900°/s for a moment.

## Fifth round: weight, distance, waiting (2026-12-23)
Measure: `node tools/hero/crit_check.mjs [seconds] [seeds] [list]` gives the nine points below as numbers; `TRACE="seed place from to man"` shows one man picture by picture.
- **Two fights keep apart** (`APART`, `Pair.other`, `apart`, `room` in arena_fight.js). No place near the other pair is chosen; below 6 m both men go home together, below 5.5 m the whole pair slides away at one speed, so that no blow misses for it. A hurt man with the other fight behind him gives ground slantwise. src/fight/bout.js: `fence` also keeps 4 m from the men of another pair.
- **Shields have weight** (hero_moves.js). `heft` spreads what a blow gives over 0.13 s (scutum) or 0.05 s (small shield) and turns less, pushes more; `steady` caps the lean at 25° in all; `pry` opens the shield at a hook for 0.31 s.
- **Feet** (`plan`). The front foot follows once the stance passes 0.75 m or the hips are far behind it. After a passing blow that is beaten aside the rear foot comes up at once. `pushed`: rear foot, front foot, rear foot (`caught9`, `f.goal`). To set down a foot in the air early, start its step anew: shortening `T` alone makes it jump.
- **Waiting** (`man.wary`, seconds; the fight sets it each step). While it is above 0 the man does `DEEDS` (probe, circle, reset, line, level), chosen by `ALIVE`; `answers` lets him react to a man who comes on. src/fight may set `m.wary` for its men too; so far only its referee does.
- **Clips** (moves.py). `OTHER`: a second, low guard of the thraex. `defend(..., most)` limits how far the hips go back. Cuts go further through. Referee: no hand on the hip, `referee/lean` for the clinch. After a wound `cut2` waits until the blade is clear of the board.

Before → after: nearest men of two fights 0.45 → 5.0 m; scutum lean median 29.9 → 21.0°, nine tenths of it in 0.05 → 0.12 s; front leg left behind 19 → 6 a minute, longest 0.60 → 0.27 s; thraex upper arm 24 → 57° below level; `cut3` hand 15.6 → 29 cm by hit + 0.15 s; hook opens 22 → 41° for 0.23 s; referee's hips 29 → 38 to 49 cm a second.
Still open: low blows on a man who sinks end short (nine in ten within 12.8 → 16.5 cm); a wounding `cut2` cuts the rim of the shield by up to 9 cm for a few pictures; the shield of a shoved man comes only to 42 cm from the breast; the hook draws the shoulder 8 cm, not 10; single foot slides of up to 14 mm when a provocator walks into the clinch; retiarius against secutor 43:29 (35:37 before, 72 bouts).

## Sixth round: contact and consequence (2026-12-23)
Measure: `node tools/hero/hits_check.mjs [seconds] [seeds] [list]` gives points 1 to 8 as numbers (`ONLY=free` or `forced`, `SORT=hit`); `node tools/hero/knee_check.mjs [seconds] [seeds]` measures legs against the man's own board, src/fight bouts included. `tools/hero/film.mjs` takes `BEATS=` and `WHEN=` to start at a kind of moment. `tools/hero/gear_dump.mjs` writes `real_gear.json`, the plates of the real kit, for the checks.
- **Boards stand as the clips say.** The painted shield leaned 22° against the plate that the code reckons with (`LEVEL` in src/hero.js). That was why knees came through and points stopped short. A plate (`boardOf`) has `front` without the boss and `boss` beside it; whoever wants the boss adds it (a shove, src/fight/play.js).
- **Knees** (`wants`, `knees`, `kneeWay`, `kneeTo` in hero_moves.js). Knee and shin are capsules against the curved plate: first the board goes forward and up, then the knee turns outward.
- **Points meet the board** (arena_fight.js). In the last 0.32 s the goal is the plate as it stands (`markOn`, `pointOn`), then the point stays for `STAY`. `follow(m, p, dt, most)` caps the speed; without the cap the arm snaps. `still()` measures the reach of a clip with the man's net, cross and grip set aside; the result is kept, so a wrong first measure stays wrong.
- **Head wound**: head thrown back, shoulders after it, guard back at 0.8 s. **Parry**: the shaft steers to the blade from 0.24 s before the hit and drives it aside. **Beaten aside** (`foiled`): the front foot comes home at once, but only if the leg behind has `SPARE` metres left, or the foot behind slides. The other man answers (`BACK`).
- **Hook**: stays on the rim (`HOLD`), the board stays open (`OPEN`), the next blow starts 0.15 s after it and wounds in half the cases (`WON`). **Net**: haul at 0.16 s, one stumble (0.36 to 0.78 s), jerks every 0.36 s. A stumble faster than 0.85 leaves the net hanging in front of him.
- **Dropped board** (`topple` in arena_man.js): stands on its rim, falls faster and faster, rocks once. **Arm wound**: the long shaft is drawn back first (`draw`).

Before → after (medians unless said): knees through the board 26.85 → 0.07 % of pictures; point to the board 10.5 → 1.2 cm, within 5 cm 2 → 94 %; head back at 0.08 s 0.7 → 25°; guard after a head wound 0.47 → 0.80 s; blade aside 29 → 32 cm; hand home 0.45 → 0.35 s, counter lands 0.87 → 0.52 s; blow after a hook lands 1.13 → 0.53 s; trunk under the net 0.4 → 1.3 swings a second; shield falls in 0.27 → 0.77 s; spear through the other's board after an arm wound 29.6 → 11.6 cm, for 0.02 s.
Still open: worst foot slide 1.04 mm in motion.mjs (0.71 before), and single slides of 20 to 25 mm when a provocator walks on after `thrust2` (18 before, and seen more often now); the point leaves the board again after about 0.05 s; the first thrust into the net comes only after 1.7 s; one foiled front foot in ten starts home only after 0.5 s; low blows of the provocator and `cut3` still miss by up to 8 to 15 cm; a head wound takes three steps, not one. About 8 % more time per picture.

## Seventh round: shafts, living hands, clear ground (2026-12-23)
Measure: `node tools/hero/weight_check.mjs [seconds] [seeds] [list]` gives the eight points below as numbers. 394 clips (six new: `hitChest` for each type).
- **Nobody walks into a point** (arena_fight.js). Before a man with a shield steps in on a long shaft he beats it aside: `beat`, `batter` (board out within 0.1 s, then `knock` on the shaft, hands and shoulders go with it). `swept` and `aside` hold it `ASIDE` metres clear. `fend` stops anybody at the points when they have not been beaten aside (`LANE`: half the width in which a shaft counts as in the way).
- **Long shafts have mass** (`MASS`, `mass()` in hero_moves.js): most speed and most acceleration of the axis; `DRIVE` gives more in his own blow. What the hands cannot do at once the shaft does later. Never reset it in the middle of a fight: `still()` once did, and the shaft jumped in one picture.
- **Living weapon arm** (`alive()`, `DEEDS`: `threat`, `cock`): the hand wanders all the time, in the guard and in the blocks. In moves.py a high block cocks the arm (`COCK`); in moves_react.py `hitHead` throws it out. The low guard is unchanged.
- **Wound in the breast** (`hitChest`): the struck shoulder goes back, the trunk turns and leans back, two short steps (three before). `woundOf` tells breast and belly apart at `BREAST` of the way between hips and neck. src/fight/fighter.js names the clip too. A thraex who thrusts with a step (`thrust2`) at a man with a tall board now wounds the head: on every other line his bent blade went through the board.
- **Referee**: a foot of a man who does not fight goes no more than `STRIDE` outside a walk; `skirt` leads him round the beaten man at `CLEAR`.
- **Dropped gear is an obstacle**: `Games.lying()` makes circles (`litter`); `walk` goes round them, `beside()` keeps a landing foot off them. The porter stoops at the long side of the board (`spotFor`).
- **Shove**: `load` and `pull` in `strike()` of moves.py: hips sink over the rear leg first, and the blow comes later. It needs no room, so he does not stand and wait after a thrust. **Step back** (`voidBack`): hollow hips, trunk forward, both feet in two quick steps.

Before → after (medians unless said): shaft behind the board 3.49 → 0.01 % of the time; trident turns in 0.067 s at most 47.9 → 24.6°, spear 40.9 → 19.7°; fist of the murmillo in half a second 7.9 → 11.8 cm in the guard, 4.3 → 15.2 cm in a block; struck shoulder back 0 → 16.6 cm; longest step of the referee outside a walk 129 → 74 cm, nearest to the beaten man 0.98 → 1.15 m between the middles; feet on dropped gear 17 → 0 s in 26 minutes; longest wait before a shove 0.45 → 0.10 s, hips sink 3.8 → 6.4 cm; hips back 0.15 s after the start of a step back 11.4 → 17.6 cm.
Still open: single slides of about 20 mm in arena and src/fight as before; legs through the own board in src/fight a little more often (0.07 → 0.11 % of all pictures); low blows of the provocator, `low2` and `cut3` still miss by 5 to 12 cm at worst; shields more than 5 cm apart in a fifth of the time of a clinch; the walking stride of referee and staff is as long as it was.
A trap: `Pair` keeps the beaten man in `this.beaten` after the first fight, so no method may have that name. Short checks see only the first fight; run one for four minutes.
- **The board stays out of the helmet** (`butts`, `brow` in hero_moves.js, ring `BROW`). Every type's board cut into his own brim or visor in blocks and passing blows. Now it goes forward before the face, and where the arm is too short its rim sinks. `node tools/hero/head_check.mjs [seconds] [seeds]`, pictures with more than 2 cm inside: thraex 6.1 → 0.25 %, murmillo 9.2 → 0, secutor 2.4 → 0, provocator 1.3 → 0. Left: the thraex when he is `pushed`, 7 cm for a moment.

## Eighth round: the two men move each other (2026-12-23)
Measure: `node tools/hero/answer_check.mjs [seconds] [seeds] [list]` gives points 1 to 7 as numbers (`ONLY=free` or `forced`; `STRICT=1`: a fork that is only levelled does not count as an answer). 400 clips (six new: `fails` for each type).
- **No board opens by itself** (`lure`, `fooled`, `cause` in arena_fight.js). Before a wound the board has been drawn away: by a feint at the wrong height (put in where the plan has none), by a hook or shove, by his own blow that was beaten aside, or by the blow before. It hangs there while breast and hips shrink back, and goes the rest of the way only `OPENS` seconds before the hit, on in the way it was drawn. A belly wound is prepared low, like the breast: a small board held high covers the belly. A board drawn high opens to the side, not further up: it would sink onto the blade with the wound.
- **The man with the fork keeps his distance** (`yields`): followed, he goes back or curves away along the open ground, from the moment his shaft is beaten aside, and the prongs prod once on the way, with the arms only. He is slower than the other on purpose: at 1.2 to 1.5 m/s the secutor gave up two blows in three.
- **Wounds** (moves_react.py): head and trunk faster and further, the sword arm drops, the breast folds after the shoulder was driven back, the guard comes later. In `settle` the trunk takes the blow within 0.045 s; the arm with the shield sinks after it.
- **Shoves** (`THROWN`, `into`, `after2`): most shoved men are `pushed`, and the pusher goes on after them. Before, he was ordered back 0.22 s after the hit.
- **The beaten man** (`FAILS`, clip `fails`): a step that does not carry him, a hand to the side, then an uneven sinking (`spent`).
- **Parry with the shaft** (`SWEEP`, `parried`): hips and breast turn after the shaft.
- **Passing thrust**: in `strike()` a thrust with a step has its arm out 0.05 s before the hit (the smoothing cut the peak off); thraex `thrust2` starts `LONG` further out.
- A standing foot steps before its leg is at its end (`room` in `plan`), no longer after it was dragged.

Before → after (medians): stands still while the other comes on, more than 0.3 s: strict 11.4 → 0.6 times a minute; board opens 0.35 → 0.15 s before the wound by 36 → 14 cm, with a cause 0 → 94 to 100 %; head back at 0.08 s 26 → 29°, sword hand drops 16 → 26 cm, guard after a head wound 0.80 → 1.03 s, a breast wound 0.60 → 0.93 s; bash throws 22 → 60 % of the men, the pusher at 0.5 s 22 cm back → 14 cm on; on the knee 0.95 → 2.2 s after the wound, steps 2 → 8; retiarius turns with a parry 14 → 24°; elbow of the thraex at the hit 87 → 148°, hand before the visor 38 → 54 cm.
Still open: a wound low on the leg under a tall board needs the board to go 45 cm aside in 0.3 s, which is quick; blades still cut a rim by up to 11 cm for a picture (14 before); the thrust of the thraex is cramped when the other man closes in at the same moment; single foot slides of about 20 mm into the clinch are rarer, not gone.
- **The board makes room for his own arm** (`elbow` in hero_moves.js, balls `ARM`): shoulder, elbow and wrist came through the right edge of the board in overhand and low blows. The board now slides to his left, at most 3.2 m/s. `node tools/hero/arm_check.mjs [seconds] [seeds]`, pictures with more than 3 cm: murmillo 3.6 → 1.4 %, secutor 3.2 → 0.2, thraex 3.7 → 0.3, provocator 2.6 → 0.2; in src/fight at most 0.75 → 0.

## Ninth round: wounds that change the outline, no statues (2026-12-23)
Measure: `node tools/hero/after_check.mjs [seconds] [seeds] [list]` gives the six points below as numbers (`ONLY=free`, `forced` or `end`).
- **Why wounds stayed mild for three rounds**: the guard bows 13°, so a trunk thrown back by 25° only stood upright, the outline of a man at ease; `gaze` turned the head back to the other man; the clip lifted the board above the guard afterwards; and the pose was not held. Now `hits()` in moves_react.py goes well past upright or folds, holds it about a third of a second, lets head and board sink and catches the weight with uneven steps. A clip can say when its man does not look: `dazed` = [gone, begins to look, looks again] in seconds, read by the gaze. `fails` sinks deeper and lurches to one side.
- **No statues** (`stirs` in arena_fight.js): the man who waits for a blow, or whose opponent walks, shifts his hips and sets a foot anew in his own time. Before, his wish was 0 until the blow, and `footwork` left early.
- **High block**: the board is further forward and sinks right after contact (`after` in `defend()` of moves.py); `steady` takes `strict` for it, at most about 15° of tilt.
- **Shoves**: a shove that a clinch follows (`locked`) no longer plays `pushed`: the braced man is driven back at `GIVES` m/s and the boards stay together.
- **Parry with the shaft**: shaft and blade go the same way, to the attacker's right. Before, the blade went across his own face and the shaft away from it. `foiled` turns the board less and throws the hand outward.
- **Waiting for the word**: `pant` (heavier breath), `droop` (the arm of the beaten man sinks and is pulled up again), `waits` (the winner looks to the box of the giver of the games, at the beaten man, to the box), `holds` (the referee shifts his weight and looks round).

Before → after (medians): trunk after a head wound 15 → 24° from the guard, head after a breast wound 5 → 22°, after a belly wound 4 → 23°; still for more than 0.4 s between blows 11.3 → 1.5 times a minute, longest 3.97 → 0.77 s; high block tilts at the hit 15.4 → 7.6°, eyes to board 15.9 → 21.4 cm, blind 0.65 → 0.35 s; boards apart 0.3 s after a shove into the clinch 28 → -4 cm; shaft beside its line 0.1 s after a parry 4 cm the wrong way → 37 cm; head of the winner in a second 15 → 59 cm.
Still open: a man shoved into the clinch gives only 7 cm by 0.3 s but 32 cm by 0.5 s, because the pusher presses on; a braced man without a clinch still parts from the other board; a foot is set about every 0.4 s in the fight as a whole, quicker than asked for; `arm_check` and `head_check` on seed 7 alone are just over 1 % (`low`, `low2` of the murmillo, one `thrust2` of the secutor with 12 cm), over six seeds they are as before.
- **Shoulder and breast stay behind the board** (`BREAST` in `butts`, `brow`): in deep bows the shoulder with the weapon showed through the front. `arm_check.mjs` counts them now, more than 3 cm: provocator 3.4 → 0.3 %, thraex 2.7 → 0, murmillo in src/fight 2.1 → 0.9. Order matters: `elbow` slides the board first, then `brow` pushes it forward, lets the rim sink and at last tips its head away, then `knees`.
