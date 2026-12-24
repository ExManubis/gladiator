# Colosseum walk: working notes

Three.js 0.187 with its WebGPU renderer. It falls back to WebGL 2 where WebGPU is missing. No build step.

    npm start        local server on http://localhost:5173 (needs only Node)
    npm test         quick module check after installing dependencies
    npm run test:release    release checks
    npm run check    measures the model against the reference and walks the main routes
    npm run bake     rebuilds assets/light.bin; run after changing geometry or the sun

Use `npm ci --ignore-scripts` for development tools. The page itself uses the copies in `vendor/`.

## Where things are

- `src/spec.js`: every dimension with its evidence grade, and the text shown for each part. Start here.
- `src/plan.js`: the four-arc oval and the 80 bays.
- `src/seating.js`: the seating bowl. `src/building.js`: everything else.
- `src/seating.js` and `src/building.js` make plain shapes to walk on. Groups named `solid:...` are never drawn.
  What you see there comes from `src/interior-seats.js`, `interior-rooms.js` and `interior-under.js`, cut with `src/mason.js`
  and put into the scene by `src/interior-detail.js`. Both read the same numbers, so keep them together when you change one.
- `node tools/leaks.js` looks for places where you see behind the stone.
- `src/player.js`: walking. `src/materials.js`: stone, light and evidence colours.
- `tools/sky.py`: turns a sky photograph into the two sky files.
- `tools/textures.py`: builds the surface textures from Poly Haven scans (needs numpy and Pillow, fetches the scans itself).
- `tools/wgsl.js`: checks that all materials compile for WebGPU, on machines that cannot draw with it. `SIZES=1` prints the length of each fragment shader.
- `tools/surfaces.html`: test page with samples of every material. `PAGE=tools/surfaces.html node tools/shot.js out "wall=g.near('travertine')"`

## Loading, safety and speed

- `src/assets.js`: every download goes through it (`getFile`, `loadPicture`, `PictureLoader`), because the published page keeps its
  pictures in archives. Never call `fetch` or a three.js loader with an address of your own.
- `node tools/pack.js` makes `dist/`, the published page (288 files). The host takes 256 files and 64 MB in one upload, so send it in parts, index.html and src last. It refuses archives that begin with a picture, so pictures and sounds stay files of their own. Try it with `ROOT=dist STRICT=1 PORT=5180 node tools/serve.js`, which sets the
  same strict rules as the host. `node tools/shot.js` and `tools/count.js` work with it too.
- `src/safety.js`: WebGPU is tried first; when it fails the page loads itself again once with `#webgl`.
- `src/mesh.js`: `pieces` and `clusters` cut large shapes up so that those out of view are not drawn. Use them for anything over
  about 50,000 triangles that surrounds the visitor. Something added after the start: `await ctx.warm?.(mesh)` before it is shown.
- `src/materials.js` lists stone that is closed and drawn from the front only. A shape wound the wrong way disappears there.
- `node tools/count.js` counts draws and triangles for each pass. `tools/gpu.js` runs the page in WebGPU without a graphics card
  (slow, several minutes; needs `?least&low&still`).
- Address flags: `webgl`, `high`, `low`, `still`, `least` (smallest WebGPU limits), `stay` (no fallback), `nowarm`,
  `break=addCrowd` (one part fails), `without=addCrowd`. Key P shows the frame rate, draws and graphics memory.

## Surfaces

The textures hold stone without joints. `src/materials.js` lays blocks, slabs and boards in the shader (`LAY`), so each block gets
its own piece of stone, tone and tilt. Courses 0.6 m high (2 Roman feet) and all block lengths are assumptions, and so are the choice
of coloured marbles, the plain red band on the corridor walls (`BAND`). Painted walls that survive there are of the 2nd or 3rd century. The travertine is composed: no ready scan was found.
Seats read the `shade` attribute to find their front edge, which is drawn worn and lighter.
Other parts can add materials with `mats.make('name', { tex: 'marble', lay: 'slab', tint: '#fff', rough: 0.4 })`.
Use `travertinePlain` and `marblePlain` for carved work of one stone. `grade` and `shade` may be missing on a mesh.

