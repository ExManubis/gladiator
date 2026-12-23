# Moving a fighter from combat code

For src code that decides who does what. The look of a move belongs to src/hero_moves.js, the decision to the caller.

## Taking a pair over
`const p = ctx.arena.games.pairs[i]`; `p.men` is `[a, b]` (HeroMan). Set `p.held = (dt, p) => {...}`: it runs in place of the scripted fight, before the figures move. Return `false` to place the referee (`p.ref`) yourself too. `p.held = null` gives the pair back. `ctx.arena.games.on(kind, x, y, z, strength)` plays sound, dust and crowd: shield, clash, bash, grind, miss, hurt, down, drop, appeal, mitte, release, palm.

## Orders, every step
| | |
|---|---|
| `m.wantX, m.wantZ` | wished velocity in the world, m/s. Feet, steps and leaning follow. Fighting steps look right from 0.6 to 1.5 m/s; stand still in between. |
| `m.accel` | m/s², 7 to 9 for footwork, 14 to 16 for a lunge or a shove |
| `m.wantYaw`, `m.turnRate` | heading, atan2(x, z) |
| `m.watch(x, y, z)` | where he looks |
| `m.play(name, speed)` | one move. Speed 0.85 to 1.25. |
| `m.cancel()` | break off (feint, interrupted by a hit) |
| `m.guard()`, `m.setBase(name)` | back to the guard; kneel, appeal, tired, hurt, threat, lower, raise |
| `m.steer(x, y, z, k)` | pulls the point of the weapon to a place; call it in the last 0.15 s before the hit |
| `m.jolt(dx, dy, dz, k)` | a blow, direction in the world; 1 is a strong blow on the shield |
| `m.struck = true` | on the attacker at contact: the weapon stays there for a moment |
| `m.release(0 or 1)`, `m.left(0)` | lets go of weapon or shield |
| `m.fatigue` | 0 to 1: breath, sagging |
| `m.lean` | Float64Array(36), zero: added to the targets of the springs, same places as `m.cur` (0 to 2 hips in m, 3 to 5 hip turn, 6 to 8 trunk in degrees, 12 to 14 right hand in arm lengths, 21 to 23 shield hand in m). Keep writing it, or put it back to zero. |
| `m.speed = 0` | holds the blow where it is. Stop at `kit.moves[x].ready`; he settles in about half a second and then only breathes. Set the speed again to strike. |
| `m.stop = [x, z, m.ph]` | set each step along with the wish: the feet are placed for a halt there |

`m.kit.moves` lists the moves of the type: attacks `thrust low over bash cut` with `hit` (second of contact at speed 1) and `aim` (high, low, side, push); guards `high drop side brace parry` with `meet` (second at which it is ready); `duck hit1 hit2 stagger`. Always ask whether a move exists: types differ, and more will come (`m.kit.moves[x]`).

`kit.moves[x].ready` (drawn back, may be held) and `.free` (may do something else again), seconds of the clip. Read from moves.json; without them ready is `hit - 1.6 by` (at least 0.1) and free is hit or meet + 0.35.

## Reading
`m.gathered`: both feet down and under him; a lunge started now looks right, one started in mid-step does not. `m.act` (null when free), `m.t` (seconds into the move, times speed), `m.tip`, `m.mid` (weapon), `m.shieldC`, `m.head`, `m.chest`, `m.hipW` in the world. `reach(a, move, b, block)` in arena_fight.js: the distance at which a blow lands. `m.yield(o)`: how deep his weapon is in o.

## The net
Every retiarius has `man.thrown`, a `Net` of src/net.js (pure arithmetic; it runs with `man.update`). `state`: held, swing, fly, on, lies, haul, gather, dropped.
| Call | Effect |
|---|---|
| `man.play('netCast', 1); net.cast(man, target, { off: [x, z] })` | leaves the hand at the `hit` of the move (0.66 s), 0.46 s in the air. target: a man or `[x, z]`. `off` (metres, world) further than 0.6 is a miss: then it lies on the sand and touches nobody. Best from 3 to 4 m |
| `net.on(m)` | true while it hangs on m: `m.setBase('caught')` |
| `m.play('tearFree'); net.tear(dx, dz)` | at the `hit` of tearFree (0.66 s): thrown off in that direction |
| `man.play('netHaul'); net.haul()` | the cord only comes in while the arm pulls in that move: play it again until `net.state` is `held` (about two to three times) |
| `net.take()` | back in the hand at once |

He carries the trident in his left hand alone during netCast and netHaul. `Pair.netting()` in arena_fight.js is the scripted use, once a fight. Check: `node tools/hero/net_check.mjs`. Grades: net, weights and the drawing back by the cord R; folds, flight, timing and how often it catches S; mesh of 7 cm and dark cord S.

## The player's own body
`hero = ctx.arena.actors.find((a) => a.man === m)`; `hero.inside(true)` stops drawing helmet and eyes. Put the camera at `m.head`, about 0.10 m ahead and 0.08 m up. Aim comes from the camera, not from the animation of the head: take only a share of the head's movement or it makes people sick.

## Who edits what
World and bodies: hero*.js, arena_man.js, arena_rig.js, arena_fight.js, post.js, light*.js, materials.js, assets/hero, tools/hero, pack.js. Combat: new files in src/fight/ and tools/fight/, plus hooks of a few lines in main.js and arena.js.
