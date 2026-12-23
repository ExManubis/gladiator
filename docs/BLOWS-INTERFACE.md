# New blows: what the other parts can count on

Version 2, 2026-12-23, by the gameplay side. Names here stay; new fields may be added. Numbers are being tuned.
Code: src/fight/ on branch `fight`. World: metres, x east, y up, z south.

## Blows
`fighter.line` (and `d.line` in events) is one of:
| line | what | comes from (as the striker sees it) |
|---|---|---|
| thrust, low, over | stab at the middle, under the shield, over its rim | front |
| cutR | cut across from his right to his left, the strong side | right |
| cutL | cut back across from his left to his right | left |
| cutD | cut down from above | up |
| cutU | rising cut | down |
| bash | shove with the shield | front |
Not every man has all of them. For the retiarius the cuts are sweeps and rakes of the trident. The old name `cut` goes away; treat it as cutR if you still meet it.
`BLOWS[line]` in kinds.js: `{ harm, cost, force, cut: true|false, from: 'right'|'left'|'up'|'down'|'front' }`.

## For blood and marks (gore side)
`bout.on(kind, who, d)`; `who` is the man who was hit, `d.by` the striker. Kinds: `wound` (skin opened), `armour` (metal or padding held), `block`, `parry`.
Old fields stay: `d.what` part, `d.at` [x,y,z] first contact, `d.k` force, `d.wound` 0 to about 58 of 100, `d.bare`, `d.u`, `d.v` place on the shield.
New on `wound` and `armour` (agreed with the gore side, flat fields):
- `cut`: 'thrust', 'slash', 'fork' (trident) or 'graze'
- `dir`: [x, y, z] unit, world: the way the blade's contact part moves against the body
- `axis`: [x, y, z] unit, world: from the guard to the point
- `len`: metres of skin the edge travels over; 0 for a thrust
- `depth`: metres it goes in, after armour
- `path`: optional, 2 to 8 world points on the body, first to last
- `speed`: metres a second at contact; `bone`: name of the bone that carries the part
- `death: true` for the death blow
A slash that touches several parts sends one event for each part; all but the first carry `same: true` (same blow: play the sound and the stop once).
On `block` and `parry`: `cut`, `dir`, `axis`, `len`, `path` as above, on the board.
The points are where things stood at the moment of the event: put them into the frame of the bone at once.
Also new: event `through`, when a cut leaves the body: `{ at, dir, speed, line }`. That is the moment for a thrown line of drops.
`fighter.wounds` {part: 0..1}, `fighter.bleeding` 0..0.9 (strength a second), `fighter.strength` 0..100 as before.
src/fight/marks.js (the present blood and marks) is the gore side's from now on. Never decide anything about the fight there.
The death blow does not come as `wound` but as its own event `blow` (`who` the beaten man), with the same fields, `death: true` and `dark: true` when it is the player who dies.
Read with care: `depth`, `bone`, `wound` and `bare` are only on `wound`, `armour` and `blow`. `path` is missing on a thrust. With the trident `cut` is 'fork' for its cuts too: ask `line`. `block` and `parry` may have `what: 'shaft'`, and then `u` and `v` are 0. `through` does not come when the cut was cut short by the end of the fight or by a blow he took himself.

## Other events of the fight
| event | who | fields |
|---|---|---|
| draw | the striker | `line`, `flow` 1..3, `behind` |
| change | the striker | `line` the new one, `was`, `free`: true when it came just after the press and cost nothing (the hand only made itself clear). Treat only `free: false` as a change that the other man could see |
| drive | the striker | `line`, `charge`, `flow`, `behind` |
| feint, miss | the striker | `line` ('net' for a throw that was only shown) |
| hooked | the man whose shield is pulled | `by`, `at`, `u`, `v`, `dir`, `line: 'hook'`, `k`. No `cut`, `axis`, `len` |
| fine | the striker | from the bout, just after the wound, once for each blow: `what` 'riposte', 'feint' or 'flow', `on` the man who was hit, `flow`. It moves the favour of the house a little and nothing else; `say` is null |

## For menus and the screen (UI side)
`ctx.fight` (play.js): `mode` 'off' 'menu' 'bout' 'pause' 'over'; `me`, `foe` (Fighters), `bout`, `settings`, `start(kind, level)`, `leave()`; new: `menu()`, `pause()`, `resume()`, `again()`, `next()`.
New: `ctx.fight.hands`, fresh every picture, only to be read:
`{ state: 'free'|'draw'|'hold'|'drive'|'back'|'cover', line, from, charge: 0..1, next: { line, from }, flow: 0..3, window: 0..1, reach: true|false, lines: [names this man has], lost: null | { n, action, why } }`
- `next`: the blow that would come if he pressed now. Good for a small mark round the dot
- `flow`: how many blows follow each other without a pause. `window`: how much of the time in which the next one flows is left
- `reach`: the other man is close enough for it
- `lost`: the last press that came to nothing. `n` counts up, so a new `n` is a new one. `action`: cut, thrust, hook, shove, dash or net. `why`: 'late' (its turn did not come in time), 'breath' (dash, shove and net only), 'shield' (he raised it instead) or 'newer' (another press took its place: no need to tell him)
- it is the same object in every picture: copy what you want to keep. null outside a bout
`CONTROLS` in src/fight/controls.js (copy beside this file) is the one list of controls, with keys, pad, who has each and a text for teaching. Show the controls only from it: they may still change.
`hud.update(dt, {...})` also gets `aim`: the same object as `ctx.fight.hands`.
The words and panels of today are in src/fight/hud.js and fight.css: the UI side's from now on, behind the same calls (`new Hud(settings, act)`, `open close say help dark hit update menu pause over`). Set `hud.keys = true` when the screens answer to Escape and the other keys themselves; anything else leaves Escape to play.js (go on, or leave).
`hud.over({ title, text, favour, why, next, story })`: `story` is `{ me, foe` (kinds)`, level` 0..2`, time` (seconds fought)`, blows, how, winner: 'me'|'foe'|null, released: true|false|null }`. `how`: 'beaten', 'gave in', 'would not fight', 'killed', 'spared', 'draw'. `blows`: every wound in order, `{ t` (seconds)`, who: 'me'|'foe'` (the striker)`, line, what` (part)`, wound }`; a cut through several parts gives one entry for each, and `why` and `favour` are as before.
`ctx.fight.feel.from` `{ x, y, k }`: where the last blow on the player came from, as he sees it: `x` -1 his left, 1 his right; `y` 1 above, -1 below; `k` 1 when it lands and 0 half a second later. Same object every time; `ctx.fight.feel` is null outside a bout. play.js stays with gameplay.

## For sound
`src/fight/feel.js` hears every event. Events with `line` as above; `drive` carries `d.line`, `d.charge`; `whoosh` of a cut is longer and lower than of a stab. The sound side owns what is heard, gameplay owns stops, shakes and slow moments.
