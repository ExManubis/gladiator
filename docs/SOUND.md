# Sound

The effects and ambience use recordings. The game calculates echoes from the building. For the generated Latin cast, see [VOICE-MAKING.md](VOICE-MAKING.md).

The original effects were chosen by description, spectrogram and measurements. Speech and selected ending mixes have since been checked by ear. The sections headed “Not judged” describe the earlier effects checks.

Grades: A attested, R reconstructed, D disputed, S assumed. No ancient recording or notated arena music exists, so what a sound was like is never better than R.

## How it works

`src/sound.js` starts after the first click or key. `ctx.sound` offers `event(name, [x, y, z], { gain, rate, delay })`, `excitement(0..1)`, `clapping(0..1)`, `setMuted(bool)` and `setVolumes({ master, crowd, fight, music, ambience, voice })` (each 0 to 1; 1 is the intended mix; `fight` is every single sound that is neither music nor audience). An unknown name is ignored.

| Kind | Names for `event` |
|---|---|
| The fight, at a place | clash, shield, helmet, bash, body, fall, whoosh, effort, pain, breath, armour, tread |
| Cuts and wounds, at a place | swing, swing_big (a blade or trident through the air), slice (an edge opens skin), stab, pull (the blade comes out), hack (an edge bites into a wooden shield), scrape, drops, spurt, collapse_gear (gear dropped on the sand) |
| The ending of a bout, at a place | coins, exhale, heart, drag (a lame foot through the sand) |
| Menus, no place and no echo | ui_move, ui_pick (also ui_take), ui_back, ui_open, ui_mark; also `ctx.sound.ui('move')` |
| Other things at a place | roar, neigh, snort, hoof, gate, lift, chain, creak, flap, rope, drip, call |
| The whole audience | cheer, groan, gasp, applause, habet, mitte, iugula |
| A few people in one part of the seating (chosen at random) | c_cheer, c_whoop, c_ooh, c_gasp, c_boo, c_clap, c_rhythm, c_laugh, c_yes and c_no (two parties: let him go, and against him), c_lone (one voice), c_cough |
| Musicians (a default spot is used if no place is given) | signal (tuba), cornua, band, organ |

