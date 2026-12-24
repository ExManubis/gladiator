# The fight: contract between the parts

Goal: a historically accurate fight at the level of a big-budget game. The player is a gladiator, in the first person, in one bout that feels excellent.
Accuracy beats spectacle. About AD 95. Evidence: the research notes on combat and life, kept outside this repository. Anything we guess is graded S.
No film cliches: no salute "morituri", no thumbs down, no automatic deaths, no spins, leaps, or blade-on-blade fencing. Losers mostly live.

## Start here: the state of the fight and what is open (2026-12-23)
For whoever takes over. The wish behind this work: a first-person duel that answers at once, with Kingdom Come: Deliverance 2 as the yardstick but a flavour of its own: the big shield is half the fight, the pairs are uneven, net and trident, the bent sword round the rim, a referee and a crowd. All numbers of damage, breath and time are assumed (S); no ancient source gives them.

**How it works.** Keys, mouse, pad and touch write into `Input`; `Hands` (hands.js) turns that into the `order` of a `Fighter`, `gesture.js` reads the way of the mouse round a press, `controls.js` says which key does what. Both men obey the same orders through the same `Fighter` (fighter.js); `Mind` (mind.js) writes the orders of the other man. A blow is draw, hold, drive, back. Lines: `cutR cutL cutD cutU thrust low over hook bash`. The geometry of blade, board and body decides every hit (contact.js), never dice. body.js gives weight to hips and spine, feel.js sound, stop on contact and push, glint.js the sign that a blow comes, nets.js the net. What each blow is good for: docs/BLOWS.md. What the player sees of himself (src/own) is placed for his eye after the fight has moved the man, so **a quick fighter can still look slow**: measure both.

**Numbers of other games**, with sources and 16 targets: docs/MELEE-STUDY.md. The main ones: something moves on the next picture and is clear by 50 ms; a light draw 125 to 225 ms; a chain of two blows 600 to 700 ms; a stop on contact 50 to 80 ms; an answer after a perfect parry 500 ms.

**From the press to the picture**, `node tools/fight/press_check.mjs [man] [action]`, ms at 60 pictures a second, on a screen 1080 high: first = 6 points of difference, clear = 40. The picture that reads the press counts as 17. The screen and the browser add their own delay, which the check cannot see.

| murmillo | first | clear before | clear now |
|---|---|---|---|
| cuts | 17 to 33 | 67 to 117 | 50 |
| thrust | 33 | 100 | 50 |
| let go of a held blow | 17 | 17 | 17 |
| shield up / down | 17 | 50 / 67 | 50 / 50 |
| shove | 17 | 50 | 33 |
| quick step | 17 | 350 | 67 |
| look | 17 | 67 | 67 (it is the speed of the hand in the check) |
| second cut out of the first | 33 | 117 | 133 |
| shield straight after a cut | 17 | 50 | 167 |
| walking: forward, back, right | 67, 100, 83 | none, 300, 250 | the same |
| stop, turn about | 217, 67 | none, 183 | the same |

The gain came from src/own/arm.js, which showed next to nothing of the draw, and src/own/shield.js, whose springs were slow. `first` for walking is too strict where he walks straight at the point that is measured: read it beside `delay_check.mjs`.

**Open, by how much a player feels it**
1. Walking, stopping and turning about are the slowest answers left (table). In play: `walk()` and `STEP` in fighter.js, and the smoothing of the eye in view.js (`SHARE`, `GENTLE`, `LEAD`). Response wins over weight for the player's own man.
2. Shield straight after a cut, and the second cut: the arm comes back before it answers. Look at `BLOW.home` in own/arm.js and at `back` in fighter.js. The thraex is slowest (150 ms).
3. Not measured, because no browser here has a real screen: frames queued for the graphics card, the wait of the 60 cap on a screen of 120 (pace.js: up to one call, about 8 ms), raw mouse input (`requestPointerLock({ unadjustedMovement: true })` is not used), and up to 120 ms in which a cut may still change its line by the flick (`GESTURE.after`; the arm starts before that).
4. The net. Each press under it (blow, quick step, shove, shield) now pulls: 0.16 s sooner free, event `tug` with `loose` 0 to 1, a jerk of the eye and a sound. `fighter.caught.loose` is there for a prompt on the screen; at 1 the next press throws the net off, `fighter.caught.tearing` means it is coming off. Open: the prompt itself, the same on touch, the net seen to slip a little with each pull (src/net.js), and walking keys or a shaken mouse as pulls.
5. The passing cut and some second blows leave the picture (`tools/hero/eye_check.mjs`, 6 of 18 good). The foot of cutD and cutU comes late.
6. On the way back long weapons still pass through boards.
7. The other man: he answers 2 to 16 % of plain blocks and hits after 56 to 73 % of misses; he does not yet choose a line for its job.
8. Balance: a scripted player wins about 90, 70 and 45 % on the three levels. The pairs were last measured before the final numbers; a secutor beats a retiarius too often on hard. Run `sim.mjs` again after every change of clips.
9. In the full packed page as thraex the loincloth (`kit soft`) shows torn into long spikes at the lower left, the same points each time, when a script steps the page by hand and draws with no time passed. Bouts at 6, 15 and 60 pictures a second in the stage never tore it. So it may be the script and not the game; not settled, nor whether it is older than the last changes of the fight.
10. Buttons of a gamepad are ignored after a pause until they are let go. No person has judged pad or trident at length.

