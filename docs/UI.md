# The presentation: menus, loading, the display of the fight

Idea: **nothing but the picture, and one painted letter.** The camera does the work. The lit man or thing holds one half of the picture, a few large words stand in the dark of the other half. No panels, boxes, frames, icons, gold, marble, laurels.
When a bout ends, a letter is painted beside the names as the ancients wrote it: V (vicit), M (missus), P (periit). A draw has no letter there: the brush writes STANTES MISSI once for both (known from later inscriptions), ST in a row of results; 'S' is a value in the code only. It is the only red the interface has, the only brush, and the only thing that is written before your eyes.

## The title and the choice: late light
These two screens (and the foot bar everywhere) follow other rules than the rest below: **the arena itself in low sun, and finished things in front of it.**
- The picture: always against the sun, on the sand. Men dark with a burning edge, dust, the stands in haze. `LATE_SHOTS` in src/ui/late_set.js holds both pictures, `late` in a shot switches it on: a lower sun for men and sand (`ctx.lateSun`, src/shadows.js; the building throws no shadow then), lit air, rays and grading (src/late.js, one step in src/post.js, off by a uniform everywhere else). Nothing is baked anew.
- The name is painted (`paintWord` in letters.js) and stands in the picture between the man and the seats, so he hides a part of it. The `h1` stays for those who do not see it.
- Type: `--cut` Faculty Glyphic for names, `--say` Sofia Sans Semi Condensed for commands, in capitals with open spacing. Nothing under 2.1rem.
- Materials: planks painted dark, cast bronze, rivets, running wave and beads, red paint. All drawn by src/ui/craft.js. No marble, no laurels, no eagles.
- What has the focus: a stroke of red paint that moves (title), a lit bronze frame (men), red ground (level), a glowing plate (go).
- `as` in the shot of the choice: how each kind stands, so that his face, chest and weapon are seen past the shield.
- Reach, weight and breath are the numbers of src/fight/kinds.js; cover is a share by eye. All are called our estimates on screen.
- Portraits and weapons: tools/ui/tiles.js takes them in the game, tools/ui/tiles.py cuts them. assets/ui/title.jpg is the title without its words, shown while the page loads.

## Rules (all other screens)
- Type: Ysabeau only. Weight `--big` (330) for one large word a screen: `.huge` 18.4rem for the title and "Paused", `.head` 8.6rem elsewhere, its baseline at `--head` (26rem). The rest 5.2 (the first command, `.main`), 3.4, 2.8, 2.4rem, keys 2.3rem (15px at 1280 x 720): nothing smaller. Sentence case.
- Colour: `--white` bone; `--rest` for what is not chosen; `--off` for what cannot be. Red (`--red`) only for the painted results and blood.
- Mark: a stroke 2px high at the left of what has the focus, or an underline among words side by side. One mark on screen, wherever the hand is.
- Layout: one column of words at `--col` (54.5 % of the width), the thing itself left of it. Verdict and pause keep the same column.
- Motion: slow push of the camera and a dissolve, never a slide. Words come in .8 s. `.calm` stops it all.
- Sound: `sound('move' | 'pick' | 'back' | 'open' | 'mark')`.
- Words: short, plain, no em dash. English; Latin only V, M, P, stantes missi and the names of the four men. "The amphitheatre" in historical text (the name Colosseum is first known centuries later). Say "referee". Nothing on screen that evidence does not carry; guesses are called guesses.
- Contrast 4.5:1 over the real picture, also with a bright one behind.
- Must hold from 1280 x 720 to 3456 x 2234 and at text size 1.3. Mouse, keys, gamepad: use the kit and you have all three.

## Parts
| file | what |
|---|---|
| src/ui/kit.js | elements, pile of screens, moving about, rows, settings (`SETTINGS`, `prefs`, `setPref`) |
| src/ui/record.js | the player's record and the results |
| src/ui/fonts.js | the typeface, inside the code |
| src/ui/loading.js | from the first moment to the title |
| src/ui/title.js | title, the nine places, pause of the walk, how we know, credits |
| src/ui/choose.js | your man, his opponent, learning the controls |
| src/ui/settings.js | settings and controls |
| src/ui/verdict.js | pause of the bout, the end of the bout |
| src/ui/letters.js | the painted letters: `letter(mark, size)` for a row, `writeLetter(canvas, mark)` before your eyes |
| src/ui/stage.js | the live camera behind the screens |
| src/fight/hud.js, fight.css | the display during the bout; hands the panels to the files above |
| src/fight/sign.js | the drawing of each blow: `sign(line, charge)`, `signPicture(line, charge)`; the bout, the briefing and the controls take it from here |
| src/style.css | the look of everything |

## How they work together
`open(node, { back, scene, keys, closed, keep })` puts a screen on the pile, `close()` takes it off, `clear()` all. The title is `#intro`, lies under the pile, and is shown and hidden by main.js and play.js (tools hide it too: `document.getElementById('intro').hidden = true` must leave only the 3D picture).
Every screen names its scene; `src/ui/stage.js` hears the event `ui-scene` and moves the camera. Scenes: `title` {look: 'man'|'way'|'eyes'}, `choose` {man, foe}, `settings` {row, over}: a row that changes the sight shows the arena through his eyes, `pause` {}: he moves to 30 % of the width, `end` {mark}, `walk` (hands off), `career` {look: 'eve'|'won'|'lost'|'free', man, foe} (src/career/shots.js).
`#fight`, `#enter`, `#places`, `#step`, `#bar`, `#size` and the six toggles keep their ids: tools and play.js use them.

Red letters are lighter than `--red`, so that they can be read.
`hush(ms)`: for so long no key, button or click is taken.
Checks: tools/ui/record_check.mjs, gallery.mjs (pictures of all screens), flow_check.mjs (the way through all screens in the real page), end_check.mjs (six ends of a bout).

## Doors for other parts
- `ctx.career.open()`: while it exists, the title shows "Career" first. `ctx.school.open()` or `ctx.school.start(kind)`: the title shows "The school"; with `start` also "Learn his weapons" where he chooses his man (quieter once `ctx.school.done[kind]` is 1).
- `hud.over({ ..., career: { go(), label, lines, foe } })`: one way on instead of a new bout, up to two short lines instead of the tally, nothing written into record.js. `camera: false`: stage.js leaves the camera alone; keep the thing to look at left of 52 % of the width.
- `hud.teaching = false`: no prompts of the display until it is true again. `keyName(action, hand)` in hud.js names a key.

## The display of the bout
- The sign shows the way of the blow: broad blade where it starts, through the dot, arrow where it goes. Two points closing in: a thrust (from above: over the rim, from below: under the shield). Filled: it reaches him. Outline only: it does not. Two arcs: covered. Large: the next blow of a chain, while its time runs. A second line: gathered to the full.
- One text at a time: a voice (top) before a prompt before the line for a blow (88 % down). `say(text, { kind, mine })`; the kinds stand in a comment in hud.js.
- `prepare(kind)` paints the edges in idle moments; `open()` never waits for them.
- With `calm()` nothing of it moves. When the bout is over nothing of it stays.
