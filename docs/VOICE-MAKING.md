# How the voices are made

For whoever goes on with the recordings. What is said, with sources: [VOICE.md](VOICE.md). How Latin sounds: [voice-sounds.md](voice-sounds.md).

## Current game recordings

Open **Settings → Sound → Hear the voices**. Select a speaker to play a take with the Latin and English. Choose again to advance through that actor’s recordings. Scroll on smaller screens. These dry samples use the Voices volume. In the game the mixer adds distance, walls, the helmet and echoes.

The game has 20 fictional speakers from ChatGPT Sound. The deeper, projected bass is the referee. The third opponent has a different voice. Three opponents share the fighting lines and each named opponent keeps his own voice. The remaining roles include the player, eight spectators, herald, trainer, gate attendant, imperial official, doctor, guest and comrade. The emperor remains silent.

| Script group | Entries with audio | Script entries | Takes |
|---|---:|---:|---:|
| Referee | 67 | 68 | 155 |
| Opponents and player in the arena | 15 | 15 | 71 |
| Crowd | 37 | 51 | 175 |
| Herald | 103 | 121 | 227 |
| Gate | 13 | 13 | 22 |
| Imperial official | 1 | 1 | 2 |
| School | 60 | 109 | 80 |
| Career | 74 | 80 | 121 |
| **Total** | **370** | **458** | **853** |

A script entry can be part of a sentence, a name or an alternative wording. The game has 849 new takes and four edited excerpts from the original project references. The herald’s *Tacēte!* and three spectators’ *Occīde!* cover the two calls without a usable new recording. The older takes may sound different. The current pack holds about 24 minutes 24 seconds of speech. The 15 MP3s take 16.9 MB including gaps and the index. The game loads sounds in groups and releases idle groups after 25 seconds.

### What the player hears

- The gate attendant speaks on the way out. The herald puts the pair together from the recorded sides, names and classes. The name on the opponent card also governs the voice and the result. For a win the herald calls the winner’s name or class. For a draw he can call both. He has no separate opening proclamation or mercy formula.
- The referee calls the start, interruptions, warnings, an order to wait on refusal to fight, and the decision. Surrender belongs to the losing fighter. The crowd can call for either outcome, praise a victory and count the coins. A call to attack can stand in for heckling. On a draw the crowd gives one neutral cheer for the pair, even when both men receive palms. The end of a bout leaves time for the crowd to finish one call before the next.
- In Career the official reads the order, the volunteer speaks the oath and the herald reads the record. The trainer asks *Parātus es?* before training. The doctor, guest, herald and comrade speak at rest, before a bout, at retirement and at the grave. The herald’s award call also works on the sand.
- The school picks recorded feedback where available. It keeps the written instruction when the matching speech is missing. Of the 49 missing school entries, 39 have no recording for the entire cue. The other ten have alternatives for that cue.

### Review and gaps

Sound blocked clips covering 83 of the 88 unrecorded entries. Five further entries were left out after listening for pronunciation and timing. They are `ref.draw.3`, `crowd.praise.1`, `crowd.emperor.3`, `train.hit.3` and `train.washit.4`. Do not retry or rephrase blocked submissions. Preserve the written instructions and the working alternatives.

The phonetic direction follows [the AD 95 reconstruction](voice-sounds.md), including hard c and g, consonantal v as [w], ae as [ai], stress, long vowels and held consonants. The cast was reviewed by ear. Selected takes use timing changes or joins from the same performer. The referee’s playback duration is 1.06 times the source. Some glides, Greek names, gn, vowel and consonant lengths and stress remain approximate. The transcription tests check the planned sounds only. A Classical Latin specialist should still review the recorded delivery.

### Pack and test

`tools/voice/script.json` holds the script. `assets/voice/voice.json` lists the actual takes, offsets and durations. Generate the 1,469 intended recording slots with `python3 tools/voice/take_sheet.py`. The plan includes several readings and alternate speakers. Keep the complete set of accepted WAVs and the private voice data outside the repository. The packer replaces its output, so build in a new directory first.

    python3 tools/voice/test_latin.py
    python3 -I tools/voice/pack_voice.py MASTERS --out STAGING
    python3 -I tools/voice/check_pack.py STAGING
    node tools/voice/voice_check.mjs 6 STAGING

The Python audio checks need NumPy and FFmpeg. After installing the validated MP3s and index under `assets/voice/`, run `npm run test:focus -- voice`. With `npm start` in another shell, run each browser test separately. Set CHROME to the Chromium executable and PORT to the server port if needed.

    node tools/voice/referee_check.mjs
    node tools/voice/cast_check.mjs
    node tools/voice/game_check.mjs

The last test uses a temporary browser profile, reduced scenery and controlled outcomes. It exercises the real audio clock, career, school, entrance, two surrenders, mercy and exit. See [HANDOVER.md](HANDOVER.md) for the packed page checks.

## Earlier Qwen workflow

The following notes document the original experiments. The earlier team assessed the 146 experimental takes by machine. The four excerpts used above came from the reference files and were reviewed by ear during the new pass.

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

## Original Qwen progress at handoff

The original handoff listed 146 takes for 50 entries under `voice/takes` in the shared project. That folder was unavailable during the new pass. The original reference clips remain under `tools/voice/refs`. The table below describes the earlier experiment.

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

## Findings from the original Qwen pronunciation checks

- V is sometimes heard as an English V instead of W. The recogniser cannot always tell them apart.
- GN should be [ŋn], as in "hangnail"; now and then it comes out like Italian gn.
- PH, TH and CH are plain p, t, k. A formal speaker should let a puff of air follow.
- The nasal vowel of final -m is mostly a plain vowel.
- Double consonants are held, but not always long enough.
- Stress falls on the right syllable in about three of four words by our measure, and that measure is itself unsure.
- Very short lines come out worst.
- gladiator3 is the least steady speaker: from line to line he sounds less like himself than the others.

On eight test lines: wrong sounds 7.7% (before choosing between spellings 17%), long vowels 1.9 times as long as short ones, double consonants 1.7 times as long as single ones. The takes were chosen with the same measures, so these figures flatter.
