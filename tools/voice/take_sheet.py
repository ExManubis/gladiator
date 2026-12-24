"""List the target takes for a fresh recording pass, with IPA and pack_voice.py filenames."""
import csv
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from latin import transcribe


def rows(script):
    for line in script['lines']:
        voices = line.get('voices') or [line['voice']]
        count = 3 if script['cues'][line['cue']].get('often') else 2
        if voices == ['crowd']:
            voices = [f'crowd{i}' for i in range(1, 9)]
            count = 1
        elif len(voices) > 1:
            count = 2
        text = line.get('say') or line['la']
        register = line.get('register', 'formal')
        phones = transcribe(text, register)
        for i, speaker in enumerate(voices):
            for take in range(1, count + 1):
                suffix = f'{speaker}_{take}' if line.get('voices') else str(i * count + take)
                yield dict(id=line['id'], speaker=speaker, take=take, latin=text,
                           ipa=phones['ipa'], register=register, direction=line.get('tone', ''),
                           translation=line['en'], filename=f"{line['id']}__{suffix}.wav")


if __name__ == '__main__':
    data = json.loads(Path(__file__).with_name('script.json').read_text(encoding='utf8'))
    sheet = list(rows(data))
    writer = csv.DictWriter(sys.stdout, fieldnames=sheet[0])
    writer.writeheader()
    writer.writerows(sheet)
