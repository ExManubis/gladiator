# Taking over Gladiatores

For someone who starts here and knows nothing of what came before. Written 2026-12-23.

## In ten minutes

1. `README.md` says what it is, `CONTRIBUTING.md` how a change reaches main and who owns which file, `NOTES.md` how the page is built. Each part has its own file in `docs/`.
2. `npm ci --ignore-scripts`, then `npm start` and open http://localhost:5173. There is no build step while you work.
3. `npm test` runs every check that needs no browser. `node tools/test.mjs arm feel` runs only those named. GitHub runs them for each pull request (`check`).

## Updating the page

The page is a folder of plain files, made by `npm run pack` in `dist/`. Any static host will do; the owner has the address of the present one. Only one person or agent should update it, always from main.

1. `git switch main && git pull`, and look that `check` is green for that commit.
2. `npm run pack`. It prints the number of files (limit 400) and the size.
3. `ROOT=dist STRICT=1 PORT=5262 node tools/serve.js`. STRICT sends the rules of the host: no inline styles, nothing from other sites.
4. `node tools/entries.mjs arena career school` in a second shell. **Do not update unless "BLOWS FALL" stands there for arena and career, and "LESSON RUNS" for the school.** The other checks do not see a page in which no fight can start; it has happened.
5. Send what changed: `node tools/changed.mjs live.json`, given the list of live files with their sha256. Names of the large `.bin` files carry their content, so send them first and `index.html`, `src` and `assets/index.json` last, and take the old ones away.
6. Write the commit under "What is live" below.

If anything is doubtful, leave the page as it is. To go back, pack an older commit and send that.

## What is live

Main `6f0620c`, since 2026-12-23, 22:25 UTC. Fought in the packed page from the menu until blows fell. The career and the school were last tried at `0730273`, just before the ending's second round (#27) and a change of one name (#29).

Merged after it, not live:
- #30, the prompt for getting out of the net (`src/fight/hud.js`, `fight.css`). Tried only outside a bout, with made-up states: fight as or against a retiarius before it goes on the page.
- #31, notes, tools and speaker files for the Latin voices. That handoff covered the original Qwen experiments.

## Known faults

- **Movement.** The gladiators look as if they limp. The cause, how to measure it and the plan are in `docs/GAIT.md`; a first repair is on the branch `claude/project-thread-olksly`, but three checks (duel, school, gatemen) fail with it.
- **Response.** Arm and shield show a press sooner since #19 and #23. Whether it now feels quick enough only a player can say: `docs/MELEE-STUDY.md`, `docs/FIGHT.md`.
- **Orange spikes.** Once, in the packed page, two long spikes of the thraex's loincloth stood in the lower edge of his own view (mesh "kit soft"). Not explained. The cloth itself did not tear in bouts of 20 s at 60, 15 and 6 pictures a second. Possibly only the way the test stepped the page: one whose camera did not follow each step showed a swollen shoulder that was not there in play. #27 repaired a near relative: a man last seen far off kept his coarse meshes in his own view, and the loincloth covered it. Not tried whether that ends the spikes too.
- **Phones.** The page reached a fight on a recent phone, then the system closed it, probably for memory. It needs less since #22, not yet tried on a phone: `docs/PHONES.md`.
- **Picture.** A blade in the sun is pure white (`IRON` in `src/hero_body.js`); feet are too smooth, without clear toes; the referee's shoe is plain; at 86 degrees things at the edge look stretched.
- **Voices.** All 20 speakers can be heard in Settings → Sound → Hear the voices. The game has 853 takes for 370 of 458 script entries. Check [VOICE-MAKING.md](VOICE-MAKING.md) for missing lines, fallback rules and tests.

## Never tried here

Checks ran using software WebGL 2. Speech and selected ending mixes were also checked by ear. Full-page WebGPU, frame rate on hardware and physical phones still need checks. The separate intro mix test flags a 6.1 dB rise during the helmet sequence against a 6 dB threshold. The same rise occurs with the earlier mixer.

## Traps

- `tidy()` (`src/tidy.js`) empties the vertex arrays after loading, except those of the men in the arena. Code that reads positions later finds nothing, and one NaN in the eye stops every fight.
- A test that steps the page by hand must call `ctx.view?.()` after each step, not only before the picture.
- Do not pack while a test runs from `dist/`, and run one browser at a time.
- What the player sees of himself (`src/own/`) is placed for his eye only, after the camera. Hits use the real pose. Keep it so.
- No figure may show the person whose scan its body came from; faces are altered on purpose. Sources are in `CREDITS.md`.
