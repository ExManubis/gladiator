# Blood: where it stands, and a second round that waits

For whoever takes over. docs/GORE.md explains the parts and the numbers; this file says what is decided, what lies on the branch `gore/round-two`, and how to judge it.

## How it works now, on main
1. The fight reports a blow (`wound`, `blow`, `through`, `block` ...) to `bloodOf()` in src/fight/marks.js.
2. `openWound()` in src/gore.js turns it into a wound that bleeds: ml a second, by place, depth, kind and time.
3. marks.js hands that out: runs on skin (src/gore_skin.js), cloth, metal and blade (src/gore_kit.js), drops in the air (src/gore_air.js), stains and pools (src/gore_sand.js).
4. How much there is: `RICH` (flow) and `SPRAY` (what flies at a blow) in marks.js. The setting is `ctx.fight.settings.blood`: full, less, off.

**The look on main is approved. Keep it.** It was called far too little before the new slashes, and great with them (main at eadf358): those give about three times as many wounds. So do not raise the amounts again without asking.

## The branch gore/round-two
One commit on top of main. It is finished enough to play, but not merged, because it was tuned while a bout gave only about four wounds. With the new combat it is probably too much. What it holds:

| Part | What | Changes the look |
|---|---|---|
| Cost | drops wait in line, one pass for each painter, only new data is sent; an earlier measure had 5.3 ms of CPU a picture before and 1.4 after, 2.3 with the larger amounts, while other work ran | hardly |
| Repair | drops are born 2.5 cm off the skin (`CLEAR`). The point a blow reports can lie inside the body, and then his own chest hides the spray | more spray is seen |
| Repair | a pool that waits is always drawn; old blood does not turn fresh when trodden on | little |
| Player | src/gore_view.js: his own hand, sleeve and shield are spattered, drops fall past the eye after a head wound | yes |
| Last blow | the blade fills the wound until it is drawn, then it gushes; the pool gathers beside the body and stays when he is carried off | yes |
| Skin, kit, sand | darker cuts, fewer and uneven runs, stained cloth, runs on metal, rounder pools | yes |
| Amounts | `SHOWN`, `THROWN`, `LEAP`, `BURST`, `LOOK`, `SCRAPE` in marks.js in place of `RICH` and `SPRAY`; `BACK` in gore_view.js; `BURST`, `SIZE`, `SEEN` in gore_air.js; `FLAT` in gore_sand.js; `WIDEST` in gore_skin.js | a lot |

Suggested order, each as its own small pull request: cost, then the two repairs, then the player's own hands, then the last blow. The amounts last, and lower, or not at all. The first step to calm them is `SHOWN[0]` (24 ml in 20 s for an ordinary cut) and `LEAP`.

## Comparing the two
Serve main and the branch from two working copies on two ports, then run the same bout on both. The tool of the branch works on both:

    PORT=5240 node tools/serve.js
    PORT=5240 SEED=5 W=1500 H=844 node tools/gore/arena.mjs out murmillo "run 1;next foe;wait 0.12;eye a;wait 0.15;eye b;wait 5;eye c;beat foe;refuse;strike;wait 6;eye d;sand e foe 3"

- `next foe` runs the bout until the fight itself lands a blow. Judge by that and by `eye`: staged blows (`cut`) often fall while both shields are up, and then nothing can be seen.
- Chance is not the same in both versions where blood is thrown, so compare several seeds.
- `node tools/gore/hits.mjs 8` (branch) counts the wounds of whole bouts. After the new slashes: 110 in 8 bouts; before: 64 in 16.
- At most two browsers at once. The first picture takes about a minute without a graphics card.

## Checked and open on the branch
- `npm test` passed after merging main at 1fc225e. After that only the cap on the drawn length of a wound (`LOOK.most`) was added, and newer changes of main were merged: run it again. The limit for how far a spurt reaches in tools/gore/air_check.mjs was raised on purpose, 0.42 to 0.95 m.
- WebGPU (software adapter): drops, and skin with weapon, no errors. Not run since the joining: `KIT=1 node tools/fight/marks_gpu.mjs` (shield and cloth) and tools/gore/sand_gpu.mjs.
- Never measured: speed on a real graphics card.
- With `less`, the film on the blade is as thick as with `full`.
- The player's head that is only there for its shadow (`apart.head`) keeps a material of the marks after they are disposed of.
- If `makeMarks()` throws halfway, sand and air keep a user too many.
- tools/ending/film.mjs fails with "no fight: enter" since bouts begin with the way in. Not caused by the blood.
- No side by side with other games has been made: pictures of them could not be loaded.