**Checks**: `npm run test:release`, and beside it `delay_check` (the man himself), `press_check` (the picture), `body_check`, `hands_check`, `gesture_check`, `mind_check`, `own_check` (what he sees of himself) in tools/fight. `cuts.bin` comes from `tools/hero/moves_cuts.py`; `moves.bin` is built by GitHub and is never committed.

## Ideas that everything serves
1. **Shapes decide, not dice.** A blow wounds when the blade really gets past the shield (src/fight/contact.js). Openings come from distance, a shield drawn aside or sagging, a feint, a shove, a flank.
2. **Same rules for both.** Player and opponent give the same `order` to a `Fighter`; the mind may not cheat.
3. **Breath decides as often as wounds.** Heavy kit, helmet, sun. A spent man's shield sinks.
4. **You read it on the man**, not on a bar: shoulders, breath, sagging shield, limp, blood, sound.
5. **Weight.** Every blow is felt: the weapon stops, the shield jumps, the sand flies, the house answers.

## Parts
| file | what | owner |
|---|---|---|
| src/fight/kinds.js, contact.js, fighter.js | types, blade against shapes, one man's rules | MIND |
| src/fight/mind.js, tools/fight/sim.mjs | the opponent, and fights without a picture that measure it | MIND |
| src/fight/bout.js, tools/fight/bout_check.mjs | course of a bout, referees, favour of the house, verdict | BOUT |
| src/fight/play.js, view.js, hud.js, fight.css, tools/fight/film.mjs | player's control, camera, helmet, words on screen, entry from the menu, hooks in main.js and arena.js | PLAY |
| src/fight/marks.js, feel.js | blood, sweat and dust on bodies, blade and sand; sound and shake for each event | FEEL |

Everything else in the repo belongs to the world and bodies part: change nothing there except hooks of a few lines, and list them. docs/COMBAT.md is their description of what a HeroMan can do; docs/MOVES.md the clips. More clips are coming (hitHead, hitBelly, hitArmR, hitLegL, hitLegR, foiled, voidBack, slipLeft, slipRight, edge, hook, pushed, fallBack, guardKnee, rise and others): always ask `kit.moves[x]`, always read `hit`, `meet`, `ready`, `free` from there, and have an answer when a clip is missing.

## Interfaces
- `new Fighter(heroMan, { skill })`; `.order` (see `order()` in fighter.js), `.foe`, `.before(dt)` each step before the figures move; the blade is followed in a hook of the man. `.strength`, `.breath` 0..100, `.wounds` {part: 0..1}, `.state` free draw hold drive back, `.attacking`, `.spent`, `.gaveUp`, `.stats`, `.reset()`, `.free()`.
- Events, `fighter.on(kind, who, data)`: `draw drive feint dash miss` (who acts), `block parry armour wound shove` (who receives; data.by the attacker, data.at [x,y,z], data.what the part, data.u, data.v place on the shield, data.k force, data.wound), `foiled stagger beaten` (who suffers).
- `new Mind(fighter, { skill 0..1, style })`, `.think(dt)` writes `fighter.order`.
- `new Bout({ pair, fighters: [a, b], minds: [mind or null, ...], player: index or null, on })`. It sets `pair.held` and calls minds and fighters itself. `.state` one of `enter ready fight pause appeal verdict end`; `.favour [a, b]` 0..100; `.result { winner, how, released }`; `.on(kind, who, data)` passes every fighter event on, and its own: `ready begin stop resume appeal verdict end`, each with data.say, a short sentence for the screen. `.update(dt)`, `.yield(i)`, `.end()`.
- Death blow (`bout.stage === 'order'`): the player's next press of `strike` within 3.6 m is the order; the Bout then places him, plays `deathblow` and it lands. While it does so `bout.steers` is false and `bout.sure` true. The beaten man plays `takeblow` and lies (`dead`). No press in 14 s: he spares him.
- `stagger` carries `data.thrown` when a shove sends a man stumbling back (clip `pushed`). `fighter.line` is what the rules know (thrust, low, over, cut, bash), `fighter.clip` the clip that shows it: `thrust` from further away while walking forward is `thrust2`, a step of the right foot (`fighter.passing`); low and cut have a second form.
- A Fighter changes his stance by himself: `limp` when his legs are hurt, `spent` without breath, guard again when he covers himself or strikes. A feint shows the clip `feint`.
- Nobody passes 1.7 m from the wall or 1 m from the edge of a hole while the Bout runs (`fence`).
- A step is at most 1/47 s; tests use 1/120 or 1/60 s. Use `rnd` of arena_man.js, never Math.random, in anything that decides, so that a seed repeats a fight.
- World: metres, x east, z south, yaw 0 looks along +z, a man's left is +x at yaw 0.

