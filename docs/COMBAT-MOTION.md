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
| 74.71–75.06 | On the return the hand crosses high and close, then recedes while the point trails to the left. | Watch the size of the hand and the delay between the wrist and the tip during H. |

The clip shows sword and shield combat. The trident and net use the same timing principles with their own grip and reach constraints.

## Testing an exchange

1. Start with a sword and shield. Compare a held block with a late guard and immediate counter. A slash passing the board must cross the sword to count as a blade parry. The collision uses the combat rig. The first-person hand follows a separate camera-space pose.
2. Repeat a side cut into an overhead several times against a skilled opponent. Look for an early high guard, then switch to a low stab. Their prediction is probabilistic and fades.
3. Try a thrust at close range and again at the edge of reach. Watch the shoulder and lead knee. Let one miss without movement input, then try manually stepping out.
4. Compare a loss from a leg blow with a torso hit. Watch for the board to lift, then drop as the knee lands. The usual appeal and verdict follow.

## Reproducing the checks

- Run `node tools/test.mjs exchange` to check sword crossings, guard timing, ripostes, combo memory and attack motion.
- Run `node tools/hero/forge_check.mjs` to check equipment geometry and grip transforms across six kits and both levels of detail.

- Run `node tools/fight/strokes_check.mjs` for holds, charged attacks, blocked recoveries and guard reactions at 30, 60 and 144 Hz.
- Run `node tools/fight/arc_check.mjs` to exercise the actual input, camera, skeleton and weapon. Pass one fighter name to narrow the run. The two startup messages about missing intro props and words come from the headless stage.
- Run `node tools/fight/hands_check.mjs buttons` to check explicit attacks and modifiers.
- In the game, compare tapping, holding, missing, hitting a raised shield and chaining J into H. Press K during preparation to feint. Try E at three aim heights and from behind K, then Q as Thraex. With the Retiarius, check both sweeps, the overhead, a thrust, K to parry and F to cast.

## Where to tune

The first-person sword keys in `src/own/strokes.js` give wrist, shoulder and elbow guide positions in centimetres, then roll and flex in degrees. Key 0 is held and key 4 is contact. The fighter's own clock sets the speed. The lengths and hinge plane are solved in `src/own/arm.js`. The point is steered toward the actual strike near contact, subject to the grip limits. The visual point can differ from the collision point at extreme angles.

Use `src/own/shield.js` for the board, `src/own/wind.js` and `src/own/net.js` for the shaft and cast. Full-body preparation and follow-through are in `src/hero_action.js`. That layer fades out before the original contact pose, so changes to the first-person hand path need no new move bake.