`tools/marbles.py` paints the coloured marbles and the banded white one (needs numpy, scipy, Pillow). No source names the marbles of the
corridors: serpentine breccia, Numidian yellow, Euboean green bands, porphyry and the Marmara slabs on the walls are guesses (S).
The arena wall uses `marblePodium` with `assets/podium.jpg` (`python3 tools/marbles.py podium`), which holds values: broad bands, thin veins, grain. Option `veins` gives each slab of
`SHEET` (4 m, `src/spec.js`) its own cut, turn and tone. Option `arena` darkens the foot of the wall and the gate and cools the shade. Slab size, veins and polish are guesses (S).
The joints of the arena wall are modelled: 3 mm wide with bevels of 1.3 cm, and each slab stands up to 2 mm before or behind the next and leans a trace (`GROOVE`, `proud` in `src/interior-seats.js`). Rims of shields and rakes left slanting strokes at hand height (`graze`). The slabs stand in two rows with a level joint 1.92 m over the sand (`JOINT`) and are about 1.2 m wide, 4 Roman feet (`WIDE`). The research holds no size of a slab, only that the wall was clad in marble, so all of this is S; before, one row of 1.9 m slabs looked too large. In the shader a broad band of `podium.jpg` only says where the stone is veined; streaks and long lines are drawn from finer copies (`streak`, `lines`). Splashes at its foot rise unevenly (`tall`), and hands and shields have rubbed it at chest height (`rub`), S. The cheeks of the gates are clad in the same way (`cheek`). `spill` in `src/interior-rooms.js` lays a tongue of real sand over the line where the ramp meets the arena. Chips lie along the moulding of the foot and the level joint. No bronze clamps are shown: the research names none for this wall. All S. `gateStone` is the plain grey stone of the gate frames. The green breccia is laid at 1.15 m a picture, and no two panels share a cut.
`src/interior-look.js` holds finer looks (option `look` of `make`): patina, tool marks in tuff, dirt on brick. Below ground it also adds soot and damp.
`src/interior-fine.js` paints the numbers in the corridor, the soot above lamps and thin daylight under the trapdoors (all but the numbers S).
The picture of the brick floor covers 1.3 m; its light and dark bricks are drawn together and other tones laid over them, so that it does not repeat. `least` is the least light between two lamps.
There the patches where daylight lands multiply the floor under them, so bricks keep their drawing (`SPOT`, `WASH`). `above()` hides the building above while the visitor is
below and away from the open stair; it moves to layer 5, which only the still shadow maps see. The reference gives herringbone brick but no size: 13 x 3.25 cm is a guess (S).
All stone has a slope-scaled polygon offset, because thin edges seen from the side showed through vaults as white dots.
- Sand, grit, grain and road textures hold values, not colours. The arena reads `sand_n.jpg` (soft relief: slopes and an almost even tone) and `grit.jpg` (grains of 1 mm, each with its own tone and lean; the few above 0.95 glint). No shadow is painted into them any more: relief lies in the slopes only and the sun of the shader lights it, so they need no rebuild when the sun moves. `python3 tools/textures.py sand crumbs grit` makes them. `crumbs` gives `sand_n.jpg` its tone (crumbs, clods, dark grains in hollows): with the sun behind the eye slopes hardly show and this tone is what is seen. `timber` needs `finer` after it, once: it halves the grain.
- Small stones, old trails and scuffs are worked out in `src/materials.js`, not read from a picture. `trails` lays lanes with a left and a right sole in turn, toes forwards, in pieces of 9 m; two fields of them cross, bent by slow noise. `oldMarks` holds only drags and turns of the foot, dense where the pairs fight (`PLACES`): separate ovals and pairs of dots looked stamped. Where a print is smaller than a pixel the lane stays as a faint line. Beyond some ten metres `swell` reads the relief picture four times larger, for low ground between half a metre and three metres; it is weak from above, or the sand looks like dunes from the seats. PACE, WIDTH, PIECE are S. `tracks` holds what the men do now, within nine metres. The grains are read at three sizes (1, 3 and 9 mm) and fade by what a pixel covers on average, not by its length: at a flat angle its length made them vanish two steps from the eye and left soft blotches. Large patches of tone are kept weak for the same reason. Keep the near contrast low: stronger, the ground looks like soil or dried mud (seen and rejected). The wind ripples were dropped: from afar they looked like finger prints.
- A small function with `setLayout` (`hash`, `oldMarks`) stands once in the shader instead of a copy at each call.
- `grain.jpg` is left for the street and the square.
- The sand has raked, trodden and damp zones in `src/materials.js`, all guesses. `makeSoles` in `src/sand.js` darkens the ground where sole and sand meet, and raises a real bank of sand about 1.8 cm high round and under each sole (at 2.7 cm feet stood in craters, at 1.2 cm they stood on a floor); limbs of a man who lies or kneels get the same (`LIMBS` in `src/arena.js`) (`HEAP`, material `sandBank`), so the foot is sunk in it and no hollow shows before the toes. Ground and bank share one curve (`contact`), or a ring shows where one ends. `src/arena.js` lays old footprints as trails of left and right feet: in through the gates, round the fights, and short steps to and fro between the pairs, where the ground is churned. Prints lose their edge in some minutes (`LAST`). The picture of the prints is bent (`BEND`): 3.5 mm a texel at the visitor's feet, 20 mm at its rim, same memory; and the grains shift the reading by millimetres, so that edges crumble. A bare sole is 9 by 25 cm; two in five turned on the ball. Rake lines are bent and broken (`STROKE`), lie in patches only, and leave a strip of some three metres along the wall free, where the men who serve walk round (`beside`).
- `square` is the pavement outside, `cippus` the posts, `shield` the aged bronze. Dirt at joints: `seam`. Sand on the arena wall: `foot`. Wheel tracks: `WHEEL` in `src/city/look.js`. Slab sizes, tracks, tooling and chips are guesses.
- `tools/steady.js` moves the camera 1 cm and measures flicker. `PAGE='tools/city_test.html?still&low' node tools/wgsl.js` checks the street shaders, `PAGE=tools/sand_test.html` the sand marks. Materials with their own `mrtNode` must be drawn there with two outputs.
- `src/post.js` pulls down places much brighter than the view is set for (`KNEE`, `SHOULDER`, `SPREAD`).