## The net (src/fight/nets.js)
`order.net`: pressed, the arm goes back; let go, it is thrown; `cover` before it leaves the hand keeps it. Pressed again while it lies on the sand: he draws it home, and is open until he breaks off (strike, cover, dash, net). `fighter.nets` (Netting) exists when the man has `man.thrown` (src/net.js); `fighter.caught` while he is under one.
The place decides, not dice: caught is who stands within 0.5 m of its middle when it falls, 0.46 s after it left the hand. A step aside in time saves him, walking on does not. A shield raised high catches it sooner off his head. Under it he shuffles, his shield hangs low and he cannot strike; strike, dash or bash begins to throw it off (0.6 s, shield away).
Events: `swing cast astray haul home tear` (who acts), `netted untangled` (the man under it; data.by the thrower). All times, distances and costs S, in `NET`; how the opponent uses it in `CAST` of mind.js.
Measured, skill 0.6: retiarius v secutor 34:26 over 60 fights with the clips of round three (wounds of the retiarius count 0.9, of the secutor 1.6), about 4 casts a bout, 57 % catch him, 3 in 10 of these cost him a wound. Scripted human as secutor 70, 55, 30 % (20 fights each); as retiarius he does worse, so play.js gives him opponents 0.18 less skilled (`EASE`): 90, 75, 35 %.

## Looking over the rim
Since round six the painted shield stands upright as the code's plate does, and a raised one hid the opponent. `shield()` in fighter.js now lowers it (`duck`) until its rim is `SEE` (6 cm, S) under his eyes, for both men alike, so what the player sees is also what stops a blow; the helmet guards what is above. It also answers to the speed of the rim, or the arm swings past. Test after every change of guard or shield: film each man covering himself with `look 0 0.05` and `look 0 -0.15`.

## A readable duel (2026-12-23, all numbers S)
The player sees the blow, then turns it aside, stops it or steps out. The earlier duel simulation played a man with 0.22 s between eye and hand (never quite the same) against the mind and fails outside `LIMITS`.
- `WIND` in mind.js: how long the arm is back before every blow, also in a row and after a turned blow; `SLOWER` makes it differ for each line. `Mind` takes `tell` beside `skill`: the arm tells by the level, the man fights by his skill (`SKILL`, `EASE`, now in mind.js).
- Event `now` (who acts; data.line, data.left): he has made up his mind, 0.36 to 0.45 s before the mark. `Fighter.warn` moves trunk and hips, feel.js gives a short breath in, glint.js a flash on the blade. A feint never has it, and no blow of the mind comes without it: a man who loses his plan breaks off.
- A late shield turns a blow aside within `TUNE.parry`: from 0.22 s against an easy man to 0.15 s against a hard one, a small shield 1.3 times that. Then his board flies open, he is turned to his left (`TWIST`), and a riposte within 0.85 s comes sooner and 1.25 times as hard. A blow that met nothing opens him less, one that was only stopped opens raw men (`STALL`).
- While the other's arm is back a covered man lowers his rim (`WATCH`) and sees breast and hand.
- Retiarius: the shoulder guard (`GALERUS`) counts against blows from his left and from above; the shaft goes further to meet a blow when he wards himself (`FITS`).

## Measured after round eight of the movement (2026-12-23, all numbers S)
Equal skill 0.6, 160 fights a pair, middle length about 170 s: retiarius v secutor 83:76 (wounds count 1.45 and 1.35), thraex v murmillo 86:74 (2.32 and 0.9).
Scripted human, 24 fights each, three levels, with `EASE`: murmillo 67, 67, 29 %; thraex 92, 50, 46 %; secutor 75, 46, 54 %; retiarius 83, 67, 42 %.
While he does not cover himself the rim stays `LOW` (26 cm, S) under his eyes, in his own blows too (`rimLow()` in fighter.js); before, the board jumped up before him and dropped again. It takes more than about a quarter of the picture 1.9 % of that time for the murmillo (was 13), 0.4 for the secutor (was 11), 0.8 for the thraex (was 2.6).
Two men who lunge at each other brake with `BRAKE` once they could no longer stop otherwise (`walk()`). Before, a man whose blow had landed slowed down at 11 m/s2 while both ran at 3 m/s, and they ended 15 to 30 cm too close.

