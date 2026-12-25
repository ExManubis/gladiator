# How the men walk (since 2026-12-25)

**Switched off since 25 December 2026.** Seen beside the older steps this walk was judged worse, so the game uses the older ones, and gait.bin is neither loaded nor packed. To look at the new one: `?newwalk` in the address of a local server, or `NEWWALK=1` for the tools that run in node. The next attempt is one attendant with his whole body out of the recording; it goes to nobody else before he has been seen and approved.

Everybody who walks, waits or steps in his guard uses recorded legs. Code: `src/gait/`. Data: `assets/hero/gait.bin`, made by `tools/gait/build.py`.

## What was wrong
Two things. The knee of the leg a man stood on was bent by about 40 degrees; people have 5 to 20. It came out of an old take and out of layers that each pressed the hips down a little. And in the guard the front foot always stayed ahead, so one leg strode and the other was drawn after it. More layers could not repair that, so the legs now come whole out of a recording.

## How it works
- **Data.** 100STYLE (one man, CC BY 4.0) on the common skeleton: 30 pictures a second with the turns of 20 bones, hips, both feet and how he travels. Set `walk` is upright, set `guard` is crouched behind a shield.
- **Even walks.** He was recorded in a small room and few of his steps in a row are straight and alike, so walking straight on uses the takes `Even_…`: all his straight double steps near one speed laid over each other with their mirror images. Left and right are then exactly equal. Turns, starts and stops come from the plain takes.
- **Search** (`Gait.update`, `GaitData.find`). Ten times a second, or at once when the order changes, the recording is searched for the picture that goes on best from how the feet stand now to where he is about to be. The game still decides where he is and how fast: no answer to a key is later than before.
- **Feet** (`Gait.step`). A standing foot has one print in the world and does not slide. A foot in the air comes down where recording and game agree. Another speed than recorded changes first the time of a step, then its length; sideways the steps get quicker and not longer.
- **Standing.** The feet stay where they came to rest. One step mends a bad stance. While a blow is held he stands as wide as his guard.
- **What he carries** (`Wear`). Arms and back come from the clip of what he does (shield, tray, palm), the legs from the walk.
- **Who** (`HeroMan.mayPace`). Not: blows once they are let go, hits, falls, kneeling. They keep the older steps; `takeOver()` hands over a foot that is in the air.

`solve()` with a pose that has a clip number is a look ahead and borrows the man's pose; `solveWalk` gives it back first (`kept`). Forget that, and each blow begins with a jerk.

## Looking at it
    PORT=5240 node tools/serve.js            and an older version in a worktree with PORT=5241
    PORTS=5241,5240 node tools/gait/film.mjs out.mp4 attendant gate side,player
    LINE=cutD PORT=5240 node tools/gait/bout.mjs out.mp4 murmillo 1 4        one blow out of the walk; without LINE both men fight for themselves
    node tools/gait/measure.mjs attendant straight                          numbers, for finding a fault

Judge by film at normal speed. Pictures alone hid a foot that leapt 11 cm in one picture and steps of 0.59 and 0.80 m.

## Building the data again
    python tools/gait/fetch.py folder        60 MB out of the archive
    python tools/gait/build.py folder        5 s, the same bytes each time

- **Hurt men** (pose `limp` in a bout, `hurt` after it) use the set `lame`: LimpLeft, the left leg stiff. Only a stretch of each take is kept (`ONLY` in build.py).
- **Arms** that hold nothing swing about twice as far as in the plain takes, which is as far as in the brisk ones (hand 40 cm to and fro at 1.35 m/s). A shield on the arm keeps that arm still, whatever clip runs.

## Open
The guard walk has no even version yet. A hurt man has one side only: his left leg. On a phone and on a real graphics card nobody has looked at it yet.
