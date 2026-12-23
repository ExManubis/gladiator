# Gets the clips named in clips.txt out of FSD50K. cc0.json lists [split, id, labels, title, uploader, description, tags] of its CC0 clips;
# anything that is not in that list is refused. python3 -I fetch.py cc0.json folder
import json, os, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__)); split = {x[1]: x[0] for x in json.load(open(sys.argv[1]))}; to = sys.argv[2]; os.makedirs(to, exist_ok=True)
for i in open(f'{here}/clips.txt').read().split():
    f = f'{to}/{i}.wav'
    if i not in split: sys.exit(f'{i} is not CC0')
    if not os.path.exists(f): subprocess.run(['curl', '-sSL', '--fail', '-o', f + '.part', f'https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/{split[i]}/{i}.wav'], check=True); os.rename(f + '.part', f)
