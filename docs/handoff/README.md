# Gladiatores | Handoff for the next developer

**Start at [ExManubis/gladiator, commit 4a0693d](https://github.com/ExManubis/gladiator/commit/4a0693daf8259945b1a8b7b3d6e2af75e0a4cead).** The last push advanced main by 40 commits from 3c9cd70. Local HEAD and GitHub main matched at that push. The working tree was clean at handoff. Fetch before starting in case main has moved. The last commit combines many changes, including 34 files and six new JS modules. Reverting that commit wholesale would also undo a confirmed rendering fix. No separate production deployment was verified.

This document records the state for a successor. The recommendations below are proposed work. No new gameplay pass was performed for this handoff.

## Current assessment and first useful deliverable

Combat feel and oil-lamp lighting received positive playtest feedback. Walking, entrance staging and model quality still need significant improvement. Long iterations have produced too little visible progress. The intended quality is comparable to a polished AAA first-person historical game. We have not reached it. There is no sign-off on the entrance, gait or final body shapes.

**First deliverable if development resumes** — a real-time comparison of a clothed attendant approaching, slowing, turning and stopping at the gate, from the player's actual camera. Include the man from head to toe and a stationary side view of the same movement. Show the previous build beside the candidate. Keep speed, route, actor, equipment and camera matched. Publish a playable snapshot as soon as the difference is visible. If the result is ambiguous, say so and change the approach before spending time rendering six variants.

The previous approach repeatedly optimised a joint or silhouette in isolation. We often hid equipment, used studio lighting and showed slowed footage. Useful for diagnosis, but it concealed problems with weight, timing, contacts, transitions and the renderer used in play. I also called iterations ready too early. Distinguish “available to play” from “visually reviewed” and “accepted by the owner.”

## Working agreement

- Read AGENTS.md first. **No automated tests** unless explicitly requested. Do not restore deleted checks or follow historical test commands. Screenshots, recorded gameplay and visual review are welcome. Avoid spending the iteration on verification infrastructure.
- Node 24, Three.js and plain JS. On a fresh checkout use `npm ci --ignore-scripts` if needed. Run `npm run dev` once for the local playtest server on port 5210. Keep the same root address for saves. After each playable change run `npm run ready` and tell the owner to refresh. Existing tabs retain their snapshot. The last published local snapshot was `7300629561c670496211`. Its identifier is local, so recreate from source on a new machine.
- A snapshot, Git commit, push and deployment are separate actions. Follow current owner instructions for publishing. Preserve the private-file hook, asset builds, original art sources and saves. Never assume a past request to push authorises future pushes.
- Prioritise rapid, visible improvements and candid status reports. Use reference images and observed footage before changing anatomy or animation. When parallel work is requested, divide by file ownership and integrate centrally. Many systems touch hero_moves.js and hero_body.js. Avoid concurrent edits there. No separate artist-facing studio is needed.
- Keep the interface minimal, the health and stamina display player-only, and injuries readable on the opponent. Keep the Latin voices. Preserve directional attacks, precision targeting, chaining between attack types, material-dependent impacts and hit reactions while changing body mechanics.
- docs/HANDOVER.md, GAIT.md and INTRO.md have historical value. Some commands, branch status and timing descriptions have been superseded. Prefer current source and the owner's instructions.

## 1. Locomotion — highest priority

### What has already been tried

- Earlier guard stepping kept one foot far ahead. In some directions the trailing foot could only catch up, creating a limp without a wound. The measurements in docs/GAIT.md refer to b13a801. The functions that document calls unmerged, including evened() and strides(), now exist in main. Do not reapply the old patch.
- f5e3634 added motion reference material. 7cddf7a revised stride length and heel-to-toe transfer. cef8798 changed loading, foot roll, arm swing and cloth by role. a01db5d linked chest movement to support and softened shield carry. Subsequent combat and model edits also affect the final picture.
- docs/WALK_REFERENCE.md identifies the ACCAD Male2_B3_Walk recording, frames 192–312. Its historical example compared roughly 167 steps/min in an earlier runtime with 120 in the recording at a 1.65 m/s request. **These are not current measurements or a universal target.** The reference follows the pelvis and estimates the ground. It cannot prove a planted sole stays fixed in world space.
- Earlier reports included a dragged leg on entry and after combat, a first-person leg projecting over the wooden platform, and a helper's outside arm folded behind his own back while escorting the defeated man. 3c9cd70 addressed the helper. Treat these as regression watchpoints. The current confirmed complaint is that the walk still looks wrong. No single current cause has been established.

### Where to trace it

| Layer | Relevant files and decisions |
|---|---|
| Source motion | docs/MOVES.md, docs/WALK_REFERENCE.md, tools/hero/recordings, tools/hero/moves.py and moves_end.py. Runtime assets are assets/hero/moves.bin and moves.json. Rebuild with npm run moves only for deliberate clip edits. It installs pinned Python dependencies. Preserve contact events and attack timing. |
| Movement request | src/arena.js, arena_man.js, arena_fight.js, fight/fighter.js and intro/intro.js. Compare requested travel, actual displacement, facing and turn rate. The AI, procession and player can ask for very different paths. |
| Clip and feet | src/hero_moves.js, HeroMan.update(), choose(), regularWalk(), setOff(), stepsOf(), steps(), aim(), evened(), strides(), plan(), land(). WALK_STYLE has different values by role. Ordinary walk, combat movement and actions have different branches. |
| Body and equipment | In the same file follow transfer(), arms(), walkArms(), solve(), ankle() and tether(). Then inspect src/hero.js and HeroSkin. A good sampled clip can be changed again by foot placement, shoulder offsets, grip fitting, cloth or first-person constraints. |
| Special cases | regularWalk() recognises specific clip names. First-person and busy actors bypass parts of ordinary style tuning. Inspect entrancePose and carryStride() in src/intro/intro.js, manual contacts in intro/men.js and ending-specific clips before assuming a general walk edit reaches them. |

### How to isolate the fault visually

1. Reproduce in full kit at normal speed. Use the same actor on a straight path, then braking, a turn and a restart. Choose a fixed ground feature to judge the planted foot. Include the two strides before and after each transition. Look for an asymmetric step, skating, a floating heel, snapping knee, pelvis moving at constant height or torso turning as a rigid block.
2. Compare the source recording, the retargeted clip and the solved actor at heel contact, loading, passing and toe-off. If the defect is present before solving, address retargeting or the clip. If it appears only after solving, isolate the first layer that introduces it. Temporarily bypass one correction at a time in a local visual study. Restore it before publishing unless the replacement is intentional.
3. Check whether requested speed drives clip phase while collisions or the gate path reduce actual travel. Check whether the ankle is held while the heel should roll around the ball. Check whether a stop interrupts the airborne foot or a turn rotates a planted foot. These are hypotheses. Avoid another global cadence adjustment without evidence.
4. Once free walking works, compare the referee with staff, the shield bearer and the two-handed Retiarius. Look for distinct weight and opposition between pelvis and rib cage, a shield with inertia and no wrist chatter. Then inspect forward, backward and lateral guard steps, attack entry, recovery, wounded escort and the transition out of a bout. Guard footwork need not resemble an ordinary alternating walk.
5. The visible bar is a grounded support foot, a trailing heel that releases, a knee that clears, believable weight transfer over the support side, and a stop that lands the last step. Watch the full-speed player view before using slow motion. Show any remaining weak transition explicitly.

## 2. Entrance — direct the whole sequence

**Preserve the complete skippable entrance on every ordinary arena bout.** In src/intro/intro.js, plan() returns 'full'. The old repeat-bout shortcut in docs/INTRO.md is obsolete. src/fight/play.js has special paths for a course or explicit place. Do not force the arena entrance into school. Keep the helmet fitting for helmeted classes and the helmetless Retiarius route. Tap Space, Enter, numpad Enter or gamepad A to advance. Holding for roughly 0.7 seconds takes the longer skip path. Preserve player look control.

| Beat | Source and visual questions |
|---|---|
| dark / wait | intro.js owns the beat state. men.js borrows arena actors, handles sharpening, waiting, posture and return. Are the opponent, helmet bearers and gate crew present from the first visible frame? Is each person's attention on the task? |
| helmet | helm.js moves a copy of the real helmet into the worn view. men.js lift(), bringIt() and arms() coordinate attendants. Watch fingers, palm contact, elbow reach, eye line, shadow and the handover to the rim. Look down and sideways too. |
| call | beam.js timber(t) supplies the common rigid frame. men.js carryBeam() and opens() move the crew. props.js and set.js supply props and doors. threshold.js handles sound. Inspect both ends of the bar, hand contact, body loading before lift, footwork during the turn, wall clearance, landing and release. |
| walk / sand | intro.js mine(), his(), rail(), carryStride(), frame() and finish() govern progression and transition. direction.js guides attention. Watch the ramp, gate threshold, sky, opponent spacing, first-person knees, shield and the transition to referee and combat guard. |

Current beam landmarks in seconds from the gate call are lift 1.65, land 6.05, rest 6.30, first opening 8.95, open 11.85. Use these to find frames. The older 7.6-second call description is misleading. If timing changes, keep the carriers, timber, doors and contact sounds on the same clock.

Prior work includes 5029f92 for choreography, fc00a86 and 53008e5 for the beam and wall clearance, 11530ed for the crew, 3f883bf and cfd6c66 for helmet contact and staging, and 6241fd5 and e329e8b for lamp bounce and wick motion. The owner preferred the revised light. Interior illumination should read as Roman oil lamps and reflected light, with daylight entering through openings. Preserve the blue exterior sky.

Missing actors, a grey exterior during the reveal, the projected leg and omitted repeat helmet were reported earlier. The owner still dislikes the sequence overall. Do not state those individual bugs are all still active, or that the sequence is fixed. Capture a continuous current run first. The historical Entrance-review.jpg is a montage and cannot establish timing. Check actor visibility and release after a skip as well as a full run. If a body disappears, distinguish a missing actor from a visible kit with invisible skin.

For the next pass, choose the worst uninterrupted interaction. For the beam, review the approach, grip, leg loading, shared lift, turn, landing, hand release and step away as one action. If hands follow the timber but the feet do not support the load, fix the paired body paths and steps before adding camera motion. For the helmet, watch the attendant anticipating the weight, settling the helmet, letting go and withdrawing. The player should be able to look away and back without seeing a broken pose. Keep the first-person perspective and diegetic sound.

Read docs/INTRO-HISTORY.md and INTRO-GAMES.md with care. The latter explicitly labels several video sources as title-only. Do not claim to have watched those references. tools/intro/film.mjs documents beat-based still capture. men_stage.html and helm_film.mjs are narrower visual aids. They do not replace the live page.

## 3. Models, deformation and equipment

### What is in main

The six classes share four base shapes. Murmillo uses mur, Thraex and Hoplomachus use thr, Secutor and Provocator use sec, Retiarius uses ret. src/hero.js assigns cast variants, portraits, colours, grips and equipment. A change to a shared build can affect two classes differently because the kit and active arm differ. Check the second cast member where available.

- **Source and runtime geometry.** See docs/HERO.md, PORTRAITS.md and KIT.md. src/hero_body.js loads the base mesh, applies physique and portrait deltas, sets lids, sculpts anatomy, adjusts finger weights, builds muscle and collar corrections and computes normals and morphs. It also handles garment coverage and lower-detail geometry. The final silhouette includes runtime corrections absent from the editable Blender file.
- **Editable assets.** This directory contains Models/Bodies/Builds.blend and 16 portrait files under Models/Blender. tools/hero/body/physique.py documents the Build keys and export. Keep the Basis and vertex order unchanged. Follow docs/PORTRAITS.md and tools/hero/body/portrait.py for faces. Work on copies. The game loads assets/hero/builds.bin.z and portraits.bin.z. Avoid regenerating an entire bank for an isolated change without keeping its other variants.
- **Anatomy.** src/hero_anatomy.js covers rest relief, complexion and breath. hero_muscle.js adds build-dependent shape and corrective morphs driven by final bone motion. hero_collar.js adjusts neck, clavicle, trapezius, deltoid, upper back and skin weights across mesh seams. hero_arm_relief.js and hero_wrist.js cover fingers and wrist. Facial work is split among hero_portrait.js, hero_hair.js, hero_eyelids.js and hero_mouth.js.
- **Equipment.** hero_weapons.js, hero_forge.js, hero_shield.js, hero_armour.js, hero_helmet.js and hero_waist.js provide equipment detail. hero_cloth.js simulates the outer wrap. Check src/own/ for the player's view, and src/fight/view.js for camera and pose interactions. Dropping kit for an anatomy study can conceal clipping and first-person issues.

### Where refinement fell short

**Chest, collarbones and shoulders.** The owner identified a dip between trapezius and shoulder, especially on Thraex, humps in the back during extension, a distorted chest in profile and angularity near the clavicle. Multiple layers of local offsets, smoothing, normal-map edits and bone weights made it difficult to tell which layer caused a bulge. Earlier neck and shoulder milestones are 7a530a8, 07e08f4, b0ee3fb and 6cd9809. The later chest changes are folded into 4a0693d.

A first attempt at flattening the lower chest created a second bump higher up during the Secutor's arm lift. That correction was broadened and reduced. The next pass removed an overlapping rest ridge, softened the clavicle and groove, adjusted the upper pectoral fan and blended weights farther across the chest. The Secutor comparison shows a modest change. **The requested final six-class film was cancelled when work stopped.** The code was saved. The earlier Chest-Profile, Chest-Turn and Chest-Reach sheets predate the final collar adjustment. Secutor-chest.mp4 shows the last pass on one class. The owner did not approve the final shape.

For the next model pass, compare the unmodified base, Build shape, runtime rest mesh and posed mesh from the same camera. Start with Secutor in profile and Thraex at three-quarter view. Use even matte light to separate silhouette from highlights, then put the actual skin and lamp light back. Compare neutral, guard, full reach, overhead and return. If the ridge is visible at rest, correct the broad rib cage and pectoral planes in the source shape first. If it appears only under rotation, inspect clavicle influence, upper-arm twist and corrective morph weights. If only a highlight moves, inspect the scan normal and cavity maps. Keep the notch at the sternum, a shallow clavicular arc and the narrowing groove into the upper arm. Avoid smoothing the entire shoulder flat. Recheck the Provocator plate and the Retiarius shoulder guard.

**Weapon arm and hands.** Early wrist-only corrections made the raised arm look broken. The owner repeatedly flagged that. The useful workflow was reference poses, bare arm with the grip visible, then armour, first-person and outside views. Keep the thumb side, forearm roll, elbow plane, grip and weapon axis readable through recovery. For Retiarius inspect both hands on the same trident shaft and the left elbow behind the shoulder. An isolated good frame does not establish a good motion. See docs/COMBAT-MOTION.md for observations from the owner's KCD II clip. It is a timing and movement reference, not measured 3D joint data.

**Cloth and collision.** A raised thigh could flip the linen above the belt. The previous response reduced friction and contact energy, softened the thigh-following motion and added an inner linen layer in hero_body.js because the covered hips are partly removed. The inner layer closes a visible void. It does not prevent outer cloth penetration. Thraex and Provocator still showed brief pinching or clipping at extreme flexion. Check the trim against the thigh, upper greave and straps on the way down as well as up. Include the school and a low first-person look. Keep cloth changes separate from foot placement changes.

### Rendering regression to protect

The owner reported missing bodies in the entrance, arena and school, then confirmed the game worked after the fix. In the combat stage, three skin fragment shaders with wounds used 17 samplers, above the 16 available on some devices. src/softlight.js now optionally samples the three baked 3D light grids at vertices. src/hero_body.js selects that path for skin. The observed fragment count fell to 14. Fine directional shading remains per pixel. Preserve this margin when adding textures.

The original WebGL capture on this machine already showed bodies. A separate WebGPU capture lost its device. Neither establishes the exact failure on the owner's hardware. If symptoms return, record browser, backend, class, view, whether equipment and shadows remain and any shader errors. Check the real lighting, wounds, shadows, first-person geometry and distance changes. A simple portrait render omitted much of that load. For first-person-only failures inspect src/own/look.js and the arena geometry exclusions in src/tidy.js. For missing whole actors inspect intro/men.js and src/arena.js visibility and ownership first.

## 4. Evidence and continuity

Browse the [models and references](Models/), [editable portraits](Models/Blender/), [body studies](Models/Bodies/), [walking reference](Walk/) and [entrance frames](Entrance-review.jpg).

The companion files are unpacked alongside this document. Paths below are relative to this directory. They are historical evidence across different revisions. Never apply old patches from shared folders over main.

| Files | Use and limits |
|---|---|
| Walk/Front.png, Profile.png, Walking.mp4 and WALK_REFERENCE.md | Recorded versus runtime phase and rhythm reference. Read the capture assumptions. |
| Walking-pass-three.mp4, WalkPass/Comparison.png | Earlier clothed movement comparison. Use to identify what was tried. Record a fresh baseline at the current commit. |
| Entrance-review.jpg, Gate-comparison.jpg, Oil-lamps.jpg | Prior staging and lighting stills. No continuous current entrance recording is supplied. |
| Models/Bodies/Builds.blend, Models/Blender/, Models/References/ | Editable sculpts and generated reference sheets. Keep separate from runtime assets. |
| Models/Bodies/Murmillo-Secutor.png and Thraex-Retiarius.png | Reference builds, not in-game captures. |
| Models/Bodies/Chest-*.jpg, Secutor-chest.mp4 and Back-motion-02.mp4 | Previous anatomy comparisons with different scopes and dates. |
| Models/Arm-study/ | Reference poses, weapon contact and trident recovery studies. Handheld items were hidden in some unrelated anatomy studies. |
| Models/Cloth/Cloth-in-motion.mp4 | Six-class half-speed comparison with handheld equipment hidden. |
| Combat-first-person.jpg and Combat-side.jpg | WebGL combat stage after the sampler change. These do not show the full arena. |

The full source is in GitHub. This collection is supplemental and excludes the full repository, temporary render directories, old patches and original user uploads. It is not a standalone build. The original conversation contained footage that may be unavailable to a new session. Check what is actually accessible before claiming to have studied it.

### What to report at the next handoff

Give the base and candidate commit or local snapshot, which actor and route changed, a normal-speed clip in the actual game, what visibly improved and what remains wrong. Explicitly flag any hidden equipment, slowed footage, staged lighting or missing classes. If the owner cannot see meaningful progress, stop repeating the same adjustment. Return to the earliest layer where the movement or shape diverges from the reference.
