# Blows: cuts, thrusts and control (2026-12-23)

The aim: slashes beside thrusts, control over every hit, and weight behind it.
The bar is a AAA first-person melee game, held inside what is plausible for AD 95 (7-combat.md, docs/FIGHT.md). Every number is S.
Names and events other parts rely on: docs/BLOWS-INTERFACE.md (fixed). Controls: src/fight/controls.js (fixed unless the lead changes it).

## The idea in one breath
You choose each blow: the blade goes the way your mouse goes. Cuts are wide, bleed, are hard to step away from sideways, move the other man's shield, and open your own right side (Vegetius, R). Thrusts are quick, deep, narrow, and keep you covered. One blow makes room for the next: cut his shield to one side, come back into the opening. He does the same to you, and you can read it on him.

## Lines
| line | motion as the striker sees it | good for |
|---|---|---|
| cutR | from his right to his left, level or slightly falling | neck, shield arm, over or beside the board, belly |
| cutL | back from his left to his right | flows out of cutR; sword arm, far side past the shield's inner edge |
| cutD | down | helmet (stagger), shoulder, the rim of a shield, which it drives down |
| cutU | rising, from low right | thigh, belly, groin, under a raised board |
| thrust, low, over | as before | |
| hook (thraex) | bent blade catches the rim and pulls the board aside | opening |
Height comes from where he looks: any cut can go to neck, body or leg, because the arm is led to the aim (`lead` in fighter.js).
Who: murmillo, secutor, provocator (short straight sword, 0.45 m blade: compact cuts from elbow and shoulder, never a baseball swing), thraex (sica: his main blows are cuts; widest repertoire), hoplomachus (spear: short slashes of the point, mostly thrusts), retiarius (trident: cutR and cutL are level sweeps and rakes with both hands, cutD beats the prongs down on a board; thrust stays his main blow. No cutU).

## Rules (fighter.js, contact.js, kinds.js)
1. `order.line` may name any line; `order.strike` pressed draws, held gathers, let go drives. Without a line: as today.
2. **A cut is a sweep, not a point.** The forward 60 % of the blade is followed as a surface between two pictures. It wounds what it really passes, one part after the other (up to 3, each weaker), until a board, a shaft, metal or bone stops it. Best with the forward third at full speed; weak near the fist or when it is slow. Report as in BLOWS-INTERFACE.md.
3. **Shapes still decide.** No dice. The board stops a cut where it really stands.
4. **Cuts move boards.** A cut on the board pushes it the way the blade went (cutD drives the rim down, cutU lifts it, cutR and cutL turn and carry it), for about 0.25 to 0.45 s, more when gathered, less when he braces (`cover`) or the board is heavy. A second blow from the fitting side goes in. Cutting the same side again meets a board that is already there.
5. **Flow.** In the recovery of a blow a new press flows on if the blade already lies on that side: cutR and cutL into each other, cutD and cutU into each other, any cut into a thrust (a little slower). Draw takes about 55 % of the time, each further blow costs more breath, three at most. `fighter.flow` 0..3, `fighter.window` 0..1. Spamming must lose against a calm shield: a parry breaks the flow and leaves him open.
6. **Trade.** Cut: longer way (about 0.26 s back, 0.20 s through), wide, moves the board, more bleeding, his own shield further aside while it lasts. Thrust: shorter, deeper, less open. Thrust from behind the raised shield (`cover` held when strike is pressed): stays covered until the arm goes out, a little weaker. Gathered: harder, slower, readable.
7. **Feint**: `cover` while the arm is back, or in the first third of its way forward. **Change**: another `order.line` while the arm is back turns the blow into it, for breath and about 0.12 s.
8. **Turned aside** (shield raised at the last moment, on the right side) opens the striker, as today. Bonus: a riposte within 0.6 s draws in 60 % of the time.
9. Same rules for player and opponent. A seed repeats a fight.