- `numidian.jpg` (`tools/marbles.py numidian`) is the giallo antico of the box columns and inner panels, material `marbleYellow`: broken yellow stone healed with wide soft ochre seams (S). `giallo.jpg` stays on the outside, which is finished as it is.
- Each face of a beam reads its own piece of the board picture (`own` in `src/mason.js`), and `beam` in `src/interior-look.js` makes posts greyer or browner by where they stand.
- `paving` lies further back than other stone (polygon offset 3.5), because the marble of the senators' corridor overlaps it at the passages.

## Light

- `src/lightgrid.js`: strength and colour of sun, sky, linen and lamps, and the format of `assets/light.bin`. Run `npm run bake` after a change.
- `src/softlight.js`: reads the grid in a material. Materials made elsewhere call `ctx.addSoftLight(material, colourNode)`, or they are black in the shade.
- `yardShade` in `src/softlight.js` gives the shade of the open arena its direction, which the baked grid hardly has: cool on what looks up; warm from below beside sunlit sand (`RISE`); deep in the shade warm and level from the sunny half of the arena (`SUNNY`), so faces turned away from it fall dark. The amount stays that of the grid. It applies where `grid.yard` is set or a material has `arena`: sand, arena wall, gates, fighters. The amounts are chosen by eye. `tone_` and `foot` in `src/materials.js` darken and slightly cool the sand in the shade, keep marble in the shade neutral, warm the foot of the wall only where sunlit sand lies before it, and add occlusion at walls and jambs. `CLOSER` in `src/post.js` makes the contact shading stronger for an eye in the arena only. `SUNNY` is tied to the sun: change both together.
- `manShade` in `src/softlight.js` is the same for men (a grid with `men: true`, set in `src/arena.js` for `heroLight`): beside sunlit sand warm light from below (`MEN.low`), level light from the sunny stands, cool sky from above, each falling off quickly from its own side, so that a body is round; his own shadow weakens the light from below on the side away from the sun (`own`, `tall`); in the shade it is `yardShade`. The grid says how sunny the sand is. Men read the grid at least 1.35 m above the sand: its lowest cell lies half in the ground and holds half the light. The amounts are higher than the sums would give, because the film curve presses dark tones together (S).
- `sunRim` in `src/softlight.js` makes the sun up to `RIM` times brighter on men where it comes from behind and grazes them. `src/arena.js` puts it on their materials as `sunRimNode`, and `src/shadows.js` multiplies the sun with it, so the edge lights up only where the sun really falls. S
- `NOON` in `src/post.js` deepens shade and colour for an eye on the sand only (`yard`); seats, rooms and corridors keep the older grade. `WHITE` in `src/exposure.js` has a value of its own there too. Sand is darker and warmer against the sun, because one sees the shaded side of its grains.
- `AIR` in `src/post.js` is the lit dusty air of the bowl, added by depth in the finishing step, so it holds for the crowd and costs the materials nothing. It is on only for an eye that sees sky light in the grid (`airy`), not in rooms, corridors or outside; `?noair` turns it off. `CLOUD` and `fights` are the low dust where two men fight; `haze` in `src/arena.js` moves it with them. The older `HAZE` and `DUST` in `src/light.js` stay.
- Polished stone with `arena` and `gloss` works its reflection out (sunlit sand below, seats level, awning and sky above) and reads no texture for it. Indoors `gloss` still reads the grid.
- Lamps in the senators' corridor hang and stand in bays `k % 4 === 3`. Moving a lamp needs a new bake, or the light stays where the lamp was. `lampPools` in `src/softlight.js` (option `hall`) shapes the baked light on floor, slabs and vault there into a pool under each hanging lamp; the places come from `spots`, filled in `src/interior-rooms.js`. It costs a loop over 20 places and saves one texture read.
- `src/shadows.js`: whole building (still), near the visitor (still, sharp), moving things, and the moving things a few steps in front of the visitor (7 mm a pixel, harder where the shadow touches its thing). Moving meshes call `ctx.markDynamic(object)`. After moving something still, call `ctx.redrawShadows()`. The edge of the two sharp maps widens by about 1 cm for each metre to what casts it (`touching`, `WIDE`): four readings lifted towards the sun find the distance, nine turned by a different angle at each pixel make the edge. 13 readings each; the whole building takes 4, the moving things 4.
- The awning is not in the shadow maps. `src/shadows.js` works its shadow out from the numbers in `src/roof.js`, with an edge about 30 cm soft.
- `src/quality.js`: `?high` and `?low` fix the quality. Without them the page measures frame time and lowers pixels, the near shadow, the size of the contact shading, then no contact shading.
- `src/exposure.js`: eye adaptation. It keeps sunlit stone below white (`WHITE`, lowered from 0.66 to 0.47 because sunlit sand was a pale sheet), and takes away part of the colour of lamplight. `src/post.js`: glare, film curve; outside and inside have their own values, and the change happens in the outer wall. `src/occlusion.js`: contact shading and the light that near things throw onto each other, at half size. See-through materials must leave the second picture alone; `leave()` in post.js sees to it, except for custom blending. `?plain` turns the last one off, `?showao` and `?showglow` show the contact shading and the light from near things, `?film=agx|aces|neutral` compares curves.
- `tools/light_shot.mjs` draws the same moments again, to compare light before and after a change. It loads the city; `NOCITY=1` leaves it out, which is quicker, but then the far end of the gate is blank white with the stub of a boundary post in it. It waits for a page frame between pictures: the scene is drawn only once per frame.
- The street seen through the dark gate passage used to be blank white. `STREET` in `src/post.js` keeps 36 percent of its light, under a thin veil of lit dust (`VEIL`), for an eye in the arena, and lets go as the visitor walks into the gate. Without the city it is still a pale sheet. `passage` in `src/materials.js` turns the stucco of the gate vaults into a smooth vault where its mouldings are thinner than a pixel.
- `tools/lighttest.html?rt` is a small scene that also runs in Chrome's software WebGPU, which cannot draw to a page canvas but can draw to a texture.

