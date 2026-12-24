# Combat motion and playtest notes

The reference was the supplied 78-second Kingdom Come Deliverance II gameplay recording. These observations describe what is visible through its camera. Exact joint angles and depth cannot be recovered from that view. The arm paths in this project are original poses fitted to the gladiators.

| Clip time in seconds | Visible cue | What to check in Gladiatores |
| --- | --- | --- |
| 11.38–11.75 | The forearm passes close to the eye, the hand clears the face and the shield comes back into view. | H should start folded across the chest. The hand rises, travels away and clears the target on the right. |
| 25.80–26.55 | The attacker brings the hands above the head and opens the elbows before driving down. | The R preparation sits above guard. The elbow, fist and edge descend in sequence. |
| 26.55–27.18 | The tilted rim comes up quickly and gives under the incoming blade. | K lifts and tilts the shield, then settles so the player can see over it. |
| 39.73–40.60 | The attacker spreads the weapon arm and the shield apart. The counter makes the defender recoil. | F draws the shield in, punches with the boss and recovers. Watch the sword arm counterbalance. |
| 45.83–46.83 | The weapon hand folds across the lifted board, holds through the clash and clears the centre again. | Raise guard during a cut. Compare the rim turning out on a parry with its inward give on an ordinary block. |
| 73.93–74.06 | A forehand enters high on the right and drops across the target. | J carries across to the left even on a miss. |
| 74.06–74.65 | The defender's head turns first. His shoulders keep travelling after the head starts to come back. | Look for a short head reaction, followed by a longer twist and a step to catch his balance. |
| 74.71–75.06 | On the return the hand crosses high and close, then recedes while the point trails to the left. | Watch the size of the hand and the delay between the wrist and the tip during H. |

The clip shows sword and shield combat. The trident and net use the same timing principles with their own grip and reach constraints.

## Alpha 2 playtest

Start a single fight as the murmillo. In Directional mode move the mouse toward the side you want to strike from, hold the left button, aim with the gold sight and release. Tab toggles target lock. E stabs, the right button or K raises the shield and Space takes a quick step. For a repeatable comparison choose Buttons under Combat controls. Use J for the first slash, H for the return, R for an overhead and T for a rising cut.

1. Stand just out of reach, gather a forehand and let it miss. Watch the shield move aside, the point travel through and the elbow begin the return. Tap H during the follow-through, then try E and R on separate attempts. There should be no visit to the neutral pose between connected attacks.
2. Try the same cut at a bare upper arm, the helmet and the face of the shield. Listen for drag and a low thump, a brief ring and scrape, then the hollow impact of wood. The arm yields differently each time. A blade parry knocks the point sideways. Only a metal contact can throw sparks. There is no new indicator on the opponent.
3. Walk in a circle, brake and hold a cut. Repeat with low stamina. Watch the sword settle after a turn and the elbow sink as breathing gets heavier. Under Picture, Less movement reduces the camera response and suppresses sparks.
4. Compare a clean miss well out of reach with a sweep just past the helmet. Only the close pass should make him flinch. Watch the shoulder, grip and shield while he decides whether to come in, then compare how he protects an injured arm or side.
5. Hold a high guard as a chop descends. Try raising it late as well. Check the hilt at the top corner, the board giving and the moment the view clears. Let a bout finish and watch the losing fighter release tension before the fall.

## Testing an exchange

1. Start with a sword and shield. Compare a held block with a late guard and immediate counter. A slash passing the board must cross the sword to count as a blade parry. The collision uses the combat rig. The first-person hand follows a separate camera-space pose.
2. Repeat a side cut into an overhead several times against a skilled opponent. Look for an early high guard, then switch to a low stab. Their prediction is probabilistic and fades.
3. Try a thrust at close range and again at the edge of reach. Watch the shoulder and lead knee. Let one miss without movement input, then try manually stepping out.
4. Compare a loss from a leg blow with a torso hit. Watch for the board to lift, then drop as the knee lands. The usual appeal and verdict follow.

## Reproducing the checks

- Run `node tools/test.mjs exchange` to check sword crossings, guard timing, ripostes, combo memory and attack motion.
- Run `node tools/hero/forge_check.mjs` to check equipment geometry and grip transforms across six kits and both levels of detail.

- Run `node tools/fight/strokes_check.mjs` for holds, charged attacks, blocked recoveries and guard reactions at 30, 60 and 144 Hz.
- Run `node tools/test.mjs presence camera sparks intercept` for the opponent, footfall response, metal fragments and a close overhead with both types of guard.
- Run `node tools/test.mjs feel` for the contact mix, breath, equipment and camera impulse bounds.
- Run `node tools/fight/arc_check.mjs` to exercise the actual input, camera, skeleton and weapon. Pass one fighter name to narrow the run. The two startup messages about missing intro props and words come from the headless stage.
- Run `node tools/fight/hands_check.mjs buttons` to check explicit attacks and modifiers.
- In the game, compare tapping, holding, missing, hitting a raised shield and chaining J into H. Press K during preparation to feint. Try E at three aim heights and from behind K, then Q as Thraex. With the Retiarius, check both sweeps, the overhead, a thrust, K to parry and F to cast.

## Where to tune

The first-person sword keys in `src/own/strokes.js` give wrist, shoulder and elbow guide positions in centimetres, then roll and flex in degrees. Key 0 is held and key 4 is contact. The fighter's own clock sets the speed. The lengths and hinge plane are solved in `src/own/arm.js`. The point is steered toward the actual strike near contact, subject to the grip limits. The visual point can differ from the collision point at extreme angles.

Use `src/own/shield.js` for the board, `src/own/wind.js` and `src/own/net.js` for the shaft and cast. Full-body preparation and follow-through are in `src/hero_action.js`. That layer fades out before the original contact pose, so changes to the first-person hand path need no new move bake.

The opponent's visible body follows `src/fight/presence.js` and `display.js` after fitting the gear. While the player covers, `src/own/intercept.js` checks the other man's one-handed weapon against the visible board, then folds the elbow and moves the weapon with the fist. The trident retains its shared two-handed grip. These corrections leave both fighters' collision poses, foot targets and damage calculations intact.
