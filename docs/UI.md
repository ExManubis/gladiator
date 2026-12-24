# The presentation: menus, loading, the display of the fight

## Fresco menus

Loading and the title share the gladiator painting in `assets/ui/title.jpg`. The selection screen uses four strips of `assets/ui/fighters.webp` in the same order as `MEN`. Each portrait labels the matching radio input, so picking a painted figure and choosing its name use the same event path.

`src/ui/fresco.css` is loaded last on the game and bench pages. It sets Cinzel headings, Marcellus commands, ochre highlights, a red brush mark and the layout of the painted screens. `src/ui/fresco.js` adds the crossed swords, command icons and drifting dust. `src/ui/fresco-fonts.js` loads the faces from binary data under the strict content policy. The combat display keeps Ysabeau. The pause, settings and walking screens keep their live views.

The dimensions below describe the underlying layout before the Fresco overrides. The earlier directions in `MENUS-NEXT.md` document the design study.

When a bout ends, a letter is painted beside the names as the ancients wrote it: V (vicit), M (missus), P (periit). A draw has no letter there: the brush writes STANTES MISSI once for both (known from later inscriptions), ST in a row of results; 'S' is a value in the code only.

## Rules
- Base type: Ysabeau. Weight `--big` (330) for one large word a screen: `.huge` 18.4rem for the title and "Paused", `.head` 8.6rem elsewhere, its baseline at `--head` (26rem). The rest 5.2 (the first command, `.main`), 3.4, 2.8, 2.4rem, keys 2.3rem (15px at 1280 x 720): nothing smaller. Sentence case.
- Colour: `--white` bone; `--rest` for what is not chosen; `--off` for what cannot be. Red (`--red`) only for the painted results and blood.
- Mark: a stroke 2px high at the left of what has the focus, or an underline among words side by side. One mark on screen, wherever the hand is.
- Layout: one column of words at `--col` (54.5 % of the width), the thing itself left of it. Verdict and pause keep the same column.
- Motion: slow push of the camera and a dissolve, never a slide. All of it is in kit.js ("motion", times in `T`); a screen needs nothing of its own. It comes: shade and big word, then the rows 26 ms apart, all there after about .6 s, quicker when he comes back. It goes: a dead copy in `#gone` fades in .1 s, the word that was taken last; the new screen has the hand from the first moment, and the next press hurries what still comes. The mark travels from row to row (.13 s). What is taken or changed lights up at once and cools down. Rows added later come the same way. `calm()` stops it all.
- Sound: `sound('move' | 'pick' | 'back' | 'open' | 'mark')`.
- Words: short, plain, no em dash. English for interface text. Latin appears for V, M, P, stantes missi, names, spoken subtitles and the voice samples. "The amphitheatre" in historical text (the name Colosseum is first known centuries later). Say "referee". Nothing on screen that evidence does not carry; guesses are called guesses.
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
Checks: tools/ui/record_check.mjs, gallery.mjs (pictures of all screens), flow_check.mjs (the way through all screens in the real page), end_check.mjs (six ends of a bout), monkey.mjs (random keys, clicks and broken memory on the bench).

## Doors for other parts
- `ctx.career.open()`: while it exists, the title shows "Career" first. `ctx.school.open()` or `ctx.school.start(kind)`: the title shows "The school"; with `start` also "Learn his weapons" where he chooses his man (quieter once `ctx.school.done[kind]` is 1).
- `hud.over({ ..., career: { go(), label, lines, foe } })`: one way on instead of a new bout, up to two short lines instead of the tally, nothing written into record.js. `camera: false`: stage.js leaves the camera alone; keep the thing to look at left of 52 % of the width.
- `hud.teaching = false`: no prompts of the display until it is true again. `keyName(action, hand)` in hud.js names a key.

## The display of the bout
- The sign shows the way of the blow: broad blade where it starts, through the dot, arrow where it goes. Two points closing in: a thrust (from above: over the rim, from below: under the shield). Filled: it reaches him. Outline only: it does not. Two arcs: covered. Large: the next blow of a chain, while its time runs. A second line: gathered to the full.
- At rest the sign is small and fades to half after about a second: it stands over the man. A new blow comes up clear.
- What became of his blow, in the picture in which it happens, .25 s long: solid through the middle, it went in; a thick empty ring with the blade springing back, stopped (thrown aside: parried); a ring with a solid middle, his metal held. `hud.watch()` reads the tallies `stats` of the two Fighters (`hits blocked parried`) and `strength`; if these names change, call `hud.struck('wound' | 'armour' | 'block' | 'parry')`.
- `hud.hit(k)` without a side finds it from `me.wounds` (names of limbs ending in L or R).
- The light on the inside of the helmet follows `fight.view.yaw` against the sun.
- One text at a time: a voice (top) before a prompt before the line for a blow (88 % down). `say(text, { kind, mine })`; the kinds stand in a comment in hud.js.
- Settings → Sound → Hear the voices opens the cast. Select a speaker again for another take. The sample plays with the Voices and master volumes and stops on leaving.
- Subtitles: during a bout `hud.subtitle(line)` hears `ctx.voice.listen` and writes what is spoken at the foot; at other times voice.js writes its own line (setting `subtitles`: both, en, off). `line.replaces` names the kind of event whose own text then stays away; with `line.shown` nothing is written. Volume `voice` goes to `ctx.sound.setVolumes`.
- `prepare(kind)` paints the edges in idle moments; `open()` never waits for them.
- With `calm()` nothing of it moves. When the bout is over nothing of it stays.
