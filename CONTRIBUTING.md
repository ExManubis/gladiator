# Playtest first

Run `npm ci --ignore-scripts` once. Start `npm run dev` on port 5210 and keep it running. Share the root URL once. Leave the existing release available separately.

1. For each playable change, run `npm run ready`. It checks imports, entry files and voice bank paths, then publishes a snapshot. Tell the player to refresh when ready. An active bout keeps its version, including assets requested later. No automatic reload.
2. Keep editing while relevant checks run in the background. For example, use `npm run test:focus -- controls exchange` for attack input or `npm run test:focus -- walk` for gait. The focus runner uses one worker. Use Studio for visual comparisons. Report any failures.
3. `npm test` performs the quick check alone. Skip it if ready just passed. Run `npm run test:release` for alpha releases and in CI. Use the full browser playtest for release or integration issues. Package a ZIP when delivering a release or on request.

Snapshots live in the ignored `.playtest/` folder. Unchanged files share disk space. After all tabs and the server close, the folder can be discarded. The next dev launch rebuilds it. Keep the same preview address for local saves. Saves are separate from other ports.

# How changes reach main

Main always works. Everybody merges their own small changes; nobody waits for one person to join them.

    git config core.hooksPath .githooks              once per clone: looks for private things before each push
    git fetch origin && git switch -c <part>/<what> origin/main
    ... change, commit, npm test ...
    git fetch origin && git merge origin/main        before you push, and at least every hour or two
    git push -u origin HEAD

Then open a pull request against main and run `tools/land.sh <number>`: it waits for `check` and merges when it is green. Never merge a red one or push to main directly. Start the next branch from main. If `check` is red on main after your merge, repairing it goes before anything else.

- **Small and often.** A first useful step within an hour or two beats a finished part next day. Unfinished things may go in when they are switched off (an address flag or a constant).
- **Only your own part.** Files with one owner are in the table. In a file of another part keep to a few lines and name them in the pull request; talk to its owner before more.
- **Long lines collide.** Git joins changes line by line. Put new code on lines of its own, and new functions in files of their own. Do not reformat code you are not changing.
- **Lists that everybody extends** (`PARTS` in src/spec.js, src/features.js, CREDITS.md): add at the end of your own group. In a conflict keep both sides.

## Built files

They cannot be merged, so each has one way in.

| File | How |
|---|---|
| `assets/hero/moves.bin`, `moves.json` | Never commit them. Change `tools/hero/moves*.py`, run `npm run moves` (half a minute) to try it, and before you commit `git checkout origin/main -- assets/hero/moves.bin assets/hero/moves.json`. The check builds them for your pull request, and main builds them again after the merge. Then pull. New recordings go into `tools/hero/recordings`, with their credit. |
| other files in `assets/hero` (bodies, skins, kits) | Only the part "world and bodies" builds them, in one branch at a time. |
| `assets/light.bin` | `npm run bake`, only after a change of geometry or sun, by "world and bodies". |
| `dist/` | Not in git. |

## This repository is public

Anyone can read the files, the commit messages and the pull requests, and a push cannot be taken back.
- No names or words of people, no links to private pages or chats, no paths of a private machine, no keys. Nobody opens or adds a `.env` file.
- Only material that may be passed on: CC0, public domain, CC BY or a free licence, with its entry in CREDITS.md. Raw scans of people stay out.
- `node tools/public_check.mjs origin/main..HEAD` looks for the plain cases. It does not replace reading your own diff.
- No file over 24 MB. Each new version of a large file stays in the history for good, so commit it when it is finished, not at every try.

## Limits of the page

400 files; `npm run pack` prints the count and size. In src no `fetch`: use getFile (src/assets.js). In a comment, the word "from" with a quoted word after it breaks the packer.

## Who owns what

| Part | Files |
|---|---|
| World and bodies | src/main.js, src/arena*.js, src/hero*.js, src/post.js, src/materials.js, src/fight/view.js, assets/hero, tools/hero, tools/pack.js |
| Combat | src/fight/{play,fighter,mind,bout,contact,feel}.js, new movements in tools/hero/moves*.py |
| Menus | index.html, src/ui/, src/fight/hud.js (also `SETTINGS`) |
| Sound | src/sound.js, assets/sound |
| Wounds | src/gore*.js, src/fight/marks.js, blood in src/sand.js |
| Every newer part | a folder of its own in src/, and a few lines where it is called |
