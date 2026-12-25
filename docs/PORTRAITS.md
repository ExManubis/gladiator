# Arena portraits

Blender 4.3 edits the original head in metres, centred between the eyes with Z up. Only the sculpt goes back into the game. The existing rig drives the head, expressions and kit. New faces use the same UV layout.

## Make a head

Start with an original reference sheet under even light. Use the front for width, the three-quarter view for the cheek and eye sockets, and the profile for the bridge, jaw and back of the skull. The references guide the sculpt and do not appear in the game.

From the repository root, choose the name in the last column of the command.

| Role | Body | Skin | Name |
| --- | --- | --- | --- |
| Rake carrier | att3 from att | y1 | Raker |
| Player’s helmet | att2 | m1 | Porter |
| Opponent’s helmet | att | r1 | Bearer |
| Senior referee | ref | r1 | Veteran |
| Junior referee | ref2 | y1 | Deputy |
| Net fighter | ret | y1 | Retiarius |
| Murmillo | mur | m1 | Murmillo |
| Thraex | thr | y1 | Thraex |
| Hoplomachus | thr | m1 | Hoplomachus |
| Second murmillo | mur | y1 | Murmillo2 |
| Secutor | sec | r1 | Secutor |
| Provocator | sec | y1 | Provocator |
| Second provocator | sec | m1 | Provocator2 |

```sh
blender -b -t 2 --python-exit-code 1 -P tools/hero/body/portrait.py -- create /tmp/Porter.blend Porter
```

This saves the editable head and exports its sculpt. It replaces the named blend and the game data for this character. Run one export at a time because characters share an archive. With no role argument the command creates Raker.

Edit the named shape key at full strength. Preserve Basis, vertex order and seams. Keep the eyelid rims, eye centres and open neck boundary fixed. The socket guides are separate objects. When designing a new face, set the fourth value in the `cast` entry to the lateral offset per eye in millimetres. Creating the blend moves the sockets and guides as a pair and records this offset in the scene's `socket_mm` property. The exporter carries the pivot offset into the game, including for the stand-alone variant. Do not change the stored value independently of the shape. The expression keys let you inspect the underlying animation. The game adds the final blink arc, eye and lash materials, hair, cloth, pose and lighting.

Save hand edits to a separate file and export it directly. The exporter reads the named sculpt at full strength, regardless of the viewport sliders. Older Raker files also work.

```sh
blender -b /tmp/Porter-edited.blend --python-exit-code 1 -P tools/hero/body/portrait.py -- export
npm run ready
```

The original Raker variant writes body_att3.bin.z. Further sculpts store only the moved vertex numbers and offsets in portraits.bin.z, using the same quantisation as the base body. The loader carries the mouth lining along, fits the eyelids and rebuilds expression normals. When adding a head, update the role map and sculpt in portrait.py. The second value is the identifier used by the game. If it differs from the base, give that entry in CAST its own `portrait` field. The cache for covers and armour must distinguish those heads too.

## Fine detail

`tools/hero/body/portrait_paint.mjs` draws a shared 1536 × 1536 detail plate in the common face UVs. Run `node tools/hero/body/portrait_paint.mjs` from the root with ImageMagick installed to regenerate `assets/hero/portrait.webp`. Keep the lossless encoding and straight alpha. This is data for the skin shader. A colour profile or premultiplication would damage the hair channels.

The lower half contains beard strokes, lip contours and a mask for the old moustache. Above the eyes the channels carry two different brow arches, one for each family of sockets. Blue contains pigmentation and fine lip creases with 128 as neutral throughout. The settings in `src/hero_portrait.js` let the cast share this one texture and still have different beard lengths, brows, scars and skin response. Review a new detail under direct light and in shade, at both speaking distance and arm's length.

## Hair

The roots come from the blue scalp mask in the skin map. `men.sh` calls `hairline.py roots` for the shared pale and olive hairlines and again for the helmet bearer’s own scalp. The taper in front of the ear uses fine strokes on the side of the UV plate.

Edit `CUT` in `src/hero_hair.js` to change the length in millimetres, lift, part and wave of a particular head. For a curl that needs an exact silhouette, add a Catmull–Rom guide to `FRINGE`. Its first entry is the number of neighbours, followed by control points in millimetres from eye height, positive Z toward the nose. Bury the first point in the scalp. Use the profile and a view from above to judge the space under the fringe.

Each near and medium cut shares the same buffers and one strand texture. The close version carries flyaways and more rows along each bend. Tips can follow the existing head motion with a short delay. For a helmeted man, the third value of his cast entry in portrait.py names the skin supplying the scalp mask. Blender saves the hair root weights alongside the sculpt. The game hides the locks when his helmet goes on. For a receding or reshaped hairline, edit both the root weights in the Blender exporter and the matching scalp blend in hairline() in hero_portrait.js. Otherwise the original dark rim will show through.

The bearer’s dark hair greys first at the temples. He shares his base body with another attendant. Only the r1 skin on att takes the Bearer sculpt. The y1 version keeps the underlying mesh, original cut and own cache entry, including in the comparison tool.

The bearer and hoplomachus have moustaches on the existing mouth draw. In `hero_mouth.js` each root borrows the position, expression offsets and jaw weight of its skin triangle. The tip takes part of the motion from a second point closer to the lip. The fourth channel of the mouth colour separates hair in full light from enamel in the shade of the lips.

The secutor’s short beard combines a dark close crop in the skin shader with individually rooted hairs in `shortBeard`. Regenerate the shared undercoat with `node tools/hero/body/whiskers.mjs`. Its green channel picks up grey hairs. The second provocator uses the same undercoat tinted dark, with shorter locks. Each man has one shared geometry with two draw ranges so that only the inner mouth is drawn at a distance or behind the closed visor. Before changing the spacing of his eyes, look through the holes in the fitted visor at both detail levels. The fitting scene uses matching centres in `src/intro/helm.js`.

## Expressions

The eye opening is adjusted per body in `hero_eyelids.js`. Preserve the clearance at both corners and the inner, upper and lower lid loops. The blink arc prevents the cornea from cutting through partway down. Check a glance from the side as well as a straight gaze.

The upper and lower lip boundaries occupy different heights in the same UV island. Keep those coordinates and the original `mouth_like` ring. `hero_mouth.js` fits the arch and tongue to this ring after the sculpt, with upper teeth fixed to the skull and the lower row swinging about the jaw hinge. The mouth uses its existing draw and follows the original expression controls. Look for an unbroken lip seam at rest, shadow on the teeth as the lips part, and clearance during a call or grimace.

## Review

With the game served from source, capture matched PNGs of the original attendant and the rake carrier.

```sh
PORT=5240 node tools/hero/portrait.mjs /tmp/portraits
```

Compare the same pose and camera under the same light. Look at front, profile and three-quarter views, the blink at half closure, squinting, the transition under the jaw and how the tunic sits when the head turns. Then check the character during the actual entrance, where the lamps and arena light behave differently.