- **Audience.** Three beds (murmur, excited, applause) come from eight parts of the seating. Each bed is one ring of 38 to 52 s, played four times at four speeds from a random start, so the whole does not come round again. A fourth bed is the people beside you when you stand in the seats. On top come 22 answers of the whole house, and 44 of small groups which come from random places, more often as `excitement` rises.
- **Fights.** 8 to 14 versions of each sound, never the same twice in a row, each time a little different in pitch and level. Blows on blade, shield or helmet also bring now and then a grunt, a breath or moving gear, unless the arena asks for those itself.
- **Distance.** Sound arrives late at 343 m/s, gets duller, and loses level against the echo. Rays to 24 seats, about 20 a second, decide how much of each part of the seating you hear.
- **The whole audience at once.** Each of the eight stands answers with its own recording, side or speed. Until 2026-12-23 one recording came from all eight, each a little later, which is what a hall full of echoes sounds like.
- **Echoes.** `tools/sound/rooms.js` follows sound rays through the model. Every arrival at the ear is kept, and `rooms.py` places each at its own moment, so there is no regular pattern. There are four: arena, seats, vaulted corridors, underground.
- **Which echo.** 16 rays into the upper sky tell whether there is a roof over you. (Before, the brightness decided. The sand has a third of full daylight, so 60% of the echo there was that of a corridor.) A roof with one side open to the arena answers much less than a corridor.
- **Close sounds.** Direct sound is held at one level within 6 m, so within 6 m the echo goes down with the distance instead. (Before, a blow at arm's length and your own steps echoed as if 6 m away.)
- **Master.** A gentle compressor (4 to 1), then a soft ceiling at 0.97. Menu sounds go past places and echoes.
- `LOUD`, `LEAK`, `GAIN` and `BAND` at the top of the file hold the mix. All are assumed.

### The ending of a bout

`src/ending/voices.js` plays it: the last blow and 0.8 s of dullness, two parties that answer each other, the hush for the box, the answer, and then either the release of it or hardly anything. `ctx.sound.scene({ ... }, seconds)` sets how the world is heard on top of the volumes of the player (`MOOD` in `src/sound.js`); `scene(null)` takes it back. `still(seconds)` ends whatever the audience is shouting at that moment; without it the tails of the roars, up to 9 s long, fill every silence. With `hold` on, only events marked `own` move the audience, so the ending is not answered twice.
New recordings lie behind the old ones in `fx.mp3` and `local.mp3`: `end.py` makes them, `append.py` joins the frames, and `make.sh end` does both without the other sources. The old part stays the same to the last bit.
The background crowd loops `c_yes` and `c_no` carry the rhythm of the two parties. The individual Latin calls come from `src/ending/words.js` through `src/voice/voice.js`. The mixer lowers the crowd briefly so the words carry. Moving Voices to zero also cancels this reduction. That the house shouted for and against is A, the words R and the sound S.

`PORT=n node tools/ending/sound_check.mjs [all | won refused killed letgo] [folder]` renders four endings through the real mixer and building with a made-up course, and checks the loudness against the plan, clipping, clicks, and that no shout comes twice within 5 s. LUFS, a typical run:

| | Won, he is let go | Won, refused | Killed |
|---|---|---|---|
| The roar after the last blow | -12 | -12 | -12 |
| On his knee: the murmur | -25 | -25 | -26 |
| The house shouts, first and last second | -26, -15 | -26, -14 | -26, -15 |
| Hush for the box | -34 | -40 | -35 |
| The answer | -12 | -18 | -19 |
| Before the blow |  | -38 | -41 |
| Two to four seconds after it |  | -51 to -31, the audience alone -56 | nothing |
| Lap | -16 |  |  |
| Gate | -30, the audience alone -40 |  |  |

### Voices and other sounds that move

`ctx.sound.mixer` is the running Mixer, or null before the first click. `mixer.fire(buffer, [x, y, z], gain, rate, delay, at, dur, ref, dull, 'voice')` returns `{ stop(fade), move([x, y, z]), playing }`. `move` also brings walls, dullness and echo up to date. The last argument names the volume it follows while it plays.
Levels on the sand, 500 Hz to 4 kHz, before the compressor: audience calm -32 dB, stirred (0.5) -29, wild (1) -21. A recording of -20 dBFS rms at gain 1 gives -25 at 6 m and -37 at 30 m (with `ref` 6).

### Open air, measured

`PORT=5240 node tools/sound/rooms_check.js` sends one click through the real mixer. dB; the middle columns are against the direct sound.

| Arena, distance | Direct against echo, before | Now | Target | Echo after 80 ms, before | Now | Target |
|---|---|---|---|---|---|---|
| 2 m | +0.7 | +28.8 | +27 (23 to 31) | -4.7 | -29.9 | -27 (-31 to -23) |
| 6 m | +0.7 | +19.3 | +17 (13 to 21) | -4.7 | -20.3 | -17 (-21 to -13) |
| 20 m | -11.2 | +7.4 | +7 (3 to 11) | +7.1 | -8.5 | -7 (-11 to -3) |
| 40 m | -18.7 | -1.0 | 0 (-4 to +5) | +15.7 | +0.3 | -1 (-5 to +3) |

The targets are calculated from published figures for Roman and Greek theatres, amphitheatres and bullrings, not measured in a full amphitheatre; none of the sources gives the Colosseum. Main sources: [Italica and others](https://www.mdpi.com/2571-9408/9/10/408), [Ronda and Seville bullrings](https://www.mdpi.com/2075-5309/13/7/1843), [ODEON on ancient theatres](https://odeon.dk/wp-content/uploads/2018/05/A24-ActaAcustica_99_2013_Rindel-1.pdf).

| Other places, sound 2 m away | Direct against echo, before | Now | Echo time now |
|---|---|---|---|
| Seats | -1.0 | +36.3 | 1.3 s |
| Vaulted corridor | -3.9 | +5.2 | 2.2 s |
| Underground | -7.0 | +2.6 | 1.2 s |

In a corridor the echo is as loud as the sound itself from about 3.5 m, underground from about 2.7 m, so both still sound enclosed. Set by hand for the open places (S): the first 30 ms (arena) or 12 ms (seats) are left out, because the recordings hold their own bounce off the ground; the decay is led down to 1.4 s at 1 kHz; the arena echo is 3.5 dB lower than traced. The trace has no awning and no bodies on the sand.

### Echo inside the recordings

Many crowd clips came from concert halls, theatres and a basketball hall; 33 were taken out and 34 mostly outdoor ones came in. Late decay, 500 Hz to 4 kHz: applause bed 0.80 to 0.51 s, excited 1.16 to 1.01, murmur 0.85 to 0.77. Groans, gasps, boos and most small shouts did not improve: no outdoor CC0 recordings were found. For dense roars the numbers cannot tell a hall from a street; there the description decided.
Fight sounds had fists on concrete and a banged door in a room beneath them. Dry clips took their place, or `dry()` in `fx.py` takes the late echo out. Energy after 80 ms against the hit, median: shield -18 to -32 dB, bash -3 to -32, helmet -18 to -34, clash -14 to -21. `ring()` keeps the ring of the metal itself.

## Evidence

| Sound | Grade | Note |
|---|---|---|
| Crowd noise, cheers, groans | R loud crowds, S the sound | Modern crowds, mostly at sport, layered so that no words should be left. Loudspeakers, songs and chants were avoided. Finger whistles are faintly present in a few. |
| Shouts in the stands | S | A gasp, a rising clamour and an angry roar under the separate Latin calls. |
| Applause in step (c_rhythm) | R | Suetonius, Nero 20, describes trained groups with named styles ([text](https://lexundria.com/suet_nero/20/r)). The recording is a modern baseball crowd. |
| Tuba | A use, S notes | Shown on the Zliten mosaic, whose date is disputed. Straight, about 1.31 m, so its overtones 3 to 5 are 393, 524 and 655 Hz. Played on a modern trumpet, moved by at most about two semitones. |
| Cornua | A use, S notes | Two are shown at Zliten. In G after Barton's copy of a Pompeii horn ([paper](https://a-r-m-e-s.org/wp-content/uploads/2023/08/028-040-Barton.pdf)). Played on a modern horn, brightened by 5 dB because no hand is in the bell. |
| Water organ | A use, S notes | Pipes of a Renaissance-style organ, not a Roman one, in pure fifths, 147 to 440 Hz. |
| All melodies | S | Invented. No arena music survives. |
| Blades, shields, helmets | S | Blades are modern steel. Shields are planks and a door struck, with a blade and a thud laid on. Helmets are pans and thin steel plate. No recording of a Roman weapon was found. |
| Fighter exertion | S | Wordless grunts, cries and breath of modern men. The separate spoken lines use the Latin cast. |
| Cuts, wounds, blood | S | Knives in melon and tomato, wet cloth, spilled water; swings are bamboo poles and sticks, slowed. |
| Menu sounds | S | Taps on wood, copper, leather, cloth, a brush on canvas. |
| Footsteps | S | The floor under you decides: sand (dirt and dust), stone, marble (tiled or hard floor), wood. |
| Coins | S | Modern coins poured into a bowl, a cloth and a hand, slowed and made duller, because gold is soft. |
| Heart | S | A thud on cloth, slowed. |
| Calls for and against | A that there were two parties, R the words, S the sound | See The ending of a bout. The calls for him are partly 500 Hungarians who call an artist back with a word of two beats. |
| Lion | S use here | Two recordings of real lions. They call and grunt; it is not a film roar. |
| Horse, sparrows, swifts, pigeon | S | Real animals. |
| Lifts, capstan, chains, gates | R lifts, S sound | An old hand crank slowed down, a creaking chair slowed down, doors, a dragged chain. |
| Street | S | French, Italian, Catalan, German and Portuguese market and fair talk, layered; a goat; a horse walking by. |
| Fountain | S | A Lisbon fountain, a small garden fountain and a waterfall. |
| Awning and ropes | S | Flapping cloth, wind, and a cord that taps a flagpole. How the cloth was hung is unknown. |

## Checks

| Check | Result |
|---|---|
| Tone of the beds against four untouched crowd recordings each (`compare.py`) | Every third of an octave from 125 Hz to 10 kHz lies inside the range of the real ones |
| How the loudness moves (.5 to 16 Hz) | Murmur, near people and applause mostly lie within the real range or just under it. The excited bed is a little smoother than real crowds, about 0.04 to 0.09 against 0.05 to 0.20 |
| Loop joins (`seams.py`) | All eight pass |
| Clipping, silence (`test.js`, nine places and a fight) | None. Highest peak 0.82 |
| Live start (`test.js outdir live`) | First bed 0.4 s after the click from a local server; all files decode, no errors |
| Whole game page (WebGL 2, software drawing) | Sound starts, all 34 files load and it runs for 80 s with no sound errors. Too slow there to judge timing with the picture |

`python tools/sound/analyse.py file ...` prints spectrum, modulation and peaks.

## The way in

`assets/sound/intro.mp3` holds the sounds before a bout (docs/INTRO.md), `tools/sound/intro.json` the list name -> [[start, seconds], ...]. A click at 0.1 s gives the decoder's delay, as in fx.mp3. `make.sh intro` builds only these two. Nobody has listened to them either.
All are dry: the place must give the echo. Only `end_call` is dulled already, as if behind the gate.
The four loops (`inhelm`, `stamp`, `coal`, `murmur`) carry a quarter of a second of themselves round both ends, so [start, seconds] can be looped exactly as it stands.

| Name | Seconds | What | Grade |
|---|---|---|---|
| pompa | 18.4 | Two cornua call and answer, a tuba beats a rhythm on one pitch, then all three | R instruments, tube and partials; S notes, rhythm and that they play together |
| call | 4.5 | One cornu, partials 3 4 6 4 | R tone, S notes |
| end_call | 2.6 | Second cornu, far off | S |
| whet | 5 of about 1.2 | Single strokes of a blade on a stone | S |
| whet_run | 5.5, 6.5 | Six and eight strokes, to and fro | S |
| bar | 2.2, 2.4 | A timber bar lifted out (0 to 1 s) and put down on stone (1.6 and 1.9 s) | S |
| leaf | 4.2, 3.5 | A heavy leaf turning on its pins | S |
| boom | 1.0, 1.0 | The two leaves meet the walls, 0.31 and 0.21 s apart | S |
| buckle | 0.7, 1.2, 1.7 | In this order: helmet set down on wood; cheek pieces close; it is tied and patted | S |
| inhelm | 12.0 loop | Three calm breaths through the nose, in a helmet | S |
| stamp | 16.0 loop | Feet and voices of the house through a vault. No common beat, so that it is not a drum | S |
| coal | 12.0 loop | Fire crackling | S |
| cough | 4 of about 1 | Three coughs and a cleared throat, men | S |
| murmur | 9.0 loop | A few people talking low, too dull for words | S |

**Horns.** No recording of a real cornu that is free to use was found. The cornua are an old trombone blown hard (VSCO-2-CE, "OldTrombone"): a trombone is a tube of nearly the length of the Pompeii cornu and its bell is free. Every note lies on a partial of 49 Hz and is moved by less than half a semitone. The tuba is a modern trumpet on partial 3 of a tube of about 131 Hz. The trombone notes in the library had been tuned to within 1 cent, so a slow wander (about 8 cents), a start from below and a sinking end were put back; the second horn is 11 cents flat, the tuba 13 sharp. All these numbers are S. No drums, no choir.

**Checks on the decoded mp3.** Highest peak 0.82 after the click, no flat tops, no step at the loop joins, held notes of the horns within about 28 cents of their pure partial. Centre of the sound of `whet` 5.6 to 7.9 kHz; six plain recordings of sharpening 6.3 to 10.2 kHz.
**Not judged, or weak.** Whether the horns sound like men outdoors or like a trombone section. Whetstone: knife on steel and a steel disc on concrete, not a blade on a whetstone. Leaves: a chair and doors, slowed; no bronze pivot was found. Breath: a dust mask. `coal` is wood in a hearth. `murmur` was recorded indoors and may hold women's voices.

Instruments: sgossner/VSCO-2-CE (old trombone, trumpet), CC0. Freesound clips by way of FSD50K, CC0:

| Freesound id | Title | Uploader | Used in |
|---|---|---|---|
| 13871 | 19.wav | adcbicycle | bar, boom |
| 13888 | 36.wav | adcbicycle | bar, boom |
| 33925 | lid08.wav | Necrosensual | buckle, inhelm |
| 33932 | pot2.wav | Necrosensual | buckle |
| 33933 | pot3.wav | Necrosensual | buckle |
| 51136 | Coughing Young Man (me).wav | RutgerMuller | cough |
| 65621 | Inhale_10115b.wav | otherthings | breath of the horn players |
| 97167 | Skinnjacka.wav | Ryding | buckle |
| 98676 | distant cough.mp3 | TheWah | cough |
| 104008 | Wood_Scraping_Close_1.aif | RutgerMuller | bar |
| 127555 | Leather.wav | romulofs | buckle |
| 155905 | Cough.wav | tiptoe84 | cough |
| 164471 | Crackle (fire).wav | Adam_N | coal |
| 164582 | Thump 4.wav | Adam_N | bar, boom |
| 188204 | Wooden chair, slide scrape on wood floor.wav | SpliceSound | bar, leaf |
| 203086 | Two thumps | Mafon2 | bar, boom |
| 213392 | LargeWoodDoorCloseScrape.wav | chewiesmissus | boom, leaf |
| 260121 | Indoor adult murmur, small group.wav | SpliceSound | murmur |
| 260124 | Indoor adult murmur, couple.wav | SpliceSound | murmur |
| 265754 | creaky_Stairs.wav | vacuumfan7072 | stamp |
| 273112 | paving_07c_leathersandals_run.wav | sturmankin | stamp |
| 273398 | wood_07c_leathersandals_run.wav | sturmankin | stamp |
| 273466 | Big door creak.wav | jemburyturner | leaf |
| 325888 | Particle Mask Breath Through Nose.wav | PapercutterJohn | inhelm |
| 331965 | Copper Teaspoons.wav | dmunk | buckle |
| 336587 | knife sharpen - slow 03.wav | Anthousai | whet |
| 336588 | knife sharpen - slow 02.wav | Anthousai | whet |
| 336589 | knife sharpen - slow 01.wav | Anthousai | whet |
| 340510 | Steel_Disk_Scraping_Concrete_Fast_2.wav | mickyman5000 | whet |
| 340512 | Steel_Disk_Scraping_Concrete_Fast_1.wav | mickyman5000 | whet |
| 340928 | Generic Crowd Noise | SoundsAreGr8 | stamp |
| 345459 | Male_Slow_Breathing_01 | Artmasterrich | breath of the horn players |
| 349263 | Clatter wood_04.wav | Adam_N | bar, boom |
| 349266 | Clatter wood_01.wav | Adam_N | bar, boom, buckle |
| 349267 | Clatter wood_08.wav | Adam_N | bar, boom |
| 349268 | Clatter wood_07.wav | Adam_N | bar, boom |
| 349273 | Clatter wood_11.wav | Adam_N | bar, boom |
| 354057 | Crowd5.wav | eeease | stamp |
| 354058 | Crowd4.wav | eeease | stamp |
| 361869 | breathing.wav | Unstoppable0 | breath of the horn players |
| 376477 | Opening old door in Spain | askeseverin | leaf |
| 390858 | RockScrape03.wav | nickyg11p | leaf |
| 392483 | Footsteps boots.wav | gpag1 | stamp |
| 396429 | ClothingEquip.mp3 | SoundEffEcks | buckle |
| 399618 | Clearing throat #2.MP3 | SoundsForHim | cough |
| 401041 | GateShutThumps.wav | eardeer | boom |
| 402464 | Door Open Close Heavy Wooden Medium Creak Seal Theatre | LampEight | boom |
| 402465 | Door Open Close Heavy Wooden Hard Loud Creak Seal Theatre | LampEight | boom |
| 418274 | Fire_Wood_Crackle_Dry.WAV | 29chaza | coal |
| 426317 | Knife Sharpen.wav | MTJohnson | whet |

## Not judged

- Whether the arena now sounds like open air. The numbers say so; no ear has.
- Whether cuts and blood sound serious, and whether taking out echo left watery traces.
- Whether the Hungarian word in the calls for him can be made out, and whether two and three beats are heard as two parties.
- Whether single English or other modern words can still be made out in the beds, above all among the people beside you.
- Whether the layered blows sound like one blow, and whether the slowed blades keep their bite.
- Whether the fighters' cries sound serious rather than comic.
- Whether brass and organ phrases sound played or pasted together.
- Loudness between sounds: set by numbers only.

## Sources of the recordings

Freesound clips by way of the data set [FSD50K](https://huggingface.co/datasets/Fhrozen/FSD50k), only those marked CC0 there. The licence was read from the data set, not from each Freesound page. `fetch.py` gets them and `make.sh` builds everything.

Instruments, CC0, by Versilian Studios on GitHub: sgossner/VSCO-2-CE (trumpet, F horn, chain) and sgossner/VCSL (Renaissance organ).

| Freesound id | Title | Uploader | Used in |
|---|---|---|---|
| 13871 | 19.wav | adcbicycle | shield, falls |
| 13872 | 20.wav | adcbicycle | shield, falls |
| 13887 | 35.wav | adcbicycle | shield, falls |
| 13888 | 36.wav | adcbicycle | shield, falls |
| 14186 | 38.wav | adcbicycle | menu |
| 18364 | bb-clapRhm.mp3 | jasinski | c_rhythm |
| 18365 | yells.mp3 | jasinski | crowd_excited, groan2 |
| 23640 | Mensen op de achtergrond.001.wav | kupper | crowd_murmur, crowd_near, street |
| 35213 | slashkut.wav | Abyssmal | cut |
| 35214 | throatslashadd.wav | Abyssmal | cut |
| 37812 | rallyclap.mp3 | mw_1984 | applause2, c_clap |
| 45603 | pandora huuto1.wav | jukkis111 | c_whoop, far call, c_lone |
| 45604 | pandora huuto2.wav | jukkis111 | c_whoop, far call, c_lone |
| 45605 | pandora huuto3.wav | jukkis111 | far call, c_lone |
| 50924 | Vocal Man Hit 'Ohhh'.aif | RutgerMuller | pain |
| 57587 | applause.wav | cognito perceptu | applause1, applause2, c_clap, crowd_clap |
| 59990 | swosh-03.flac | qubodup | swing |
| 59992 | Swosh Sword Swing | qubodup | swing |
| 59995 | swosh-08.flac - "stick cutting air" | qubodup | swing |
| 60001 | Air Cutting 14 | qubodup | whoosh |
| 60002 | Swoosh 15 Windy | qubodup | whoosh |
| 60004 | Fast Sword Swing Sound | qubodup | whoosh |
| 60007 | Swipe Whoosh | qubodup | whoosh |
| 60009 | swosh-22.flac | qubodup | whoosh |
| 60013 | Clean Whoosh Sound | qubodup | whoosh |
| 60016 | windy movement 29 | qubodup | swing |
| 60022 | swosh-35.flac | qubodup | swing |
| 60023 | swosh windy 36.flac | qubodup | swing |
| 60024 | swosh swinging sword 37.flac | qubodup | swing |
| 60027 | Slow Swosh 40 | qubodup | swing |
| 60029 | swosh-42.flac | qubodup | swing |
| 60030 | Swosh / Whoosh / Air Cut | qubodup | swing |
| 69571 | Lions two.mp3 | Bidone | lion |
| 72189 | whip01.wav | snowflakes | whoosh |
| 75536 | swish Bamboo pole w insect net 04.wav | ra_gun | swing |
| 75542 | swish Bamboo pole w insect net 10.wav | ra_gun | swing |
| 75544 | swish Bamboo pole w insect net 12.wav | ra_gun | swing |
| 78966 | Bike Flag.wav | RoofDog | awning, awning cloth |
| 95005 | keys.mp3 | j1987 | armour |
| 98676 | distant cough.mp3 | TheWah | c_cough |
| 101797 | trikitriki.wav | helenacm | street |
| 102101 | 072510_crowd_applause_02.wav | sagetyrtle | applause2, crowd_clap |
| 102104 | 072510_crowd_applause_05.wav | sagetyrtle | applause1, c_clap, crowd_clap |
| 104102 | Wooden Door Squeaking Short.aif | RutgerMuller | creak |
| 104103 | Wooden Door Squeaking 1.aif | RutgerMuller | creak |
| 118795 | 4_Knife_Slash_D.wav | lmbubec | scrape |
| 118796 | 5_Knife_Slash_E.wav | lmbubec | blade |
| 118799 | 8_Knife_Slash_H.wav | lmbubec | blade |
| 127555 | Leather.wav | romulofs | menu |
| 128227 | Injured Grunts | trettfilms | pain |
| 137252 | Keys.wav | xenognosis | armour |
| 139971 | Crowd.Yay.Applause.25ppl.Medium.wav | jessepash | cheer1, cheer2, cheer6, habet2 |
| 139972 | Crowd.Yay.Applause.25ppl.Short.wav | jessepash | c_cheer, cheer1, cheer2, cheer4 |
| 139973 | Crowd.Yay.Applause.25ppl.Long.wav | jessepash | cheer2, cheer5, cheer6, crowd_clap, crowd_excited, habet1, mitte |
| 144943 | Knock_1.wav | Adam_N | menu |
| 144947 | Knock_3.wav | Adam_N | menu |
| 148972 | Squelch_4.wav | Adam_N | cut |
| 149024 | Horse_Whinny.wav | foxen10 | horse |
| 154434 | Cough 1.wav | ecfike | c_cough |
| 156969 | fountain | martats | fountain |
| 159498 | sfx-horse-steps-1.wav | davilca | horse |
| 159645 | CHAIR,_WOODEN_SQUEAKS2.wav | rightpurdy | capstan, creak, hack |
| 163383 | Heavy Breathing | Under7dude | breath |
| 164219 | Thud_metallic_2.wav | Adam_N | shield boss |
| 164220 | Thud_metallic_1.wav | Adam_N | shield boss |
| 164561 | Clang metallic 2.wav | Adam_N | shield boss |
| 164562 | Clang metallic 1.wav | Adam_N | shield boss |
| 164573 | Pan impact 4.wav | Adam_N | helmet |
| 164574 | Pan impact 12.wav | Adam_N | helmet |
| 164578 | Pan impact 7.wav | Adam_N | helmet |
| 164579 | Pan impact 6.wav | Adam_N | helmet |
| 164581 | Pan impact 9.wav | Adam_N | helmet |
| 164582 | Thump 4.wav | Adam_N | shield, falls |
| 164585 | Thump 1.wav | Adam_N | shield, falls |
| 166315 | Water_drop_3.wav | Adam_N | drip |
| 166316 | Water_drop_2.wav | Adam_N | drip |
| 166317 | Water_drop_1.wav | Adam_N | drip |
| 166318 | Water_drop_4.wav | Adam_N | drip |
| 166320 | Water_drop_6.wav | Adam_N | drip |
| 166321 | Water_drop_5.wav | Adam_N | drip |
| 166964 | Small_Pour_004.wav | jamesabels | spurt |
| 174637 | Spilling Water On The Floor | altfuture | spurt |
| 178991 | Hammering on a door | jmdh | shield |
| 180328 | Soft Wind Blowing.mp3 | Aeonemi | wind |
| 181936 | flaggstaff_cord.wav | aerror | awning ropes |
| 182503 | Birds Chirping 01 - Down small park lane | swiftoid | birds |
| 182504 | Horse Clip Clopping Downhill (stereo) | swiftoid | street |
| 182694 | Knife Blades.mp3 | kingsrow | scrape |
| 182713 | Keychain Movement.flac | qubodup | armour |
| 186747 | Splash-eau-goudron2.wav | rombart | spurt |
| 187136 | BodyFall.wav | 000600 | fall |
| 187148 | coins out of wooden box in hand counting.wav | jankisjes | coins |
| 188192 | Cutting tomato.wav | SpliceSound | cut |
| 189822 | Foul! | blaukreuz | crowd_murmur, gasp1 |
| 193784 | Water fountain | jhumbucker | fountain |
| 196563 | Knife throw 2.aif | kylepyke | hack |
| 198320 | applauses.wav | schafferdavid | applause1, applause2, crowd_clap |
| 198329 | fireworks impact1.wav | schafferdavid | c_ooh, groan1, groan2, groan3, habet1 |
| 198344 | fireworks impact5.wav | schafferdavid | c_ooh, groan1, groan2, groan3, habet1, habet2 |
| 198938 | Applause | gieltman | applause2, crowd_clap |
| 198939 | Applause_02.wav | gieltman | applause1, applause2, c_clap, crowd_clap |
| 199340 | small crowd outside hot weather | s9ames | crowd_murmur, crowd_near, gasp1, street |
| 203086 | Two thumps | Mafon2 | shield, falls |
| 207387 | pigeon_take_off | sinewave1kHz | pigeon |
| 214147 | Large crowd outdoor screaming and yelling during a meeting in the street of Mexico City | felix.blume | cheer2, crowd_excited, habet2, iugula |
| 214872 | The Big Squeak (2) The Door/open | Fantozzi | creak |
| 216872 | Doorslam.wav | CastIronCarousel | gate |
| 218894 | human grunts 2 | Halgrimm | effort |
| 219673 | Footsteps on Concrete.mp3 | harrietniamh | stone |
| 221543 | Injury scream | joseppujol | pain |
| 221548 | Euphoric man/boy yell | joseppujol | c_whoop, far call |
| 223978 | Lion lament | roman_cgr | lion |
| 232263 | Gasp! | ZerOcarina | gasp1, gasp2, habet1, habet2 |
| 233582 | Plane Edge540 Hannes Arch.wav | burkay | applause1, applause2, crowd_clap |
| 235268 | coins2.wav | Godowan | coins |
| 242861 | Festival Cheering | HarryPeeks | cheer3, cheer4, crowd_excited, habet2, iugula, mitte |
| 244947 | People  02.wav | VKProduktion | crowd_murmur, crowd_near, street |
| 244976 | Wing Flap (Flag Flapping) 4a | ani_music | awning |
| 244977 | Wing Flap (Flag Flapping) 3a | ani_music | awning |
| 244979 | Wing Flap (Flag Flapping) 1a | ani_music | awning |
| 245462 | mechanism.mp3 | Rhulk | chain |
| 249807 | Battlecry.wav | spookymodem | c_lone, c_no |
| 256603 | Male Grunts | Kodack | pain |
| 261617 | small_applause.wav | Sclolex | applause1, crowd_clap |
| 263595 | swoosh.wav | PorkMuncher | whoosh |
| 264377 | small crowd cheering | HowardV | c_yes |
| 264653 | Bundeswehr Bag, Light, Heavy Movement, PROCESSED, 24bit96kHz_003.wav | Michael Klier | armour |
| 269483 | Chop Hard and Withdraw | editor_adp | pull, cut |
| 269484 | Chopping | editor_adp | blow to the body |
| 273466 | Big door creak.wav | jemburyturner | creak |
| 274510 | 3 Men Cheering | jbeetle | c_yes |
| 274516 | Stadium Crowd | stomachache | crowd_murmur, gasp1, gasp2 |
| 275388 | Horse Breathing.wav | metaepitome | horse |
| 280205 | flapping cloth.wav | memuse | awning, awning cloth |
| 316640 | angry mob loop.aiff | benjaminharveydesign | c_boo, groan3, iugula, c_no |
| 317477 | Breathless Panting_1 | Drkvixn91 | breath |
| 317478 | Breathless Panting_2 | Drkvixn91 | breath |
| 319363 | facet kaszle - guy coughs 01.wav | monosfera | c_cough |
| 319418 | Small Water Spill | Braleven | spurt |
| 319532 | metal-knife-scrape-02.wav | Vehicle | scrape |
| 324890 | Crowd Oooh.wav | Adam_N | c_ooh, groan1, groan2, groan3, habet1, habet2 |
| 324894 | Crowd laugh.wav | Adam_N | c_laugh |
| 324895 | Crowd gasp.wav | Adam_N | c_gasp, gasp1, gasp2, habet1, habet2 |
| 325569 | Coughs | ActiveObjectX | c_cough |
| 326782 | Sword_Clash (12).wav | JohnBuhr | blade |
| 326795 | Sword_Clash (46).wav | JohnBuhr | blade |
| 326800 | Sword_Clash (50).wav | JohnBuhr | blade |
| 326802 | Sword_Clash (52).wav | JohnBuhr | blade |
| 326838 | Sword_Clash (22).wav | JohnBuhr | blade |
| 326841 | Sword_Clash (2).wav | JohnBuhr | blade |
| 326848 | Sword_Clash (40).wav | JohnBuhr | blade |
| 326851 | Sword_Clash (38).wav | JohnBuhr | blade |
| 326954 | Various Slaps.wav | BuddyGuyTrask | blow to the body |
| 328816 | blood and guts 2.wav | SAMAMM101 | cut |
| 331965 | Copper Teaspoons.wav | dmunk | menu |
| 333391 | Boo 1 very angry.wav | jayfrosting | c_boo, groan3, iugula, c_no |
| 333393 | Boo 5 only a couple people.wav | jayfrosting | c_boo, groan3, iugula, c_no |
| 333396 | Gasp 4.wav | jayfrosting | c_gasp, gasp1, gasp2, habet2 |
| 333398 | Gasp 2 with wonder.wav | jayfrosting | c_ooh, groan1, groan2, groan3, habet1, habet2 |
| 333399 | Gasp 3 with worry.wav | jayfrosting | groan1, groan2, groan3, habet1 |
| 333400 | Laugh 2 good natured.wav | jayfrosting | c_laugh |
| 333402 | Gasp 5.wav | jayfrosting | c_gasp, gasp1, gasp2, habet1, habet2 |
| 333404 | Cheer 2.wav | jayfrosting | c_whoop, cheer1, cheer2, cheer3, cheer6 |
| 333405 | Cheer 1 short.wav | jayfrosting | c_cheer, cheer5, habet1 |
| 333412 | Gasp 1 with surprise.wav | jayfrosting | c_gasp, gasp1, gasp2, habet1, habet2 |
| 333418 | Woo 1 just guys.wav | jayfrosting | c_whoop |
| 333420 | Woo 3.wav | jayfrosting | applause1, c_whoop, cheer1, cheer2, cheer3, cheer6, habet1 |
| 335754 | door_close.wav | j1987 | gate |
| 336391 | door knocking pounding.wav | ghaelen | shield |
| 336407 | Water_On_Paper_13.wav | moai15 | drops |
| 336410 | Water_On_Paper_16.wav | moai15 | drops |
| 336411 | Water_On_Paper_17.wav | moai15 | drops |
| 336412 | Water_On_Paper_14.wav | moai15 | drops |
| 336413 | Water_On_Paper_15.wav | moai15 | drops |
| 336414 | Water_On_Paper_03.wav | moai15 | drops |
| 336415 | Water_On_Paper_02.wav | moai15 | drops |
| 336417 | Water_On_Paper_07.wav | moai15 | drops |
| 336419 | Water_On_Paper_05.wav | moai15 | drops |
| 336420 | Water_On_Paper_04.wav | moai15 | drops |
| 336571 | coins 05.wav | Anthousai | coins |
| 336572 | coins - in cloth 04.wav | Anthousai | coins |
| 336573 | coins - in cloth 03.wav | Anthousai | coins |
| 336575 | coins - in cloth 01.wav | Anthousai | coins |
| 336586 | knife sharpen 01.wav | Anthousai | scrape |
| 336590 | knife sharpen 05.wav | Anthousai | scrape |
| 336592 | knife sharpen 03.wav | Anthousai | scrape |
| 340928 | Generic Crowd Noise | SoundsAreGr8 | crowd_murmur |
| 340966 | Crowd noise at parade | SoundsAreGr8 | crowd_near |
| 340967 | Crowd noise at parade | SoundsAreGr8 | crowd_near |
| 340969 | Crowd noise at parade | SoundsAreGr8 | crowd_murmur, crowd_near |
| 340971 | Crowd noise at parade | SoundsAreGr8 | crowd_murmur, crowd_near, gasp2 |
| 340984 | Exhale | SoundsAreGr8 | exhale |
| 343955 | RAAAAAAAAAW!!!.wav | Reitanna | c_lone, c_no |
| 346684 | Crowd applause.wav | Adam_N | applause1, c_cheer, cheer1, cheer2, cheer3, cheer5, cheer6, crowd_clap, crowd_excited, habet1, mitte |
| 346685 | Crowd Cheer.wav | Adam_N | applause1, applause2, c_cheer, cheer1, cheer2, cheer3, cheer4, cheer5, cheer6, crowd_clap, crowd_excited, habet2, mitte |
| 346689 | Crowd cheer 2.wav | Adam_N | applause1, applause2, c_cheer, c_whoop, cheer2, cheer3, cheer4, cheer5, cheer6, crowd_clap, crowd_excited, habet1, habet2, mitte |
| 346692 | Body fall_04.wav | Adam_N | fall |
| 346693 | Body fall_03.wav | Adam_N | fall |
| 346694 | Body fall_02.wav | Adam_N | fall |
| 346695 | Body fall_01.wav | Adam_N | fall |
| 346960 | people talking at street market | andrebola | crowd_near, street |
| 347036 | horse's whinny | Kubuzz | horse |
| 348082 | Slice02.wav | kingsrow | scrape |
| 348083 | Slice01.wav | kingsrow | scrape |
| 348818 | Close Waterfall 1 | Yoyodaman234 | fountain |
| 348820 | Close Waterfall 6 | Yoyodaman234 | fountain |
| 349263 | Clatter wood_04.wav | Adam_N | shield |
| 349264 | Clatter wood_03.wav | Adam_N | shield |
| 349265 | Clatter wood_02.wav | Adam_N | shield |
| 349266 | Clatter wood_01.wav | Adam_N | shield |
| 349269 | Clatter wood_06.wav | Adam_N | shield |
| 349270 | Clatter wood_05.wav | Adam_N | shield |
| 349272 | Clatter wood_09.wav | Adam_N | shield |
| 349692 | gasp shock group.wav | DrMaysta | gasp1, gasp2, habet1, habet2 |
| 350578 | Calm Wind | Equality_X12 | wind |
| 353799 | Footsteps_6_Dirt_shoe.wav | monte32 | sand, drag |
| 354038 | Applause 3.mp3 | nc3studios08 | applause2, c_cheer, cheer1, cheer4, cheer5, habet1, habet2 |
| 354057 | Crowd5.wav | eeease | crowd_murmur, gasp1, gasp2 |
| 354058 | Crowd4.wav | eeease | crowd_murmur, gasp2 |
| 360620 | Crowd Cheering and Applause | Ev-Dawg | applause1, applause2, c_cheer, cheer1, cheer2, cheer3, cheer4, cheer5, crowd_clap, crowd_excited, mitte |
| 363629 | sonidos para el final_stems_Exhalar.wav | nitsuga94 | exhale |
| 365132 | Crowd Cheering | SoundsExciting | applause2, c_cheer, cheer2, cheer3, cheer4, crowd_clap, crowd_excited, habet1, habet2, mitte |
| 367273 | Counting coins into a bowl.wav | tec studios | coins |
| 369419 | Maraca_05.aif | _vk | cheer4, cheer6, crowd_excited, groan1, groan2, habet1, iugula |
| 369546 | Birds chirping | cafity | sparrow |
| 380398 | rally.wav | Avantdebris | applause1, c_cheer, cheer1, cheer2, cheer3, cheer5, cheer6, crowd_clap, crowd_excited, groan2, habet1, habet2, iugula, mitte |
| 380400 | women cheer wave.wav | Avantdebris | applause1, applause2, c_cheer, cheer1, cheer2, cheer3, cheer4, cheer5, cheer6, crowd_clap, habet1, habet2 |
| 380488 | Sword Swipes | Pinball_Wiz | whoosh |
| 385913 | S034_Goat_Bleeting_Mono.wav | Pól | street |
| 386007 | Rabbit Thump on Soil | kessir | falls |
| 386108 | Anvil - Lokomo 125 kg - Hammer on 16mm steel 1 time | ldezem | helmet, blade |
| 386111 | Anvil - Lokomo 125 kg - Hammer on 3mm steel 1 time | ldezem | helmet, blade |
| 386113 | Anvil - Lokomo 125 kg - Hammer on 3mm steel 1 time short | ldezem | helmet, blade |
| 386114 | Anvil - Lokomo 125 kg - Hammer on 3mm steel 1 time short v2 | ldezem | helmet, blade |
| 386213 | Steel - Chain drop | ldezem | gear |
| 386214 | Steel - Angle iron drop small | ldezem | gear |
| 386215 | Steel - Angle iron drop big | ldezem | gear |
| 386222 | Wood - Chopping 4 | ldezem | hack |
| 386223 | Wood - Chopping 1 | ldezem | hack |
| 386224 | Wood - Chopping 1 snappy | ldezem | shield |
| 386226 | Wood - Steel on Wood 1 | ldezem | shield |
| 389170 | Fabric Flap.wav | akennedybrewer | armour, awning |
| 389630 | Thump 2 | _stubb | gear |
| 389665 | Thump; close.wav | TylerAM | fall |
| 389798 | Heavy Knock on Door.wav | krnash | shield |
| 389999 | thump- cloth | morganveilleux | body, heart |
| 390361 | Tosido.wav | Josethehedgehog | c_cough |
| 391326 | Light Applause | ojosdedurazno | c_clap |
| 391362 | Cry of fear - Man.wav | guamorims | pain |
| 392483 | Footsteps boots.wav | gpag1 | wood |
| 393402 | Group_Yay_Cheer.wav | Stevedrums | c_yes |
| 395041 | Turn crank_Squeak_Old_Metal_Machine_Loop.wav | AslakHostaker | capstan |
| 395042 | Turn crank_Old_Metal_Machine_Loop.wav | AslakHostaker | capstan, lift |
| 395264 | Sword Movement Single 3 | deleted_user_6479820 | swing |
| 395629 | swifts.wav | BeeProductive | swift |
| 396429 | ClothingEquip.mp3 | SoundEffEcks | armour |
| 397236 | Horse Snort.wav | black_trillium | horse |
| 397434 | Crowd Cheer | FoolBoyMedia | cheer1, cheer2, cheer3, cheer4, cheer5, cheer6, crowd_excited, groan1, habet1, habet2, iugula, mitte |
| 398396 | Knife scrape | Caitlin_100 | scrape |
| 399626 | Male grunt.MP3 | SoundsForHim | pain |
| 399642 | Sigh #1.MP3 | SoundsForHim | exhale |
| 400589 | Crowd shouting vissza | misjoc | c_yes |
| 400702 | HORSE BLOWS FARM AMBIANCE.wav | ohmypro | horse |
| 402464 | Door Open Close Heavy Wooden Medium Creak Seal Theatre | LampEight | gate |
| 402465 | Door Open Close Heavy Wooden Hard Loud Creak Seal Theatre | LampEight | gate |
| 403058 | laughs | wrc4all | c_laugh |
| 405112 | WoodType_1_Footstep_LeatherBoot.wav | monte32 | wood |
| 406160 | Al Shifa hospital main entrance light crowd sandy steps arabic voices movement2 short Gaza 2016.wav | kyles | crowd_near, street |
| 406270 | hit - wooden 04.wav | Anthousai | shield |
| 406271 | hit - wooden 03.wav | Anthousai | shield |
| 406273 | hit - wooden 01.wav | Anthousai | menu, shield |
| 406275 | hit - wooden 07.wav | Anthousai | menu, shield |
| 406277 | hit - wooden 05.wav | Anthousai | shield |
| 407097 | bus station parking lot busy crowd and vans idling shouting voices and nice horn honk close short Kampala, Uganda, Africa 2016.wav | kyles | street |
| 409608 | Pincel en lienzo | Pipe98x | menu |
| 409853 | Exhalacion cansada | Pipe98x | exhale |
| 410866 | crowd_warmup.wav | djnicke | crowd_excited |
| 410868 | crowd_cheering_and_clapping.wav | djnicke | applause2, c_cheer, cheer2, cheer3, cheer4, cheer5, cheer6, crowd_clap, crowd_excited, habet1, habet2 |
| 411743 | Knife Stab.wav | neilsher | pull, stab, cut |
| 413292 | Fist Hitting Hand | Timmeh515 | blow to the body |
| 414292 | Wedding Applause Cheerfully.aif | giovannapaludetto | applause1, c_clap, crowd_clap |
| 416538 | Male_Scream_10.wav | AlineAudio | pain |
| 416545 | Male_Scream_7.wav | AlineAudio | pain |
| 419928 | Chopping wood.wav | 14FPanskaSilovsky_Petr | hack |
| 422756 | Footsteps_Stone_2.wav | KieranKeegan | stone |
| 422762 | Footsteps_Stone_4.wav | KieranKeegan | stone |
| 427684 | 03-Pasos Zapato.wav | efsdcnveoi | marble |
| 427823 | Whoosh #1 | Kinoton | whoosh |
| 427972 | male grunt.wav | lipalearning | effort |
| 430046 | Crowd cheer.wav | BeeProductive | c_cheer |
| 431893 | Walking on dust.wav | JanIsAGuy | sand, drag |
| 432380 | Dry cough.wav | Fedor_Ogon | c_cough |
