# Gladiatores Studio

Studio runs the game's actors and controls outside the full Colosseum. Use Node 24 with the repository dependencies installed. Run from the repository root.

```sh
npm run studio -- d1a00cd
```

Open [Studio](http://127.0.0.1:5198/). The optional revision selects the left side of **Compare**. Omit it to compare local edits with HEAD. The server reads that revision's source at startup. Both sides use the current viewer tools, vendor libraries and assets. A change to a baked asset therefore appears on both sides. Use a revision with compatible stage APIs.

## Review a change

* Start with [the referee sidestep](http://127.0.0.1:5198/?mode=motion&scene=watch&who=referee&f=64&compare=1). Both sides share the clock, route, speed and camera. Try a quarter speed, then switch to Foot placement and drag to turn. Each step is 1/60 s. Arrow keys move one frame and Space plays or pauses when a form field has no focus.
* **Joint view** projects the posed skeleton and weapon tip. Amber marks the left side, blue-green the right. The circles on the floor show planted targets. The gate outlines follow the hinges. Use this view to inspect footwork quickly. Check the shaded model again for cloth and armour intersections.
* **Movement** runs five routes across eight actor types. Each L or R marker jumps to a landing. The readout covers the portion played so far. The ankle reading measures the solved joints. The target reading measures the two foot contacts. Both are minimum signed separations across the actor's current facing. Go to closest stance jumps to the minimum ankle gap. Negative width means crossed targets. Drift is maximum horizontal movement of a target from initial plant to release. This measures the solver targets. Mesh stretch, ankle roll and shoe clipping still need visual review.
* **Character** samples a selected clip directly. Change framing, angle, elevation, exposure and sun direction or hide a helmet. Use Movement for the live procedural pose.
* **Combat** uses fixed inputs and an opponent who holds position or guards. Choose a forehand and return, shield test, moving thrust, miss or circling approach. Toggle ringside and first person. In Record, use the displayed keys with the Buttons mapping. Stop after the last strike or press Escape. Start playback at frame zero to review. Rewinding a fight rebuilds its stage to reset the other fighters and random state. Wait for the stage to finish loading before entering a new take. The last take stays in this browser. Save take writes JSON with 60 Hz input edges and a link. Open its URL while Studio is running. This replays controlled keyboard input, without mouse look, career state or a live opponent's decisions.
* **Entrance** runs the actor choreography in the test passage. Choose the gate call or dressing sequence and compare the point of view with an external camera.
* Copy scene link retains the current frame and settings. Save frame exports both images in one labelled PNG when comparing. The server is loopback-only. When sharing a scene between machines, replace the origin with the recipient's Studio origin and keep the query string.

The performance panel shows recent playback intervals, the 95th percentile and time spent simulating the latest displayed frame on the working side. Seeking forward may simulate many ticks. Comparing two WebGL scenes adds cost. Use **P** in the game to sample up to 180 game frames. The update and draw values are CPU measurements. GPU latency is not measured separately. The latest summary is also available as `window.colosseum.timings()`.

## Repeatable checks

```sh
npm run studio:trace -- attendant referee
node tools/studio/trace.mjs --json > /tmp/footfalls.json
node tools/test.mjs walk footwork ankles referee sand crowd expressions way gatemen
npm run studio:check -- --joints
```

The trace runs the actual hero rigs at 60 Hz and 1.4 m/s, including the initial settling time. Without names it tests all eight characters. For a full visual check, omit `--joints`. Start Studio before its browser check. Set CHROME to your Chromium executable and CAPTURE to an existing directory to keep screenshots. Software WebGL can take several minutes per stage. The default executable on Linux is /usr/bin/chromium.

## Verify the playable build

Use a fresh output folder. The packer replaces its own output on subsequent runs. Keep it separate from a release currently being played.

```sh
node tools/pack.js dist
ROOT=dist PORT=5197 node tools/serve.js
```

In a second terminal run the following commands.

```sh
node tools/studio/verify.mjs dist 5197
npm run playtest
```

The verifier checks source bytes against archive offsets and lengths, checks the asset index and compares every served file to the build. Omit the port for an offline archive check. The playtest drives the packed title screen, selection, brief, entry, two directional attacks, player meters, pause, resume, restart and exit. It places the opponent in reach for the attack test. It uses WebGL and a fixed clock. Use `npm run playtest -- --logic` for a faster check on a machine without a GPU. That option intercepts the bundle in the test browser to skip reflection baking and shader warmup, omits city and school and skips the final draw. It does not change the stored package or server response for other users. Verify the default graphical path on target hardware.
