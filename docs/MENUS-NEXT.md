# The next menus: what the study of released games showed

For whoever builds the menus next. Written 2026-12-23. The menus on main work (mouse, keys, gamepad, finger; see `UI.md`), but a player found them better than before and still clearly not like a big game. This says why, and what to do. Where it differs from the look in `UI.md`, this file wins: "no panels, boxes, frames, icons" and the single light typeface are what makes ours look unfinished.

How it was studied: about 200 store pictures and 1,000 frames of recorded play, sorted by screen, chosen by text search and looked at as sheets; about twenty at full size. Most telling: God of War Ragnarök (title, gear), Diablo 4 (line-up), Mortal Kombat 11 and Tekken 8 (choice), Elden Ring (choice of class), Ghost of Tsushima (gear, techniques), Assassin's Creed Mirage and Origins (gear), Red Dead Redemption 2 (settings). No menus of Kingdom Come: Deliverance 2 or Ryse were found. Motion and sound were not studied: only still pictures. Learn from them, copy nothing: no artwork, logo, typeface or layout. The pictures belong to others and stay out of this repository; the owner has them, together with ours.

## Screen by screen

| Screen | What they have | What ours lacks |
|---|---|---|
| Title | One man fills half the picture and has a mood. Cold day behind him, warm fire before him, so his outline is lit. Haze between near and far. The name is a drawn object with material and wear. Commands small, in spaced capitals; the chosen one lies in a lit band | He stands one step before a flat brown wall in one yellow light. The name is a typed word. The chosen command has a short dash |
| Choice | The men as a group in one place, or two face to face. A row of portraits, weapons as pictures, a few ratings, the opponent in the same view | One man like a page of a catalogue, four words to choose from, no portrait, no weapon, no comparison |
| Gear, records | The live man on one side, a panel with frame, texture and light on the other; clear steps from heading to value; one accent colour | No such screen; the record is a line of text |
| Settings | Dark and calm, but built: pages with pictures or tabs, rows with a clear field, the explanation in its own place | The most finished of ours. Needs rows with a field, tabs with weight, a foot bar |
| Pause | Same frame, type and foot bar as the rest; the game dimmed behind | A large light word and a list |
| Fight display | Small, at the edge, drawn as one family of signs | The blow signs are good and our own. Words and signs do not look related to the menus |
| Result | One large moment, then a panel with what was earned and what comes next | The painted letter V, M or P is strong: keep it. Below it only lines of text |
| Everywhere | Foot bar with drawn keys; deep blacks, vignette, grain, highlights that glow; two typefaces, one with character for names and one tight for commands | Keys as plain words, one typeface, brown on brown |

## Three directions, built in the real page

Each has a title and a choice. All other screens still have the old look, and all three still show the old name of the game. They branched off before several repairs, among them one for fights that did not start: bring them onto today's main before judging anything else.

| Branch | Idea | Good | Weak |
|---|---|---|---|
| `menus/below-the-arena` | The passage under the sand before the bout: cold daylight in dust behind, fire in front. Kneeling man; four men at different depths; bronze letters and a bronze panel | Deepest picture, strongest light, one clear place for every menu | Skin smooth and orange; the other three stand stiffly; no grain or blur |
| `menus/painted-wall` | The interface is Roman wall painting: red and black plaster, brushed names, small paintings of our own men | Most our own, and close to the time | The choice is flatter than the title; painted faces coarse; the figure is evenly lit |
| `menus/face-to-face` | On the sand against a low sun, two men on guard, a board of bronze and wood | Best way to show an opponent | One golden hue, crowd lost in haze, name looks like bark; costs two to three times as much per picture; a loincloth burst into spikes once |

## Recommended

**Build on `menus/below-the-arena`.** It is the only one with real depth in both pictures, and its room can carry title, choice, settings, career and pause. Take from the others:
- the red brush and painted letters of `painted-wall`, for results and the mark of what is chosen;
- the two men facing each other of `face-to-face`, for the moment after the choice, when the opponent is shown.

The owner of the game has not chosen yet. Show the pictures first.

## Order of work

1. Bring the branch onto main. New name Gladiatores as bronze letters (`src/ui/bronze.js`), which are drawn in code. The picture shown while loading (`assets/ui/title.jpg`) must be the new title's first moment.
2. Title and choice: less orange and more texture on the skin, attitudes for the waiting men, a little grain and vignette, focus blur only if it is cheap.
3. The shared parts in kit.js and style.css: panel, foot bar with key signs, tabs, rows, portraits. Then settings, pause, result, briefing, places, career, school. The career and the school use the same kit.
4. The fight display in the same family.
5. Judge each screen beside a released game's at the same size. Scores without that were worthless here: judges gave 8 of 10 to what the player rejected.

Not tried for any of the three: frame rate on a graphics card, gamepad, finger, large text, phones, measured contrast.

## Open points in the fight display

- In the net: the display now names the key for as long as the net is on him, with a line that fills (`bound()` in `src/fight/hud.js`). Tried outside a bout with made-up states for keyboard, gamepad and touch, not in a real bout.
- Out of breath, and a net that has to be drawn home: these prompts still stop after two successes. They should come back whenever a player stands without knowing what to do for some seconds.
- Beaten and asked to give in: check that the key is named in the moment, for keyboard, gamepad and touch.
