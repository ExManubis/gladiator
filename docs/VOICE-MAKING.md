# How the voices are made

For whoever goes on with the recordings. What is said, with sources: [VOICE.md](VOICE.md). How Latin sounds: [voice-sounds.md](voice-sounds.md).

**Nobody has yet judged the finished recordings by ear.** An earlier sample of this kind of voice was preferred to two others. Everything below about quality is measured by machine.

## The way in short

1. `tools/voice/script.json` holds every line: Latin with macrons, translation, speaker, grade of evidence, source.
2. `latin.py` turns a line into sounds, with long vowels and stress.
3. `render.py` writes these sounds in Italian-style spelling, in several versions, because the model reads Italian letters and not phonemes: V as `u` or `w`, hard C as `k` or `ch`, long vowels doubled, an accent on the stressed vowel.
4. Qwen3-TTS reads each version in the voice of an invented speaker (`tools/voice/refs`).
5. `score2.py` listens with a phoneme recogniser, compares with step 2, measures vowel lengths and stress, and the best takes stay. `repair.py` may stretch or shorten single sounds a little.
6. `pack_voice.py` joins the takes into a few mp3 files and writes `assets/voice/voice.json`. `src/voice/` plays them.

## Models

| Use | Model | Licence |
|---|---|---|
| Speaking | `Qwen/Qwen3-TTS-12Hz-1.7B-Base` (Hugging Face), python package `qwen-tts` 0.1.1 | Apache 2.0 |
| Inventing a speaker out of a description | `Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign` | Apache 2.0 |
| Measuring sounds; nothing of it is in the game | `qnighy/wav2vec2-xlsr-53-espeak-cv-ft-ONNX`, file model_q4.onnx, after `facebook/wav2vec2-xlsr-53-espeak-cv-ft` | Apache 2.0 |
| Measuring noise; not in the game | DNSMOS, file `sig_bak_ovr.onnx` in the python package `speechmos` 0.0.1.1 | not checked |
| Measuring who speaks; not in the game | `Wespeaker/wespeaker-voxceleb-resnet34-LM`, its ONNX file saved as resnet34.onnx | CC BY 4.0 |

The speakers are invented: made from written descriptions (`design_voices.py`), not from a recording of a person. Do not clone a real person.

## Setting up

Any Linux machine with 4 cores and 15 GB of memory; no graphics card needed. Python 3.12 or 3.13.

    pip install torch==2.8.0 torchaudio==2.8.0 qwen-tts==0.1.1 transformers==4.57.3 onnxruntime numpy scipy soundfile pyworld
    export VOICE_HOME=~/voice-models

Put the models into that folder: `qwen-base/` and `qwen-design/` (all files of the two repositories), `phones/` (`model_q4.onnx`, `vocab.json`, `preprocessor_config.json`), `sig_bak_ovr.onnx`, `resnet34.onnx`.

## Making recordings

    OMP_WAIT_POLICY=PASSIVE python tools/voice/render.py --script tools/voice/script.json --out ~/takes --n 4 --resume
    python tools/voice/stage_takes.py ~/takes ~/staged
    python -I tools/voice/pack_voice.py ~/staged
    node tools/voice/voice_check.mjs && npm test

- `--resume` goes on where it stopped. `--only id,id*` makes single lines; `--first id,id` does those before the others; `--shard i/k` splits the work over machines.
- It takes about 2.5 seconds for a second of speech, 3 to 4 hours for everything on 4 cores.
- After changing the text of a line delete its `.json` and `.wav` files in the takes folder.
- `weak.jsonl` lists lines of which no take was good enough. They get no recording.
- A line has two takes, three if it is heard often; crowd lines have one from each of eight throats, the lines of opponents two from each of three men.

## Settings

Model settings are those in `render.py` and `qwen_fast.py`: batches of up to 32 lines, bf16, language `Italian`, six spellings in `STYLES`, a new spelling for each take. The packer brings all speech to -20 dBFS and writes 88 kbit/s mono mp3.

## Recorded and missing

**No recording is in the game yet; it is silent where a voice belongs.** 50 of 458 lines were recorded, in 146 takes. The takes are not in this repository. They lie in the shared files of the project, folder `voice/takes` (the `--out` folder of `render.py`, so `--resume` goes on from there); the speakers are also in `voice/refs`.

They were not put in because a part of the lines is worse than none: `node tools/voice/voice_check.mjs` failed with the first 40. A bout then has a referee who starts it and nobody who names the winner, a crowd that never praises, opponents who cannot give in. Record all of `ref`, `crowd`, `herald`, `foe` and `editor` first, pack, and merge when that check passes. `train`, `gate` and `career` can follow.

| Part | Recorded | Of | Recorded lines |
|---|---|---|---|
| ref | 30 | 68 | `ready.1`, `begin.1`, `begin.4`, `stop.1`, `stop.2`, `stop.4`, `stop.5`, `apart.1`, `apart.3`, `apart.4`, `apart.5`, `rest.1`, `resume.1`, `resume.2`, `resume.4`, `attack.1`, `attack.7`, `attack.8`, `run.1`, `run.3`, `run.4`, `foul.1`, `foul.4`, `gear.1`, `hold.1`, `hold.3`, `wait.1`, `strike.1`, `strike.2`, `draw.1` |
| crowd | 6 | 51 | `habet.1`, `habet.2`, `praise.1`, `count.1`, `count.2`, `count.3` |
| foe | 2 | 15 | `taunt.1`, `taunt.4` |
| herald | 2 | 121 | `quiet.1`, `quiet.3` |
| editor | 1 | 1 | `refuse.1` |
| train | 1 | 109 | `again.1` |
| gate | 2 | 13 | `luck.1`, `wait.3` |
| career | 6 | 80 | `oath.1`, `eve.1`, `eve.2`, `doctor.1`, `doctor.2`, `died.1` |

Tried and thrown away as too weak: `ref.attack.2` "Pete!". Try it again with more takes, or drop it from the script.

Copies of the scripts were used for these takes. In the ones here only the folders were changed (`VOICE_HOME`), and they were not run again after that; `stage_takes.py` was. So start with one line: `--only ref.stop.1`. A faster runtime for the model (GGUF, in C++) was not tried.

Other open points:

- Voice was never tried in the real page during a live bout, only in the bouts that `voice_check.mjs` plays without a picture.
- `src/ui/record.js` still names three gladiators Princeps, and a career saved long ago may hold one. The script has no recording for that name on purpose: see the end of [VOICE.md](VOICE.md). Give those three another name.

## Still wrong in the pronunciation

- V is sometimes heard as an English V instead of W. The recogniser cannot always tell them apart.
- GN should be [ŋn], as in "hangnail"; now and then it comes out like Italian gn.
- PH, TH and CH are plain p, t, k. A formal speaker should let a puff of air follow.
- The nasal vowel of final -m is mostly a plain vowel.
- Double consonants are held, but not always long enough.
- Stress falls on the right syllable in about three of four words by our measure, and that measure is itself unsure.
- Very short lines come out worst.
- gladiator3 is the least steady speaker: from line to line he sounds less like himself than the others.

On eight test lines: wrong sounds 7.7% (before choosing between spellings 17%), long vowels 1.9 times as long as short ones, double consonants 1.7 times as long as single ones. The takes were chosen with the same measures, so these figures flatter.

## What to do next

1. Listen to the recorded lines with somebody who knows Latin, and strike out bad takes: delete the wav, pack again.
2. Render the missing lines.
3. Try the paid way only if this is not good enough: a service that takes IPA with stress marks. That has not been tested.