## Visible parts that are guesses

- The exact oval. It is built from four arcs on a 3-4-5 triangle.
- The wall thicknesses between corridors. Vault heights are read from the section of 1888: good to 0.4 m on the ground, 0.7 m above.
- Stairs from the second storey to its upper level and to the third storey, and the stairs to the colonnade (`turning`, `ringUp`, `toColonnade` in `LAYOUT`).
- Passages between corridors III and IV: one bay away from where the plan of 1877 has them, because the seat exits stand there.
- One exit of the middle zone in each quarter stands in bay 5, not 4 as on the plan. The long stair fills bay 4.
- Row counts and the walkways between the zones, see below.
- The exact place of the high wall, the form of the wooden seats, the canopies of both boxes.
- Statues, shield size, column diameters and mouldings.
- How the awning was hung, and its shape.
- The underground of AD 95: the 14 walls are those seen today. The widths of corridors B to G, the places of lifts, niches and platforms, and the ramps' size are guesses. The stair down is a modern aid.
- The gate ramps, which join the floor of corridor IV to the sand 1.05 m lower.
- The arena gate: round pivot posts in bronze shoes, stone frames 18 by 27 cm, the threshold stone under the open leaf, a hand wider than the leaf, the coping stones and upright end stones on the stepped side walls, the rebate and cornice of the side doorway, the threshold and frame of corridor V, the stones on the stepped side walls. No find from this gate is cited; pivots are the usual Roman way.
- The rope wound on the drums of the lifts (`hemp`).
- The hanging lamps in the senators' corridor (`HANGING`). They give the light at its far end a source.
- The city around the building. The main monuments stand at their map positions; houses, side streets, trees and most fronts are guesses.
- The sun direction. It uses 112 degrees for the long axis; Fabiani and Fraioli (Fasti Online 193, 2010, table 2) measured 110.33.