## Each blow has its job (kinds.js, all S)
`BLOWS[line]`: `draw` share of the time to get the arm back, `risk` share of the time he is open after it, `stun`, `guard` breath it takes from the arm that stops it, `lift` how far it carries the board, `prey` parts it is made for, `job` in words.
| line | draw | risk | force | job |
|---|---|---|---|---|
| cutR | 1 | 1 | 1 | everything |
| cutL | 0.88 | 0.85 | 0.85 | the quick second, cheapest cut |
| cutD | 1.12 | 1.3 | 1.3 | costs a guard 1.5 times the breath; gathered on the helmet he reels for 0.6 s |
| cutU | 0.95 | 1.05 | 0.85 | thigh and hand 1.5 to 1.6 times, lifts the board furthest |
| thrust | 0.85 | 0.85 | 0.95 | quickest and longest |
| low, over | 1, 1.1 | 1.05, 1.1 | 0.9, 1.15 | legs 1.35, neck 1.3 |
A riposte, or a second blow while his board is still carried off or he reels, wounds 1.6 times (`REACT.pays`).

## Contact (HALT, REACT, GIVE in fighter.js)
A board holds the weapon 0.06 s; a cut then springs back along its own way for 0.12 s, a thrust at once, and both go over to the guard. Metal throws it off after 0.03 s. In flesh an edge goes at 45 % of its speed. `Blade.depth` keeps the weapon before the board meanwhile.
A wound under 6 or a tap on metal is a `knock`: he flinches and goes on. Above 24 he is driven a step back. New fields: `knock crack might pays` on `wound` and `armour`, `rim` on `block`, `why` on `miss` ('far' 'aside' 'breath' 'gone').
The shudder moves the picture (`feel.jar`, play.js), not the eye.

## How soon he answers (all S; measured by `node tools/fight/delay_check.mjs`)
The arm moves within two pictures of the press. A tap lands after about 270 ms (thrust) or 330 ms (cut). The arm goes back by the way of its weapon and not by the seconds of the clip (`wind9()` in fighter.js): quick off the mark, a small settle. Held, it waits and can be read; the first 0.13 s of holding add no force (`calm`).
Shield and step break off a blow while the arm goes back, in the first third of its way forward, and after the first third of the recovery (`loose`, `quit()`). After 70 % of the recovery another blow may begin.
A press waits while the body cannot answer (blow, wound, dash) and then up to 0.3 s more, 0.9 s in all; the latest one wins (hands.js). Without breath the blow and the step still come, slow and weak, and `lost.why` says 'breath'.
The opponent keeps his arm back at least `READ` seconds (mind.js), so his blows take as long to read as before.

## The opponent (mind.js)
Uses all of it by type and skill: raw men swing the same side again and again and overreach; good ones cut to move the board and thrust into the gap, feint high and go low, punish flow with a late shield, change rhythm. He reads the player's side from the shoulder and arm, with a delay by skill, and moves the board there: so choosing the side matters, and habits get punished. Fair telegraphs: each line looks different from the first 0.1 s.

## Clips (tools/hero/moves_cuts.py -> assets/hero/cuts.bin, cuts.json)
`kind/cutR cutL cutD cutU` beside `kind/thrust` and the rest, same format as moves.bin, own pack, loaded with moves by one small hook. Meta as other blows (`ready hit free by aim whoosh speed`) plus `from`, and `flow`: the second in the wind-up at which a man comes in whose blade already lies on that side. The end of cutR's follow-through is near the ready pose of cutL, and so on.
The arm drives from hip and shoulder; the blade leads with its edge; it goes on after the mark and is caught. No spins, no leaps. The shield hand answers. The feet are planted or make one step.
First person: the blade must sweep visibly through the view, cross the middle at the hit, and never pass through his own face, arms or shield.

## Feel (feel.js, view kick in play.js)
Every line is felt differently: the view goes along with the cut a little, a hit on flesh drags, on a board it stops dead and shudders, on a helmet it rings and glances off. Short stops (0.03 to 0.095 s), never slow motion for ordinary blows. Nothing may make the player seasick: turns of the view under 2 degrees, back within 0.25 s.

## Working on it
Movements: `MOCAP=<recordings> python3 tools/hero/moves_cuts.py` builds assets/hero/cuts.bin and cuts.json (murmillo, secutor, provocator there; thraex, hoplomachus, retiarius in moves_cuts_long.py). No Math.random in anything that decides (`rnd` of src/arena_man.js).
Checks: `node tools/fight/drill.mjs murmillo thraex checks`, `hands_check.mjs`, `gesture_check.mjs`, `mind_check.mjs`, `sim.mjs` (balance), `tools/hero/eye_check.mjs` (what he sees of his own cuts), film.mjs (words at its top).
