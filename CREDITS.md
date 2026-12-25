# Credits

## Programs

- three.js, MIT, https://github.com/mrdoob/three.js
- three-mesh-bvh, MIT, https://github.com/gkjohnson/three-mesh-bvh
- vendor/addons/GTAONode.js and BloomNode.js: three.js examples, MIT, see vendor/three.LICENSE

## Sky

- Kloofendal 43d Clear (Pure Sky), by Greg Zaal, Poly Haven, CC0. Processed by tools/sky.py into assets/sky.bin and assets/sky.jpg

## Surface textures

Composed by `tools/textures.py` from these scans by Poly Haven, CC0 (public domain), https://polyhaven.com/license

- gravelly_sand, https://polyhaven.com/a/gravelly_sand
- playground_sand (height map only), https://polyhaven.com/a/playground_sand
- granite_tile_03, https://polyhaven.com/a/granite_tile_03
- hinoki_planks, https://polyhaven.com/a/hinoki_planks
- rock_08, https://polyhaven.com/a/rock_08
- rough_concrete, https://polyhaven.com/a/rough_concrete
- rough_linen, https://polyhaven.com/a/rough_linen
- damp_sand, https://polyhaven.com/a/damp_sand
- stadium_limestone_gravel_floor, https://polyhaven.com/a/stadium_limestone_gravel_floor
- terracotta_floor_tiles, https://polyhaven.com/a/terracotta_floor_tiles
- white_plaster_02, https://polyhaven.com/a/white_plaster_02
- white_stucco_02, https://polyhaven.com/a/white_stucco_02
- wood_planks, https://polyhaven.com/a/wood_planks
- `assets/podium.jpg`, `verde.jpg`, `giallo.jpg`, `cipollino.jpg`, `porphyry.jpg`, `island.jpg`: calculated by `tools/marbles.py`, no outside material

## Statues, city and people

- Statue bodies: MakeHuman base mesh, default rig, weights and shape targets, CC0, https://github.com/makehumancommunity/makehuman (posed, draped and carved by `tools/statues`)
- Statue heads: "Marble Bust 01", Poly Haven, CC0, https://polyhaven.com/a/marble_bust_01 (reshaped, new hair and beards)
- Statue drapery, hair, attributes and paint, and the linen textures: made for this project by `tools/statues`
- City textures and leaves (`assets/city`), made by `tools/city_textures.py` from Poly Haven maps, CC0, https://polyhaven.com: red_plaster_weathered, rough_plaster_broken, clay_roof_tiles_02, plastered_wall, withered_grass, sparse_grass, weathered_brown_planks, grass_path_2; pine_tree_01, fir_tree_01, island_tree_01 (twigs and leaves). The rest is painted by the script.
- Body of the Colossus (`src/city/sol.js`), posed and simplified from the MakeHuman base mesh and shapes, CC0, https://github.com/makehumancommunity/makehuman
- People, body shapes, skeleton and skin weights: MakeHuman base mesh and targets, CC0, https://github.com/makehumancommunity/makehuman (changed)
- People, further targets and rig data: MPFB2 assets, CC0, https://github.com/makehumancommunity/mpfb2 (changed)
- People, photographed skins, eyes, lashes, brows, teeth and hair pictures: MakeHuman, by Data Collection AB, Joel Palmius and Jonas Hauquier, CC0; two hairstyles from the pack hair01 by culturalibre and RehmanPolanski, CC0. Taken from the npm package ara3d-data 1.4.0, https://www.npmjs.com/package/ara3d-data (changed). Its motion capture is not used
- People, clothes, armour and movement: made for this project

## Sound