- All of the inner finish in `FINISH` in `src/spec.js`: mouldings, parapets, doors, curtains, chairs,
  the marble pattern in the boxes and the senators' corridor, stucco frames, the winches' exact form and the stores below.
  Attested behind them: marble parapets with plants, hunts and animals (undated here, so shown plainer), stucco on the axis vaults,
  28 winches and lifts in the second curved corridor, eight men on two floors, lead weights, four small doors to the arena.

## The section

Rows follow Bomgardner: 12, 19 and 7 in stone, with at least 11 in wood (attested). 20, 8 and 8 rows would fill the section just as well,
so the fit proves nothing; 12, 19 and 7 is used because it is published as a scheme. The Arval record of AD 80 needs at least 8 in the lower zone.
A row is 0.73 m deep (Beste and Rea). Its rise of 0.44 m comes from the slope of 31 degrees. The walkway widths and the split of the
middle zone after its tenth row are guesses. Change `CAVEA` in `src/spec.js` to try other counts; `npm run check` tells what breaks.
The second and third floors lie at 13.0 and 24.45 m, about 2 m above the cornices outside, as on the section of 1888, so the arches stand on the pedestals.
`L2` and `L3` are the cornice lines of the outside wall. For floors use `FLOOR`.

## Left out on purpose

- A fence, net or roller at the arena edge. The marble shows no fixing holes, and the poem that describes them is about Nero's amphitheatre.
- The light shafts in the crown of corridor III, which the section of 1888 shows.
- The two galleries and four long chambers of the underground: their places are not published.
- The Passage of Commodus, and the tunnel to the gladiator school beyond a closed door.
- The Temple of Venus and Roma and the Arch of Constantine, which are later.

