# The gladiator school

## The place

`src/school/place.js` builds the yard. `makePlace(ctx)` gives `{ group, show(on), posts, court, block(m) }`. Call it when the player first goes there: it works out the shapes, loads one picture and prepares the materials.

The yard stands round the middle of the world, on the sand of the arena, so light, footprints, dust and `inside()` work there unchanged. `show(true)` moves building, city and people into a hidden group, takes the awning away and stops the musicians and the lift. `show(false)` puts all back in the old order, with every `visible` flag as it was. What is added to the scene while the yard is shown (blood, for example) stays in sight. Names that always stay: `KEEP`.
`block(m)` changes the wish of a man (`wantX`, `wantZ`) so that he stays in the yard and out of posts and furniture. Call it after his orders, as `fence` of the Bout.
The middle (-9, 0) is free for 6 m all round. The posts stand at (-15, -6) and (-15, 6).

The amphitheatre in the west is a picture, `assets/school_view.jpg`, drawn from the game's own model by `node tools/school/view.mjs` (two minutes). It shows the view from 172 m east of the middle of the arena. Draw it again when the outside, the city or the sun changes. It does not move against the wall as a real thing would when one walks across the yard.
On the test stage: `tools/fight/stage.html?webgl&school`.

### What is known

| What | Grade | Basis |
|---|---|---|
| The school stood beside the amphitheatre and was built by Domitian | A | City of Rome (Sovrintendenza), page on the Ludus Magnus |
| What is seen today is mostly later: the floor was raised by about 1.5 m, probably under Trajan | R | Ancient Rome Live |
| A yard with a covered walk and plain Tuscan columns of travertine | R for AD 95 | the ruin, a later phase |
| Rooms on all sides, alike, without doors between them | R | the same. The city's page warns that they may not have been bedrooms; those may have lain upstairs |
| An upper storey | R | the same |
| The main entrance towards the amphitheatre, so in the west | R | the city's page: likely, no trace is left |
| Training post six feet high, wooden swords and wicker shields of double weight | R | Vegetius 1.11, on recruits, some 300 years later. He says the post served gladiators too |

### What is guessed (S)

Size of the yard: 36 by 24 m, smaller than the whole school, whose court is given as about 60 by 90 m after the later Marble Plan. Read it as one training yard, not as the great court. Left out: the small oval arena with seats for some 3,000 in the middle of the court and the fountains at its corners. They belong to the visible, mostly later ruin; whether Domitian's school already had them was not settled here. All heights, spacing and thickness of columns, the low west side, red foot of the walls, brick floor, windows, doors, roofs, sail, rack, benches, jars and rake.
Thickness of the post, shapes of the wooden arms.

Not read at first hand: the excavation report of Colini and Cozza (1962). It is the best next source.

Sources: [Sovrintendenza](https://sovraintendenzaroma.it/i_luoghi/roma_antica/monumenti/ludus_magnus), [Ancient Rome Live](https://ancientromelive.org/ludus-magnus/), [Wikipedia](https://en.wikipedia.org/wiki/Ludus_Magnus), [Vegetius on the post, in translation](https://thearma.org/essays/pell/pellhistory.htm).

## The lessons
- `src/school/lessons.js` words, order and conditions; `drill.js` `Lesson` (takes the place of a `Bout`), `Partner`, `Post`; `school.js` screens, memory, `ctx.school`. All S except the post and the wooden arms.
- Four lessons for each of the four men: `first` (at the post), `guard` (cover, turn aside, answer, breathe; the retiarius wards off and springs away), `own` (what only he does), `spar` (three touches, may be lost).
- Nobody is hurt: strength, wounds and bleeding are put back at each blow, a wound comes out as `touch`. No appeal, no death, no warnings.
- After 25 to 60 seconds without success comes a hint, 35 seconds later he may go on without it. A step whose control the fight does not have yet is left out (`if`).
- `play.js` `start(kind, level, o)`: `o.course(args)` gives another course in place of a Bout; also place, look, pause, again, left.
- Check: `node tools/school/lesson_check.mjs [type] [lesson]` plays all lessons with a scripted pupil (`PUPIL=wild` presses everything). Pictures: `node tools/school/look.mjs out murmillo/first/strike/1/Left overview end pause`.
- The trainer has a separate voice. The game matches each spoken instruction to the written text and the fighter’s equipment. Steps without a match keep their written instruction. See [the cast and coverage](VOICE-MAKING.md).
- The trainer still has the referee’s body and face. Checks by a player and in WebGPU remain open.

## What they carry (`src/school/arms.js`)
- `const restore = arms(ctx, [me, foe], trainerMan)` hides the iron weapon and hangs a thicker copy of wood in its place; `restore()` gives everything back. The copy is made once for each man.
- Wooden swords for practice R (Vegetius 1.11; Suetonius, Caligula 32). Buttons on points R for thrown weapons (Livy 26.51). A wooden trident with leather buttons, and the brown tunic of the trainer: S.
- Marks and blood stay on the hidden iron. Shields, helmets and the dagger in the belt of the retiarius are the real ones.
- WebGPU: no shader or pipeline error from the yard and the wooden arms on Chrome's software adapter with `?plain`; the picture itself could not be read back there.