- Sounds, all CC0, cut, layered and mixed for this project. Each recording with its number and title is in docs/SOUND.md:
  - 292 clips from Freesound (https://freesound.org) by way of FSD50K (https://huggingface.co/datasets/Fhrozen/FSD50k), CC0, by: 000600, 14FPanskaSilovsky_Petr, _stubb, _vk, Abyssmal,
    Adam_N, adcbicycle, Aeonemi, aerror, akennedybrewer, AlineAudio, altfuture, andrebola, ani_music, Anthousai, AslakHostaker, Avantdebris, BeeProductive, benjaminharveydesign, Bidone,
    black_trillium, blaukreuz, Braleven, BuddyGuyTrask, burkay, cafity, Caitlin_100, CastIronCarousel, cognito perceptu, davilca, deleted_user_6479820, djnicke, dmunk, Drkvixn91, DrMaysta,
    editor_adp, eeease, efsdcnveoi, Equality_X12, Ev-Dawg, Fantozzi, felix.blume, FoolBoyMedia, foxen10, ghaelen, gieltman, giovannapaludetto, gpag1, guamorims, Halgrimm, harrietniamh,
    HarryPeeks, helenacm, j1987, jamesabels, JanIsAGuy, jasinski, jayfrosting, jemburyturner, jessepash, jhumbucker, jmdh, JohnBuhr, joseppujol, jukkis111, kessir, KieranKeegan, kingsrow,
    Kinoton, Kodack, krnash, Kubuzz, kupper, kylepyke, kyles, LampEight, ldezem, lipalearning, lmbubec, Mafon2, martats, memuse, metaepitome, Michael Klier, moai15, monte32, morganveilleux,
    mw_1984, nc3studios08, neilsher, ohmypro, ojosdedurazno, Pinball_Wiz, Pipe98x, PorkMuncher, Pól, qubodup, ra_gun, Rhulk, rightpurdy, roman_cgr, rombart, romulofs, RoofDog, RutgerMuller,
    s9ames, sagetyrtle, SAMAMM101, schafferdavid, Sclolex, sinewave1kHz, snowflakes, SoundEffEcks, SoundsAreGr8, SoundsExciting, SoundsForHim, SpliceSound, stomachache, swiftoid, Timmeh515,
    trettfilms, TylerAM, Under7dude, Vehicle, VKProduktion, wrc4all, xenognosis, Yoyodaman234, ZerOcarina,
    and for the ending of a bout: ActiveObjectX, ecfike, Fedor_Ogon, Godowan, HowardV, jankisjes, jbeetle, Josethehedgehog, misjoc, monosfera, nitsuga94, Reitanna, spookymodem, Stevedrums, tec studios, TheWah.
  - Additional wood, metal and air sounds generated with OpenAI Sound, edited and mixed for Gladiatores.
  - Versilian Community Sample Library, CC0, https://github.com/sgossner/VCSL (organ)
  - VSCO 2 Community Edition by Versilian Studios, CC0, https://github.com/sgossner/VSCO-2-CE (trumpet, horn, old trombone, chain)
  - For the way in, 34 more Freesound clips by way of FSD50K, CC0 (table in docs/SOUND.md, "The way in"); makers not named above: 29chaza, Artmasterrich, askeseverin, chewiesmissus, eardeer, mickyman5000, MTJohnson, Necrosensual, nickyg11p, otherthings, PapercutterJohn, Ryding, sturmankin, TheWah, tiptoe84, Unstoppable0, vacuumfan7072

## Movement

Recorded human movement in `assets/hero/moves.bin`, built by `tools/hero/moves.py`. The takes it uses lie unchanged in `tools/hero/recordings`, for building it again:

- "Open Motion Data Project" by the Advanced Computing Center for the Arts and Design (ACCAD), The Ohio State University, https://accad.osu.edu/research/motion-lab/mocap-system-and-data, licensed under the Creative Commons Attribution 3.0 Unported Licence, https://creativecommons.org/licenses/by/3.0/. Changed: cut, mirrored, slowed, filtered, fitted to another skeleton; arms, hands and gear are newly posed; feet held to the ground. Male1 and Male2 takes: blows, blocks, dodges, steps, walks, kneeling, lifting. ACCAD does not endorse this project
- Carnegie Mellon University Graphics Lab Motion Capture Database, http://mocap.cs.cmu.edu, free to use. The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. Changed in the same way. BVH conversion by Bruce Hahne (cgspeed). Takes: standing, waiting in a crouch, procession walk, limping, raking, falling

Walking, standing and stepping in `assets/hero/gait.bin`, built by `tools/gait/build.py`:

- "The 100STYLE Dataset" by Ian Mason, Sebastian Starke and Taku Komura, https://zenodo.org/records/8127870, from "Real-Time Style Modelling of Human Locomotion via Feature-Wise Transformations and Local Motion Phases", https://doi.org/10.1145/3522618, licensed under the Creative Commons Attribution 4.0 International Licence, https://creativecommons.org/licenses/by/4.0/. Changed: cut, filtered, fitted to another skeleton, standing feet held still, styles brought closer to the plain walk, straight steps averaged with their mirror images. Takes: Neutral, Proud, Angry, ShieldedLeft.

## Gladiators' and referees' kit (`assets/hero`)

Made for this project by `tools/hero/kit*.py`; no scans or outside pictures in it. Fitted to the bodies below. The small standing gods on the greaves are relief pictures taken from the project's own statues, so they carry "Marble Bust 01" (Poly Haven, CC0) heads.

## Bodies of the gladiators, referees and attendants (`assets/hero/body_*`, `skin_*`)

- Skin, faces and hair: "HSRD-100: Human Scan Reference Dataset" by Digital Reality Lab, https://huggingface.co/datasets/digitalrealitylab/HSRD-100, licensed under the Creative Commons Attribution 4.0 International Licence, https://creativecommons.org/licenses/by/4.0/. Scans HSR0042-Body-045 and HSR0040-Body-074. Changed: fitted to another mesh, clothing and cap removed, parts of the two scans combined, tones and hair changed, and every face and build altered. No figure in the game shows the person who was scanned, and those persons do not endorse this project.
- Mesh, joints, body shapes and expressions: Momentum Human Rig (MHR) by Meta Platforms, Apache License 2.0, https://github.com/facebookresearch/MHR. Changed: joints renamed and reduced, eyes, lashes and mouth added, outline refined.

## Lettering

- Ysabeau, by Christian Thalmann (Catharsis Fonts), SIL Open Font License 1.1, https://github.com/CatharsisFonts/Ysabeau. A subset is inside src/ui/fonts.js. It names no reserved font name. Licence text: vendor/Ysabeau-LICENSE.txt.
- Forum, by Denis Masharov, and Barlow Condensed, by the Barlow Project Authors (https://github.com/jpt/barlow), both SIL Open Font License 1.1. Subsets are inside src/ui/voices.js. Licence texts: vendor/Forum-LICENSE.txt, vendor/Barlow-LICENSE.txt.
- The bronze letters of the name and of the four men are our own drawing (src/ui/bronze.js).
- The painted letters V, M and P and the words "stantes missi" of the results are our own work, after the brush capitals of painted notices of the first century.

## Voices

- The game uses 20 fictional voices created with ChatGPT Sound. The 849 new takes in `assets/voice/` were selected and edited for pronunciation, timing and level. The game places the speakers in the arena and supplies the echoes. See `docs/VOICE.md` for the script and `docs/voice-sounds.md` for pronunciation.

### Earlier reference recordings (`tools/voice/refs`)

- Four edited takes from the earlier project recordings fill two gaps. The herald calls “Tacēte!” and three spectators call “Occīde!”.

- Spoken by Qwen3-TTS (`Qwen/Qwen3-TTS-12Hz-1.7B-Base` and `-VoiceDesign`) by the Qwen team, Apache License 2.0, https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base. The speech is made by a computer. The speakers (`tools/voice/refs`) are invented out of written descriptions; no real person is imitated. How: docs/VOICE-MAKING.md

## Fresco menus

- Title and fighter lineup — original AI-generated artwork for Gladiatores, inspired by Pompeian wall paintings.
- Cinzel by Natanael Gama and Marcellus by Brian J. Bonislawsky, SIL Open Font License 1.1. The licenses are in vendor/Cinzel-LICENSE.txt and vendor/Marcellus-LICENSE.txt.
