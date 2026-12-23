#!/bin/sh
# Rebuilds assets/sound. Needs ffmpeg, node and Python with numpy and scipy, and the CC0 recordings listed in docs/SOUND.md:
#   python3 -I tools/sound/fetch.py cc0.json clips     gets the Freesound clips named in clips.txt out of FSD50K
#   SOUND_CLIPS=clips SOUND_SRC=folder-with-clones SOUND_OUT=scratch PYTHON=python3 sh tools/sound/make.sh [encode | end | intro]     (intro: only the way in, intro.mp3 and tools/sound/intro.json)
set -e; here=$(cd "$(dirname "$0")" && pwd); py=${PYTHON:-python3}; export SOUND_SRC=${SOUND_SRC:-/tmp/sound/dl} SOUND_OUT=${SOUND_OUT:-/home/user/src-sound/wav} SOUND_CLIPS=${SOUND_CLIPS:-/home/user/src-sound/clips}; mkdir -p "$SOUND_OUT"
run() { "$py" -I -c 'import sys, runpy; sys.path.insert(0, sys.argv[1]); runpy.run_path(sys.argv[1] + "/" + sys.argv[2], run_name="__main__")' "$here" "$1"; }   # -I: nothing lying around can slip in
out="$here/../../assets/sound"
ending() { run end.py; for p in fx:128k local:96k; do n=${p%:*}; ffmpeg -v error -y -i "$SOUND_OUT/end_$n.wav" -map_metadata -1 -c:a libmp3lame -compression_level 0 -reservoir 0 -b:a "${p#*:}" -ar 44100 "$SOUND_OUT/end_$n.mp3"; "$py" -I "$here/append.py" "$out" "$n" "$SOUND_OUT/end_$n.mp3" "$SOUND_OUT/end_$n.json"; done; }   # sounds for the ending of a bout, laid behind the others
way_in() { ffmpeg -v error -y -i "$SOUND_OUT/intro.wav" -map_metadata -1 -c:a libmp3lame -compression_level 0 -b:a 96k -ar 44100 "$out/intro.mp3"; }
if [ "$1" = end ]; then ending; exit; fi
if [ "$1" = intro ]; then run intro.py; way_in; exit; fi
if [ "$1" != encode ]; then for f in crowd fx music places intro; do run $f.py; done; node "$here/rooms.js" "$SOUND_OUT/echoes.json"; run rooms.py; fi
rm -rf "$out"; mkdir -p "$out"
enc() { rate=$1; shift; for n in "$@"; do ffmpeg -v error -y -i "$SOUND_OUT/$n.wav" -map_metadata -1 -c:a libmp3lame -compression_level 0 -b:a "$rate" -joint_stereo "${J:-1}" -ar 44100 "$out/$n.mp3"; done; }
J=0; enc 160k crowd_murmur crowd_excited; enc 128k crowd_near crowd_clap street cheer1 cheer2 cheer3 cheer4 cheer5 cheer6 groan1 groan2 groan3 gasp1 gasp2 applause1 applause2 habet1 habet2 mitte iugula
J=1; enc 112k wind; enc 96k local fountain tuba1 tuba2 tuba3 cornua band organ1 organ2; enc 80k capstan; enc 128k fx; way_in
cp "$SOUND_OUT/rooms.bin" "$out/"; "$py" - "$SOUND_OUT" "$out/index.json" <<'P'
import json, sys, subprocess
d, o = sys.argv[1:]; dur = lambda n: float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'{d}/{n}.wav'], capture_output=True, text=True).stdout)
json.dump(dict(fx=json.load(open(f'{d}/fx.json')), local=json.load(open(f'{d}/local.json')), rooms=json.load(open(f'{d}/rooms.json')), loops={n: round(dur(n) - 1, 5) for n in ('crowd_murmur', 'crowd_excited', 'crowd_near', 'crowd_clap', 'street', 'fountain', 'wind', 'capstan')}), open(o, 'w'), separators=(',', ':'))
P
ending
du -ch --apparent-size "$out"/* | tail -1
