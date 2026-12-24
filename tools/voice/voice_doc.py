#!/usr/bin/env python3
"""Writes docs/VOICE.md out of tools/voice/script.json. Run it after every change of the script: python3 tools/voice/voice_doc.py"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HEAD = '''# What is spoken

The full script has {n} entries. See [current recording coverage](VOICE-MAKING.md) to check which are voiced. Edit `tools/voice/script.json` and run `python3 tools/voice/voice_doc.py` to update this page.

## Pronunciation

1. It is the Latin of Rome about AD 95: c and g are always hard, v is [w], ae is [ai].
2. A line over a vowel means long: held about twice as long. Double consonants are held too.
3. The stress is on the second last syllable if that is heavy, otherwise on the one before.
4. The herald and the emperor's man speak formally. Trainer, gladiators and crowd drop the h and run words together.
5. Rules, grades and sources: [voice-sounds.md](voice-sounds.md). How the recordings are made, and which are missing: [VOICE-MAKING.md](VOICE-MAKING.md).

## Grades

| Grade | Meaning |
|---|---|
| A | The words are in an ancient text or inscription, for such a scene |
| A-later | The same, but from a later time |
| W | The words are ancient, the scene is another |
| R | Put together for the game in ordinary Latin |

In the sources, "composed" means that no ancient text has the line. [M] means from memory: look it up before you quote it.

Each named opponent keeps one of three fictional voices. The player has a voice of his own.
Scutum is a large shield, parma a small one. The line is chosen to fit the man.
'''
PARTS = [('Referee', 'ref.'), ('Crowd', 'crowd.'), ('Gladiators', 'foe.'), ("The emperor's man", 'editor.'), ('Herald', 'herald.'), ('Gate', 'gate.'), ('School', 'train.'), ('Career', 'career.')]
LISTS = ('herald.name', 'herald.fights', 'herald.wins', 'career.died.name', 'career.died.fights')


def main():
    lines = json.loads((ROOT / 'tools/voice/script.json').read_text('utf-8'))['lines']
    cell = lambda s: str(s).replace('|', '/').replace('\n', ' ')
    def src(l):
        s = l['src'].replace('; ordinary Latin, no ancient source gives the words', '').replace("; no ancient text gives a referee's words", '')
        return cell(s)
    out = [HEAD.format(n=len(lines))]
    for title, start in PARTS:
        out += [f'\n## {title}\n', '| Latin | English | Speaker | Grade | Source |', '|---|---|---|---|---|']
        out += [f"| {cell(l['la'])} | {cell(l['en'])} | {l['voice']} | {l['grade']} | {src(l)} |" for l in lines if l['cue'].startswith(start) and l['cue'] not in LISTS]
    grave = {l['name'] for l in lines if l['cue'] == 'career.died.name'}
    out += ['\n## Names\n', 'Said by the herald. Those with a cross are also said by the comrade at the grave.\n', '| Name | Grave | Grade | Source |', '|---|---|---|---|']
    out += [f"| {l['la']} | {'†' if l['name'] in grave else ''} | {l['grade']} | {src(l)} |" for l in lines if l['cue'] == 'herald.name']
    out += ['\n## Numbers\n', 'Fights: herald and, from 1 on, the comrade. Wins: herald only. All composed (R), after the number of fights on gravestones.\n', '| | Fights | Wins |', '|---|---|---|']
    fights, wins = ({l['n']: l for l in lines if l['cue'] == c} for c in ('herald.fights', 'herald.wins'))
    out += [f"| {n} | {l['la']} | {wins[n]['la'] if n in wins else 'not said'} |" for n, l in sorted(fights.items())]
    out += ['\n## How the pieces join\n', '- Before a bout: "Pār gladiātōrum! Hinc Murrānus, murmillō, pugnārum trium, victōriārum duārum. Illinc Pugnāx, Thraex, tīrō."',
            '- After it: "Murrānus vīcit!", "Murrānus missus est!". Not after Amīcus: "Amīcus vīcit" is heard as "a friend has won". Not "Dōnātus rude dōnātus est", which jingles.',
            '- At the grave: "Hīc situs est Pugnāx, pugnārum trium. Sit tibi terra levis."', '- Prīnceps is a real name, but nobody says it here: before the emperor it is heard as "the emperor".']
    (ROOT / 'docs/VOICE.md').write_text('\n'.join(out) + '\n', 'utf-8')


if __name__ == '__main__': main()
