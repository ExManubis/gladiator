# Arena portrait workflow

The first attendant (the rake carrier on the south gate leaf) uses the att3 variant. The original att is still used by other cast members. Work from the repository root with Blender 4.3 and NumPy.

## Make the head

Use the front view to set width, the three-quarter view to judge cheek and eye socket depth, and the profile for nose and jaw projection. Keep light and expression consistent. The generated images are sculpt references only.

```sh
blender -b -t 2 --python-exit-code 1 -P tools/hero/body/portrait.py -- create /tmp/Raker.blend
```

This creates an editable head from the original mesh and exports the new body. It overwrites the specified blend file and assets/hero/body_att3.bin.z. To preserve hand edits, save a separate blend file and use the export command below. The editable head is in metres, centred between the eyes, with Z up. Sculpt the Raker shape key at full strength. Keep Basis intact. Preserve vertex order and avoid remeshing, splitting seams or moving the eyes, eyelids and neck boundary. The export uses the key at full strength regardless of the viewport slider.

```sh
blender -b /tmp/Raker-edited.blend --python-exit-code 1 -P tools/hero/body/portrait.py -- export
npm run ready
```

The exporter transfers vertex offsets and matching mouth lining offsets back to the original packed body. The game retains its skeleton, weights, UVs and expression deltas. The head file is for sculpting only. Hair, eyes, tunic, pose and materials are added in game. Keep variant-specific appearance in hero.js, hero_anatomy.js and hero_body.js. For another role change the input, output, shape key and cast assignment together. Refit the sculpt landmarks for that head.

## Review

With the game served from source, capture six PNGs using the same game renderer, standing pose and key light.

```sh
PORT=5240 node tools/hero/portrait.mjs /tmp/portraits
```

The camera follows the head, keeping framing constant. The portrait uses an isolated scene, so also review the gate opening in play for oil lamp lighting, moving shadows, eyelid closure and gaze. To compare to a different baseline change the explicit body in the before slot.