## Measured after round seven of the movement (2026-12-23, all numbers S)
Equal skill 0.6, 160 fights a pair, middle length about 190 s: thraex v murmillo 79:78 (wounds count 3.3 and 0.73), retiarius v secutor 74:84 (0.94 and 2).
Scripted human, 24 fights each, three levels, with `EASE`: murmillo 83, 50, 25 %; thraex 96, 54, 42 %; secutor 75, 46, 33 %; retiarius 88, 63, 25 %.

## Measured after round six of the movement (2026-12-23, all numbers S)
Equal skill 0.6, 160 fights a pair, middle length about 190 s: thraex v murmillo 83:75 (wounds count 2.8 and 0.81), retiarius v secutor 76:84 (0.89 and 2).
Scripted human, 24 fights each, three levels, with `EASE`: murmillo 88, 63, 50 %; thraex 100, 79, 54 %; secutor 75, 50, 38 %; retiarius 79, 54, 67 %. The last is chance: 24 fights are few.

## Measured after round five of the movement (2026-12-23, all numbers S)
Reach unchanged but for the secutor's low blow (1.5). Equal skill 0.6: thraex v murmillo 39:41 (80 fights, middle length about 170 s) with wounds counting 2.6 and 0.81; retiarius v secutor 29:31 (60 fights, about 180 s) with 0.73 and 2.4.
Scripted human, 24 fights each, three levels, with `EASE`: murmillo 83, 58, 42 %; thraex 100, 67, 38 %; secutor 71, 63, 33 %; retiarius 88, 58, 29 %. With 24 fights each number can be off by 10 or more.

## Measured after round four of the movement (2026-12-23, all numbers S)
The men are shorter, so `reach` in kinds.js is 5 to 12 cm less than before. Equal skill 0.6: thraex v murmillo 23:25 (48 fights, middle length about 185 s), retiarius v secutor 28:32 (60 fights, about 165 s). Wounds count 0.82 for the retiarius and 2 for the secutor; a third of the secutor's wounds are in the right thigh, which his board leaves open: he now moves it across against a low trident.
How hard the four are to play, scripted human, 20 to 24 fights each, three levels, with `EASE` of play.js: murmillo 79, 63, 35 %; thraex 100, 75, 30 %; secutor 79, 79, 54 %; retiarius 80, 65, 20 %. A person will differ: nobody has measured one.

## Measured before that (2026-12-22, all numbers S)
Equal skill 0.6, 60 fights a pair: thraex v murmillo 47 %, retiarius v secutor 53 %, hoplomachus v murmillo 47 %, provocators 42 % (the same man twice: chance). Middle length 172, 163, 266, 249 s. The thraex does 64 % of the walking forward. The scripted human wins 90, 58, 36 % against skill 0.25, 0.55, 0.85 over his four usual fights. Whole bouts: 80 % of losers released, draws about 1 in 40, a rest in one bout of six.
`sim.mjs levels [seeds] [skill]` measures the levels, `BRIEF=1` prints one line a pairing, `bout_check.mjs` takes `SKILL=0.6`. Samples under 48 fights swing by 10 points: do not tune on them.

## Running without a picture
`tools/fight/setup.mjs` gives `man(kind)` and the modules. `node tools/fight/drill.mjs murmillo thraex` prints what single blows meet. About 0.1 ms a step for a pair.
Pictures: `node tools/serve.js` and Chrome through `tools/shot.js` (slow, software); `tools/hero/moves_view.html` draws plain figures fast.

## Style of code
Plain modules, no build step, no new dependency. Comments and words on screen: short, plain, no em dashes. Assumed numbers in named constants. Files only through src/assets.js.

## Seeing past his own arm
In a thrust the padded sleeve covered the opponent. While the arm goes forward the eye moves 9 cm left and 8 cm up, softly at both ends (`CLEAR` and `lean()` in view.js, called in play.js), numbers S; not with the trident, which hides little. The aim is worked out from the moved eye. Judged on film only, nobody has played it.

The right arm of murmillo, thraex and secutor is moved for the player's eye alone (`src/own/arm.js`, after the camera has its place): at rest the fist is held at the lower right (`REST`), in a blow the point goes over to its true line of sight before it can hit (`BLOW`), and the fist stays inside `BOX`. Hand and weapon move as one piece, so the grip stays closed; the man of the fight is only read. Any clip with `hit` works. The point is drawn no nearer than `BLOW.tip`, so in very close blows it stands up to 19 cm deeper than the point that hits, on the same place of the picture. Measure: `node tools/own/arm_check.mjs [seconds] [kinds] [widths]`, `OFF=1` for the arm as the fight has it.
