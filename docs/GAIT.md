# Why the gladiators limp, and what to do next (2026-12-23)

Players said that the men look as if they limp. This page is for whoever takes the movement over. docs/MOVES.md explains the clips and the runtime.

## The cause
In the guard the left foot stands about half a metre ahead. When a man of the bout moves, `plan()` and `aim()` in src/hero_moves.js keep that distance: every foot aims at its own place in the guard, carried along with him. So the left foot strides past the right one, and the right one is only drawn up level with it. Going back, the two steps also differ in time.

`node tools/hero/gait_check.mjs [kind ...]` shows it without a picture (3 s for four men). Each cell is left/right. On main at b13a801, full pace:

| | gap: where the foot lands, ahead of the other, m | time since the other foot landed, s | height of the hips over that leg, cm |
|---|---|---|---|
| murmillo forward | 0.75 / -0.02 | 0.31 / 0.29 | 83.8 / 82.6 |
| murmillo back | -0.34 / 0.75 | 0.18 / 0.34 | 83.0 / 77.9 |
| thraex forward | 0.75 / -0.04 | 0.30 / 0.28 | 78.7 / 77.4 |
| retiarius forward | 0.67 / -0.01 | 0.30 / 0.16 | 78.6 / 78.4 |

The other types and the sideways steps show the same in part. These are healthy men: the clips `limp` and `limpwalk` were not playing. Whether a leg wound shows clearly enough when they do play was not looked at. The arena's own pairs use the same steps but were not measured.

On film: `PORT=5240 node tools/serve.js`, then `tools/hero/gait_film.sh out-dir murmillo`. Without that script film.mjs may start before the bout has begun, and the men only stand there.

## The repair that is begun, not merged
Branch `claude/project-thread-olksly`:
- `evened()`, `strides()`, `PACES` in src/hero_moves.js: from 0.18 to 0.5 m/s the half metre is taken out along his way, so the feet pass each other; strides are slower than shuffles; the first step keeps a shorter time. Blows with a `hit` keep the old feet.
- `go()` in tools/hero/moves.py: clips `go`, `goback`, `goside` for each type, a recorded walk behind the guard, averaged with its own mirror image so that left and right are the same. Build them with `npm run moves` before you measure.

Measured there: gap murmillo forward 0.55 / 0.55, back 0.43 / 0.43, hips level within 0.1 cm. Left over: the retiarius going back at full pace, gap 0.40 / 0.73, time 0.28 / 0.37 s.

**Why it is not merged:** `npm test` has three failures that main does not have (main was run again for these three):
- `duel`: ripostes at level 0 land 31 % and at level 1 36 %, wanted 40 or more (main 53 and 41).
- `school`: the secutor's own lesson sticks at `stay`, the guard lesson of the retiarius at `answer`.
- `gatemen`: provocator with provocator, 2 lines bad.

Not proven, but the first thing to check: a blow or a block now often begins while the right foot is in front or in the air, so the man is not where the old steps would have had him. Try taking the guard back as soon as the other man is within reach, or when he stops. `gatemen` may only be a limit that the new steps pass; read its bad lines first.
Not done: the balance of the fights (`tools/fight/sim.mjs`), `delay_check`, `body_check`, `motion.mjs` (foot sliding), the full packed page, any look by a critic. A short film from the side shows the feet passing each other; nobody has judged it in motion.

## Plan for the rest
1. Make the three checks green, then measure `sim.mjs` and `motion.mjs` against main, film all types in all directions, try the packed page, merge.
2. Starts, stops and turns. Turning on the spot is uneven too (retiarius 0.25 / 0.48 m, thraex 0.31 / 0.42). A step must still begin at once when the key is pressed.
3. Heel and toe: in these steps the foot lands flat. Hands and board should answer the stride a little.
4. Sliding feet in blows (`cut`, `over`, `thrust`), then hits, shoves, parries, falls and getting up.
5. Referee and attendants, and the player's own view, which rides on the hips.
6. Judge in motion beside real recordings, by people or critics who do not know what was changed.
