# The way in: what happens before a bout

Goal: the bout does not begin in the middle of the arena. The player begins before he comes in, and it is historically right: where he comes from, sound, music.
Evidence: docs/INTRO-HISTORY.md. Staging in games and films: docs/INTRO-GAMES.md. Grades A R D S as elsewhere.

## Idea
You wait in the dark passage of the east gate, under the seats. The man beside you, in the same dark, is the man you are about to fight: the pair was led out together (Pseudo-Quintilian 9, later, `par producitur`). An attendant puts your helmet on last. Outside a horn calls, the gate opens, you walk out yourself.
The player never leaves his own eyes. No bars, no cuts, no outside camera, no score that comes from nowhere: all music is played by men on the sand. He owns the look; it is only drawn when the mouse rests. Nobody speaks an invented Latin salute.

The gate attendant speaks on the long walk and calls the player out on both routes. There is no helmet question for the retiarius. On the sand the spectators acclaim the emperor and the herald announces the pair. Skipping a beat stops the current line. See [the cast and coverage](VOICE-MAKING.md).

## Beats (names are fixed)
| beat | seconds, first time | what | who moves the body |
|---|---|---|---|
| `dark` | 3 | black to dim: a whetstone is heard before anything is seen, breath, the house overhead as a rumble. The first picture is the man at the whetstone, the other fighter, and the attendant who holds that man's helmet | stands |
| `wait` | 8 | steel on a whetstone, a brazier, a bier leaning ready, the other man beside him; the bout before ends outside | stands, looks about |
| `helmet` | 6 | an attendant lifts the helmet onto his head; sound dulls, the rim comes into view. The other man gets his. The retiarius has none: the net is laid in his hand | stands |
| `call` | 12.15 | a horn outside, the house falls quiet, two men carry the bar off its hooks. Meanwhile the pair is led up to the corridor, then nearer (`STEP` in intro.js), so that the leaves open close before them and the other man stands against the light | led |
| `walk` | about 12 | he walks out himself, the other man beside him; attendants fall back to both sides | player |
| `sand` | about 22 | past the arch: the whole bowl, the roar; names; to the marks by the referee, to whom a player who aims beside him is led (`LED`) | player |
| then `ready` | | the bout as before | |
Every bout has the whole way in (`plan()` answers 'full'); the short form is still in the code and is not used. Skip: a press goes to the next beat, holding goes to the sand.

## Place (metres, world x east, z along the gate's width; the east gate is GATES[1])
x = 94.55 - d on this axis. Tunnel from corridor III to IV: x 60.35 to 50.5, 3.9 m wide, vault 2.45 high, floor y 0.38. Corridor IV crosses: x 50.5 to 47. Short vault to x 46.25, then open sky. Leaves: posts at x 44.37, z +-2.0, each leaf 1.83 wide and 3.0 high, today always open along the side walls. Floor falls from 0.38 (x 47) to the sand, -0.67, at x 41.3. He waits at x 53.2, z -0.75; the other man at x 53.2, z +0.75. Both look to -x.

## Files
| file | part | makes |
|---|---|---|
| src/intro/intro.js, play.js hooks, tools/intro/ | CORE | beats, body, look, words, skip, first time or short |
| src/intro/set.js | SET | `makeSet(ctx)`: the leaves of the gate that open, light from the slit, dust in it |
| src/intro/props.js | PROPS | `makeProps(ctx)`: whetstone, brazier, bench, stand with helmets, bier, jug, bar of the gate |
| src/intro/men.js | MEN | `makeMen(ctx)`: attendants, gate men, the other man in the dark |
| src/intro/helm.js | HELM | `makeHelm(ctx)`: the helmet that comes down over the player's own eyes; the net for the retiarius |
| src/intro/threshold.js | MIX | `makeThreshold(ctx)`: how the passage sounds, when each sound falls |
| tools/sound/intro.py, assets/sound/intro.mp3 | MUSIC | the recordings: horn calls, whetstone, bar, leaves, breath in the helmet, muffled stamping; `INTRO` list of [start, seconds] for each name, handed to MIX as tools/sound/intro.json |
| src/intro/direction.js | LOOK | `direct`: where his look is drawn while the mouse rests; `acting`: faces and wind |
| src/intro/beam.js | BEAM | the bar and the clock of `call` |
| src/intro/notes.js | NOTES | the short notes on what is known, see below |
| src/intro/words.js | WORDS | `makeWords(ctx)`: the few words on screen, names and records from `opts`, their type and css |
The published page has room for few more files (400): no other new files in src/ or assets/ for this.

## Notes on what is known
Three times on the way in a short note stands at the upper left: at the helmet, while the bar is carried off, and on the sand after the names. Each says one thing about what is in view and how it is known, and says so when it is our guess. notes.js holds a list for each place; every bout shows the next one. A note may only say what INTRO-HISTORY.md or the combat evidence supports, in two short sentences, and never while somebody speaks. Settings, Combat, "History notes" turns them off. The net man has his own note at the helmet, because he has none.

## Light
Four oil lamps (`sconces` in props.js, `OIL` in src/softlight.js) light faces from one side, so that they have form in the dark. `g.eye` in set.js is how the eye answers: blinded at the arch, then used to the light. All of it is S.

## Looking at it
`tools/intro/take.mjs` films the way in through the real page, in one take, frame by frame. Start `PORT=5240 node tools/serve.js` first; the head of the file lists what it can be told. Judge it at normal speed.

Every part returns `{ begin(S), beat(name, S), update(dt, S), end() }`; `begin` when the intro starts, `end` when the bout is `ready` or it is broken off (must clean up everything and be safe to call twice). None may throw when something is missing: it does less.
`S`: `{ beat, t (seconds in the beat), short (bool), gate 0..1 (how far open, CORE sets it from set.js), at 0..1 (0 deep in the passage, 1 out on the sand), eye (Vector3), me, foe (Fighter; .man is the HeroMan, kind, x, z, yaw), hero, foeHero (actor of src/hero.js; .nodes.helmet), bare (true for the retiarius), helmet 0..1 (how far the player's helmet is on, HELM sets it) , opts }`.
- set.js also: `gate(open)` 0 shut to 1 as today; and props.js: `spots` { whet: [52.0, 0.38, 1.55], brazier: [54.6, 0.38, -1.5], bier: [56.5, 0.38, 1.6], helm: [51.6, 0.38, -1.6], latch: [[44.7, 0, -0.5], [44.7, 0, 0.5]] }, the places of these things and of the men beside them; adjust by up to 40 cm and say so. After `end()` the leaves stand exactly as before.
- men.js also: `ready` true when nobody is in the way.
- helm.js also: sets S.helmet. The attendant's hands (MEN) and the helmet (HELM) meet by this timetable of beat `helmet`: 0 to 1.2 s he steps up with it before his chest, 1.2 to 3.2 he lifts it over the player's brow, 3.2 to 4.2 it comes down, 4.2 to 5 he ties it, 5 to 6 he steps aside. MEN offers `hands` [[x,y,z],[x,y,z]] each step; HELM puts the helmet between them, and works without.
- words.js also: `line(name)` if CORE wants a word at once.
- threshold.js also: `at(eye)` static, exported as `where(eye)`: 0..1 from the place only, so the ending can use the same passage backwards.

## Rules
Smooth: nothing allocated each frame, few draws, no new real lights (the light grid and the eight lamps exist). Code style as in the repo: plain modules, short plain comments, no em dashes, assumed numbers in named constants with S. Files are read through src/assets.js only. Assets CC0, public domain or CC BY with a line in CREDITS.md. Must not be shown: see INTRO-HISTORY.md section 7.
