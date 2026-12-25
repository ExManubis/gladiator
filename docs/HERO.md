# Close-up people ("heroes")

Goal: people close to the player (gladiators, referees, attendants) at the level of a big-budget game. The outside is finished. The crowds are finished: do not change how
they look (`src/crowd.js`, `mid`, `far`, impostors in `src/people.js`).

Bar: seen from 1 to 2 m at eye height, in the sun of the arena, a hero must hold beside a current big-budget console game.

## What a hero is

A hero is put together from parts that are made separately, so that the body can be exchanged.

| part | file | made by |
|---|---|---|
| body: skin, head, eyes, hair | `assets/hero/body_<name>.glb` | lead |
| kit: helmet, shield, weapon, greaves, arm guard, loincloth, belt | `assets/hero/kit_<type>.glb`, textures beside it | KIT |
| movement | `assets/hero/moves.bin` + `moves.json` | MOTION |
| sound | `assets/sound/` | SOUND |

- **Skeleton names** are those of the Unreal mannequin, which MetaHuman and MPFB's game rig both use: `root pelvis spine_01 spine_02 spine_03
  (spine_04 spine_05 when present) clavicle_l upperarm_l lowerarm_l hand_l thumb_01_l.. index_01_l.. middle ring pinky, neck_01 (neck_02) head thigh_l calf_l
  foot_l ball_l`, and `_r`. Metres, y up in the game, facing +z, his left is +x.
- **Rigid kit** (helmet, shield, blade, greave) hangs on one bone, named in the glTF node's extras `{bone: "head"}`, with its origin at that bone.
  **Soft kit** (loincloth, arm guard, padding, tunic) is skinned to the same skeleton.
- Budgets for one hero on screen: at most 120,000 triangles and six 2048 maps for the kit, and an LOD at a quarter of that. At most 12 heroes at once.
  Whole download of all hero parts: 60 MB at most. Maps: base colour, normal (OpenGL), and one packed picture (R occlusion, G roughness, B metal), WebP.
- Blender 5.3 as a Python module: `/home/user/bl/venv/bin/python script.py` (`import bpy`). No screen. Cycles bakes on the processor work; keep them small.

## Evidence

Evidence: the research notes on life, kept outside this repository. About AD 95: gladiators of the Flavian time.
Pompeii finds (buried AD 79) are the best model for helmets, greaves and shoulder guard. No film armour, no leather bracers, no spikes, no bare muscle
cuirass. Say in the notes what is attested, reconstructed, disputed or a guess, with the source, and be honest about what was not checked.

## Bodies, second generation (2026-12-22)
- Eight bodies (`tools/hero/body/men.sh`; `ONLY=1` for referees and attendants only) from two HSRD-100 scans on the MHR mesh, each with an altered face. `under` draws the skin in below cloth; the armour is fitted to the full body.
- `MELANIN` in src/hero_body.js corrects the scans' skin, which measures too red. Hair is left out of it.
- `man.loose` keeps hanging hands outside a tunic. `level(distance)` swaps armour for its `_lod` files beyond 9 m, back within 7.5 m.
- tools/shot.js always adds `still`, and then only the first two pairs load.

## Close-up people
- `tools/hero/body/men.sh` sets the builds and runs `finish.py`, which removes scan marks and adds tan, veins, body hair, scars and freckles.
- `src/hero_body.js`: `SWAY` and `Lag` move cloth, net and crests with speed and turns in the vertex shader. Hair is eight thin shells, drawn near only and hidden under helmets. `tile()` adds fine skin and metal grain.
- The two horn players are attendants with `extra: ['musician', 'cornu']`.
- `tools/hero/arena_close.mjs` takes close pictures in the arena and prints the memory in use.
- **Light on the men.** `manShade` in `src/softlight.js` (`MEN`, `HIGH`) gives the light of sky, sand and stands on their shaded sides. `OUTLINE` in `src/hero_body.js` is the pale edge of skin and cloth under the open sky, and the full mirror of metal at a grazing look. A bluer sky there turns tanned skin mauve. The crowd has its own light and takes none of this.
- **Metal.** `WORN` rubs edges bright and leaves hollows dull, by how much the surface bends from pixel to pixel; no picture is read for it. What it mirrors is painted in `src/hero_env.js`: sunny and shaded seats with an edge between them, dark walls between the ranks, a man's own shade on the sand.

## Four builds, muscle, sweat and dust
- All fighters stay heavy, with fat over the muscle: Galen says that they ate beans daily and were fleshy, not dense (A). Bones from Ephesus show a diet of mainly wheat or barley, perhaps with many beans, but the other people buried there ate much the same (research notes, `combat-notes/skeletons.md`; 2nd and 3rd century). Pliny's nickname "barley men" is from memory, not opened. How each type was built is a guess (S), made so that they can be told apart.

| body | build | worn by |
|---|---|---|
| `mur` | thick all over, the most fat | murmillo |
| `sec` (new) | wide shoulders, narrower waist, a little taller | secutor, provocator |
| `thr` | short and stocky, strong legs | thraex, hoplomachus |
| `ret` | tall, the lightest | retiarius |

- `tools/hero/body/muscle.py` draws muscles and tendons as strokes between points of the skeleton: `broad()` moves the mesh, `sharp()` goes into the normal, colour and occlusion maps in `finish.py`. `build` in `men.sh`: `k` strength, `fat`, `wide`, `tall`.
- `src/hero_body.js`: sweat runs change the roughness, dust is a soft gradient from the sole to the knee, `touch` darkens the skin where it meets the sand. Fine noise fades out with distance, or it reads as white speckle. `near` in the skin light was halved, because it washed the relief out.
- A tunic's cloth is draped with lowered arms (docs/KIT.md), so nothing in the game lowers the shoulders any more.
- `tools/hero/poses.mjs` puts one man in several moments of the clips into one picture.
- `kit_view.html` does not keep the hands outside the tunic as the arena does (`man.loose`), so there a hand may go through the skirt.

## Height, proportions, hands and feet (22 December, second round)
- **Height.** The men of the gladiators' graveyard at Ephesus averaged 168 cm, SD 5 (A, `combat-notes/skeletons.md`). The figures were 175 to 190 cm with heads of 25 to 30 cm. `prop` in `men.sh` (`tall, heads, thigh, shin, trunk, neck`) is applied last in `body.py`, to skin, joints, eyelids, lashes, mouth and expressions alike. The root joint must stay at 0, or the weapons hang beside the hand.

| | ref | ref2 | att | att2 | mur | sec | thr | ret |
|---|---|---|---|---|---|---|---|---|
| height, cm | 168.0 | 170.0 | 165.0 | 167.0 | 170.0 | 172.1 | 164.0 | 174.1 |
| height in heads | 7.5 | 7.5 | 6.8 (7.3 by eye: the tool catches his double chin) | 7.4 | 7.3 | 7.3 | 7.3 | 7.5 |
| before | 7.3 | 6.7 | 6.4 | 6.7 | 6.3 | 7.5 | 6.6 | 7.5 |

- `BARE=1 bash men.sh` builds the bodies only and leaves the skin pictures. The kits must be fitted again after it. `faces.py` looks for seeds whose altered face stays in the human range and away from the scan. `eyeScale` in the body file sets the size of the eyes.
- **Checks.** `arena_check` and `react_check` use the joints of `assets/people`, not these bodies, so they do not notice a change of body. `node tools/hero/body_check.mjs` compares the reach of each blow with the drawn bodies. Thrusts and cuts now end between 7 cm short of and 2 cm beyond the figures that `src/fight/kinds.js` was measured on, some other moves up to 11 cm short.
- **Fist** (`src/hero.js`): `seat` first brings haft and hand together: the wrist turns by up to 9 degrees towards a haft that lies aslant, and the haft moves at most 14 mm across and 25 mm along into the palm. Only the picture knows of it, not the fight. Then each finger bends joint by joint until it lies on the haft, and the thumb closes over the fingers. Without `seat` a bent wrist left the haft on the roots of the fingers, and they stood open in cuts from above. Worked out only within 12 m. `slide` pushes a sword up until its guard sits on the forefinger. Weapons and shields are never culled, because their bounds do not follow the hand.
- **Fingers and thumb (23 December).** `body.py` gives every finger the shape of the plain model, because the scan had a bent and torn little finger. `body/hands.py` (called by `men.sh`) splits long edges of the hand (about 11,000 triangles more for each near body, none far away) and relaxes the skin of the joints in the closed fist, then takes it back to the rest pose. In `Fist`, `CLOSE` and `GATHER` bring the spread fingers side by side, and `oppose()` lays the thumb over fore and middle finger (`OVER`); it went through the forefinger before.
- **Feet** (`src/hero_body.js`): dust to the ankle, sand on instep and toes; on shoes and wraps by the vertex attribute `high` (height in the rest pose), so that it does not swim. `SINK` in `src/hero.js` is how deep the sole goes into the sand. Men who do not fight have a calm brow.
- **Horns.** `HORN` in `src/hero.js` holds points of the cornu as measured in `kit_musician` (nodes `mouth_cornu` and `grip_l`). Measure them again whenever that kit is built on another body, or the horn hangs at the hip. The bar is held where it is as far from the lips as it is from the mouthpiece. `grasp` then brings each hand to its place, left on the bar, right on the tube near the mouth: the hand turns to lie across it and shoulder and elbow follow. See it with `kit_view.html?who=attendant&extra=cornu`, clip `music/cornu`.
- **Toes.** On the scan the toes stand up by 2 to 3 cm, and their tips showed as small holes in the sand. A barefoot man on the ground bends the ball of the foot down by `TOES` (0.13 rad) and sinks in by `SINK` (21 mm).
- **Neck and hands of the skins** (`body/finish.py`): the nape below the hair is made anew from the clean skin beside it, and the hair ends in single strands. Dark specks between the fingers are filled, and marks on the knuckles are softer. `men.sh BARE=1` rebuilds the bodies only.
- **Roughness of skin** (`skinMaterial`): wet brow, shoulders, breast and back about 0.25 to 0.4, dry skin about 0.55, dusty shins and feet 0.8 to 0.95.
- `poses.mjs` takes the name of a bone instead of the height looked at, and the camera then goes round that bone. `light_shot.mjs` has the close views `toes`, `nape`, `cloth` and `grip`.
- **View from his own eyes.** `src/fight/view.js` cuts the head off the skin anew from `b.H.get('index')`. After `wear` that list leaves out the skin under padding and arm guard, or the arm shows through its guard.
- **Torsos (23 December).** `muscle.broad()` has less fat on the breast, a firmer lower edge of the breast muscle, the arch of the ribs and ribs at the side; `roll` in `men.sh` is how far (cm) flesh swells over the belt. Furrows are hardly darkened in colour any more (.07, was .24): it looked drawn with a pencil. Dust lies on the torso where sweat does not.
- **Men who do not fight** (`calm` in `skinMaterial`, bodies `ref*` and `att*`) hardly sweat, and their necks are dull. This makes a skin material of its own, with the same pictures.

## Arms, thumb and eyes at close range (23 December)
- **Roll of the forearm** (`ArmTwist`, `evenForearm` in `src/hero_body.js`). The clips roll the forearm by up to 86 degrees at the elbow and the hand by up to 80 more. All of it fell on one place, and the padding there was crushed into zigzags. Now the roll is shared evenly by the four twist bones (`ALONG`), most of the elbow's part is taken back at the crook (`CROOK`), and skin and soft kit of the forearm are weighted by their place along the bone. Legs keep the old way.
- **Thumb** (`NAIL` in `src/hero.js`): it bends about an axis turned by 60 degrees, so that it lies over the fingers. Before, it stood along the guard, and a closed hand looked open from the front. `FIST` in `body/hands.py` is measured from this fist: change one, measure the other again.
- **Nails, folds, seam** (`body/nails.py`, after `finish.py`, once): the hard line along thumb and forefinger was a step in colour between back and palm in the scan.
- **Eyes at rest** (`body/lids.py`, after `hands.py`): the blink of the scan cut straight through the eyeball, so half shut lids still showed the whole iris. Lids that hang half way (`LID` .5, the same number in `src/hero_body.js`) are now the shape at rest, clear of the ball in every expression; `face({ blink })` runs from `LID` to 1. `lids.py skin` paints out the white of the eye that the scan had left on the lids. Run it once for each new skin.
- **Referees** (`REF` in `men.sh`): narrower shoulders, slimmer trunk and arms.

## Knuckles, faces and hair (23 December, third round)
- **Knuckles** (`body/knuckles.py`, after `lids.py`): the relaxed skin of the fist had smoothed them into one roll. Each is raised by up to 2.5 mm, the gaps are sunk by up to 3.5 mm. A flag in the file keeps it from being done twice; the mode `skin` is for new skins only.
- **Faces at rest** (`body/face.py`): mouth turned straight, corners let go, folds beside the mouth half as deep, roughness that varies over nose, cheek and beard, a day's beard. `hero.js` keeps brow and mouth still unless a man strikes.
- **Hair** (`hairMaterial`): eight shells as before, now combed forwards in locks about 2 cm wide, thin and short where the hair begins. The mask of the hair in `_m` rises over 13 mm for this.
- **Pictures of `tools/light_shot.mjs` before this date show close men as they are drawn from afar**: without shells of hair, with coarse skin and kit, because the tool moved the camera without `arena.draw()`, where each man chooses his detail. The faces and hair in them are not those of the game. The tool is mended; its triangles are therefore higher by about 1.5 million than in older notes.

## Heads without helmets (23 December, fifth round)
- **Hair** (`src/hero_hair.js`): 480 tufts of three flat locks, planted by area where `hair` in the body file says so, combed from the crown forwards into a fringe, down at the nape, and cut round the ears. The head's own surface (`Scalp`) carries them. Strands, sheen (`HairLight`) and colours (`COLOUR`) are there too. Shells of `hairMaterial` stay for cropped wool (skin m1) and for men in helmets. On referee one the shells were 48,536 triangles and 13 to 15 layers deep, the locks are about 11,000 and 7 to 8.
- **Hairline** (`body/hairline.py skin`, last step for each new skin, once): skin under the edge of the hair counted as hair, was left out of `MELANIN` and stood orange. Clean forehead now runs in under the hair, with single hairs on it; the blue of `_m` begins 5 mm behind the line. The same step brings both sides of every seam to one tone, takes out the zigzag scar (`SCARS`) and gives the dark man's neck the tone of his face.
- `hairline.py smooth` relaxes forehead and scalp of the men without helmets (once, flag `brow`): the scan had caught the hair as lumps and dents. `hairline.py roots` writes `hair` into the bodies (after the skins), `hairline.py lashes` takes the lower lashes off, which hung on the cheeks.
- **Eyes**: the shade of the upper lid lies where the lid now is, the corners are darker and redder, the wet surface mirrors more, and both eyes meet at about two metres (`look`).

## Necks (23 December, fourth round)
- **What was off.** Referee and attendants measured 34 to 37 cm round the neck; nothing showed in it, neither muscle nor collar bone. The skin that `under` draws in below the tunic began inside its opening, so the shoulders fell off like a step beside the neck. And the recordings lean the neck with the breast: seen from the side the line from nape to ear stood at 42 to 44 degrees, men who stand well have about 50.
- **Shape** (`body/neck.py`, last step of `men.sh`; `GIRTH` for each man, bodies without an entry are left alone): girth 38.5 to 41.5 cm, sternomastoid, collar bones, hollows, notch, Adam's apple. The mode `skin` (once for each new skin) puts their edges into the normals, takes scratches and creases off the side of the neck and leads its colour over from the cheek to the breast.
- **Opening of the tunic**: `open` in `men.sh` (half breadth, cm, before the last scaling) says where the skin may draw back. Wider, and the shoulder of an attendant comes through the cloth.
- **Bearing** (`upright` in `src/hero_moves.js`): the necks of men who do not fight are set back over the shoulders when drawn, at most by `HOLD`. Fighters are untouched, because helmets and boards are measured against their heads.
## Grips worked out beforehand (23 December)
- **Table.** `src/hero_grips.js` holds, for each type and hand, the place of the haft and the turn of 15 finger joints for a few slants of the haft in the palm. `node tools/hero/grip_fit.mjs [type ...]` makes it on the real skin and the real gear. Run it again whenever `body/hands.py`, the bodies, a hilt, a shaft or the bar of a shield changes. `ONLY=l` or `ONLY=r` does one hand.
- **At run time** (`Fist.hold`, `reach`, `onSkin` in `src/hero.js`): the wrist turns to the nearest slant, the joints are mixed between two slants, and elbow and shoulder bring the fist to the haft. Weapon and shield stay where the fight has them. Behind a board the wrist keeps the hand at least 58 degrees off the wood. Attendants and other bodies still use `seat` and `close`.
- **Measure:** `node tools/hero/grip_check.mjs [type ...]`, `ALL=1` for every eighth picture of all clips, `EACH=bar|haft|wood` prints each bad moment, `ROOT=` measures another copy. Skin gives way by 1.5 to 3 mm where it presses; more than 4 mm shows.
- **Shafts** are straight now (`shaft()` in `kit_arms.py`); before, they wandered up to 7 mm off their line and out of the second hand.

## His own shield, as he sees it (23 December)
- **What was off.** In the fight the rim stands 15 to 20 cm before the eyes and 22 cm below them: at rest just outside the picture, and with every sway it jumped in as a huge arc (120 times a minute at 86 degrees).
- **`src/own/shield.js`**, for murmillo, thraex and secutor: `View.update` calls it after the figure has been posed. Board, fist and arm are brought to a place given in the frame of the eye (`HOLD`), only on the figure that the player sees from inside. `Fighter`, hit tests and the other man read the body of `HeroMan`, which is not touched. The shadow on the sand follows the board he sees.
- In guard the rim stands at a like height of the picture at every width of view (`RIM`). A share of the true movement is kept (`LIVE`), so that blows are felt. The foot of the board swings out before his knees, the board goes back before the other man's point (`YIELD`) and breast to breast (`TIGHT`), and it never leaves the fist: where the arm is too short the shoulder follows, then the board.
- **Looking down** (`src/own/look.js`): the board goes aside to his left (`ASIDE`), hips and feet come forward under him (`FEET`), only for his eye. At a level look his trunk goes back when breast or neck would cross the lower edge (`AWAY`); the fists stay. The eye is never pushed harder than `GENTLE` (view.js), apart from the kick of a blow. Measure one width at a time: `own_check.mjs` with several widths places the body for the first one only.
- **Measure:** `node tools/fight/own_shield.mjs`, `OFF=1` for the state before, `WHY=1` for each bad moment.

## Fighter builds

Run these from the repository root with Blender 4.3. The create command writes
a fresh Blender file and exports the compressed offsets to assets/hero/builds.bin.z.
Keep any hand-edited file under a different name.

```sh
blender -b -P tools/hero/body/physique.py -- create Builds.blend
blender -b Builds.blend -P tools/hero/body/physique.py -- export
node tools/hero/body/torso.mjs
```

Edit the Build key at full strength on each mesh. Preserve Basis, vertex
order and seams. Export reads the key coordinates directly. Regenerate
from source after changes to body topology. The runtime applies these
offsets before the portrait, breathing and normal generation. The Thraex
also supplies the Hoplomachus. The Secutor supplies the Provocator, with
reduced displacement underneath the breastplate. Check the silhouettes
in profile, especially the belt line and the edge of the arm guard.

The Node command uses ImageMagick to draw three patterns into torso.webp.
The skin material projects one channel onto the chest using the undeformed
pose so the strands move with the skin.

### Muscle response

The fighter mesh in src/hero_muscle.js uses six corrective shapes after
the face, breath and eyelid arc. Each shape also carries a normal delta.
The first shapes flex the uncovered arm and brace the abdomen. The next
pair moves the pectorals and shoulder blades with each elbow's reach
relative to the chest. The last pair follows knee bend. Arm and leg
measurements use the final joint positions so the hand grips stay fixed.
The skinned mesh receives these shapes after the pose is solved.

Resting definition varies by build. The breastplate limits front relief,
the arm guard determines the bare side, and the head, hands and feet
stay outside the sculpt. The skin shader samples pigment and roughness
from the rest position so they follow the surface through a turn.

### Gladiator skin

Run `node tools/hero/body/dermis.mjs` with ImageMagick installed to
rebuild assets/hero/dermis.webp. This is a linear data texture. Red
and green store tangent slopes, blue stores pigment and alpha stores
water height. Preserve RGB in low-alpha texels when exporting. The same
tile is sampled at two scales to account for the larger facial UV island.

In src/hero_body.js each fighter has a pigment multiplier, sun spot
strength, pore depth and tile offset. The healed cuts use rest coordinates
relative to the chest. Surface gradients lift both the base and sweat
normals. Injury, grit and exertion layers are applied by src/fight/marks.js.

### Neck and shoulder girdle

`src/hero_collar.js` shapes the junction between the neck, shoulder
blades, clavicles and arms after the portrait and body offsets. The
origin is at upper-arm joint height. The neck tendons taper beneath
the jaw, and the back of the neck blends into the upper trapezius.
The tunic limits the exposed patch for staff. On fighters the original
collarbone weights share some elevation with the thorax. The outer clavicle
rises with the advancing arm while the sternal end stays anchored.
The same reach morphs move the shoulder blade and tighten the neck
on the advancing side. The leaner builds show more of the bony ridge.
The wrapped arm uses a smaller lift to stay inside the sleeve.

The shoulder contour is smoothed once per cached mesh, along connected
edges only. UV duplicates use the same neighbourhood. For review,
compare front, three-quarter and rear views without helmets, then
watch the shield shoulder during guard and the opposite one at extension.