## Statues and awning

- `src/statue.js` and `src/awning.js` draw them. `tools/statues` makes the statue and linen files.
- To rebuild: Python with bpy, numba, scipy, scikit-image, fast-simplification, xatlas and Pillow. Set `STATUES_DL` to a folder with the MakeHuman data (`mh`), its targets (`tg`) and the Poly Haven bust (`ph`). In a scratch folder run `figs.py NAME`, then `finish.py NAME` for all eight figures, then `pack.py assets/statues`. `linen.py assets/statues` makes the cloth.
- Guesses: who the figures are, their dress, gestures and paint. The drapery is simulated, not copied from a known statue.
- Guesses: cloth strips, pulleys, ropes, their colour and their layout. No ropes run to the bollards, because the bollards look like fence posts without deep foundations.
- The 12 light wells of the service corridor, the hunting scenes and animals on the parapets, and stucco figures.
- Open trapdoors. All 28 are shown shut, with their ramps below.

Sources for the inside: Beste and Rea 2022 (publications.dainst.org), the park pages on barriers and on lifts (colosseo.it),
history.com and Il Post on the 2015 lift, Calpurnius Siculus, Eclogue 7 (penelope.uchicago.edu).
## City

`src/city/plan.js` holds hills, terraces, streets and house plots; `node tools/city_plots.js` must be run after changing it.
`src/city/kit.js` is the geometry kit, `houses.js` the houses, `monuments.js` the named buildings, `look.js` the shading.
The sun shadow map only covers the amphitheatre. The city uses a map of shadow heights made at load time instead (`siteMaps`).
Within about 170 m of the middle, `sunmap.js` also draws one still sun shadow map of houses, trees, posts and street goods. It is made once at load, so it does not follow a moving sun.
`passers.js` puts 150 people in the square and streets. They share `ctx.people` with the seats, so the library loads once.
The city uses 112 degrees for the long axis (`SUN.axisBearing`), like the sun. The Temple of Claudius is set from that. Places set straight in model coordinates (Baths of Titus, Ludus, Golden House, vestibule, Palace, Meta Sudans) were not turned by the 1.67 degrees.
The game's draw pipeline crashes Chrome's software WebGPU adapter, even without the city. To check shaders there, draw the scene straight to a render target.
`tools/city_test.html` shows the city alone and loads quickly.

Below ground each stone of an arch has its own tone (`shade` of `Mason.slab`) and bevels of 17 mm; openings there take `n`, the pieces of the arch, and are shaded round (`bendOf` in `src/geom.js`). In `tools/light_shot.mjs`, `above` shows the ground like a map, `behind` and `behindLow` look at the sand with the sun behind the eye, `against` and `sunny` at a man from the front, against the sun and with it behind the eye.

The coffers of the senators' corridor are not modelled. `coffer` in `src/interior-look.js` follows the line of sight into a box of two steps, 5 and 12 cm deep (S), so they are truly sunk to the eye at the cost of a few lines. `calm` there gives each green panel a tone and hue of its own by its bay and side. The glow of a wall lamp (`halos` in `src/interior-fine.js`) sits at its flame; the point in `LAMPS`, a hand higher, is the one the bake uses and stays.
