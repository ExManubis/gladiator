# Phones

The same game as on a computer: same content, same picture. Fingers get a gamepad (`src/touch/`). The hard part is memory: a phone's system ends a page that takes too much, without a word. `src/touch/guard.js` writes down every second how far the page has come, and shows it after a sudden end instead of starting over and over.

## Tries on a real phone (WebGPU, 867 x 645 points, twice as many pixels each way)

| Try | Version | Ended at | Graphics memory it reported |
|---|---|---|---|
| 1 | before any change | "Calling the gladiators", again and again | not known |
| 2 | pictures sent one by one | "Waiting for the last pictures" | 1.8 GB |
| 3 | pictures packed (`src/astc.js`) | the entrance before a fight, after a few seconds; the title screen held | 1.5 GB |

The reported number is what three.js counts. It leaves out some of the graphics memory, all ordinary memory and all sound. In try 3 the first tap started the sound, and all recordings were unpacked at once: most likely the last straw, not proven.

## The whole page, in MB

Measured with `tools/phone_memory.cjs`, which gives the page real WebGPU at the size of that phone and leaves out only the drawing.

| | Try 3: title | Try 3: entrance and fight | Now: title | Now: entrance |
|---|---|---|---|---|
| Graphics | 1565 | 1690 | 1366 to 1464 | 1545 |
| Ordinary memory | 580 | 610 | 420 | 370 |
| Sound | 0 | about 290 (reckoned) | 0 | 139 |
| Together | about 2150, held | about 2600, ended | about 1800 to 1900 | about 2050 |

So the limit lies somewhere between 2.15 and 2.6 GB by this measure. What the browser itself needs comes on top and is not known. The entrance is now only just below what has held. A safe goal is 1.8 GB or less in a fight. In 60 s of the entrance before these changes graphics memory rose by 90 MB and then levelled off; a long fight has not been measured.

## Already saved (`src/lean.js`; only with nothing but fingers, and all but the sound only with WebGPU)

- Pictures packed to ASTC 4 x 4 on the graphics card as they arrive: about 1.5 GB. The page's rules forbid WebAssembly and workers, and ready-made files would be some 450 MB to download.
- Shadow maps: no colour (109 MB); 16 bits of depth over a shorter way (about 85 MB).
- Morph targets in half floats, directions of stone in 8 bits, lists of corners in 16 bits where enough.
- Copies in ordinary memory dropped once sent: shapes, crowd movement, light grid, city.
- Sound at 32000 numbers a second (nothing above 16 kHz); streets, fountain, wind and capstan only when one walks; the sounds of the entrance go when it is over.
- Gear and statues not drawn for 10 s rest as pictures of 128 x 128 and come back when drawn. Little gained so far, see 1 below.

## Next, by effect (estimates)

1. **Men who are not in this bout, about 150 MB.** The gear of all kinds and a third skin stay, because the other men of the arena are drawn, also behind the closed gate in the entrance. Hide them where they cannot be seen; then their pictures rest by themselves. Add `skin_` to `RESTS`, but mind the short peak of about 150 MB when a 4096 skin comes back.
2. **Sound effects cut into single sounds, up to 58 MB.** `fx` and `local` are two long recordings, unpacked whole.
3. **Morph lists in ordinary memory, about 50 MB.** three.js reads them once for its texture, but `src/own/look.js` and the wounds read the men's shapes later.
4. **Blood on skin, 45 MB.** Two maps of 2048 with levels, made before anybody bleeds. Make them at the first wound, or without the unused channels.
5. **The shape for walking (bvh), 47 MB.** Positions in full floats, every corner on its own.
6. **Stone: `grade`, `shade` and `uv`.** Of 274 MB of shapes on the graphics card perhaps 40.

If that is not enough, these cost something in the picture, and the owner of the game has to choose: 1.5 instead of 2 pixels a point (about 80 MB, a little softer), no smoothing of edges by four samples (about 110 MB, visible steps), a 4096 map for the shadow of the whole building (100 MB, softer far shadows).

## Traps

- The software adapter cannot read ASTC (all zeros) and is too slow to draw the whole page with WebGPU. To check `src/astc.js`, copy the blocks back and decode them with another decoder.
- After loading, `array` of the building's shapes is empty on phones; read them before, or from `ctx.bvh`.
- A picture from a file must not be changed after it was sent.
- Not checked on a real phone: everything since try 3. The small pictures coming back were not seen drawn.
