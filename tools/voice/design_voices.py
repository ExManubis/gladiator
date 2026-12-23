#!/usr/bin/env python3
"""Invented speakers from descriptions (Qwen3-TTS VoiceDesign; no real person): some candidates each, VOICE_HOME/cand/<name>__<seed>.wav + .txt"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import torch, soundfile as sf, qwen_fast as Q
SHOUT = 'Occìide! Nòn pùnghnat! Quid spèctas? Fèri, fèri nunc!'; TALK = 'Iam sàtis est. Vèeni mèecum, et tàkee. Bène pungnàasti.'
V = {
 'gladiator2': ('Quid tìmees? Vèeni huuk! Ègo tee nòn fùghio!', 'A lean young man of about twenty-two with a bright, sharp, high tenor voice, fast and cocky, taunting an enemy with a loud laughing sneer.'),
 'gladiator3': ('Quid tìmees? Vèeni huuk! Ègo tee nòn fùghio!', 'A heavy, battle-worn man in his mid forties with a very low, dark, rumbling bass voice, slow and menacing, growling loudly at an enemy.'),
 'editor': ('Dòminus nòster hok fìerii iùbet. Audìite, et tàkeete.', 'An elderly court official with a thin, cold, precise, nasal voice, reading out a decision, even, formal, without feeling, loud enough for a large hall.'),
 'attendant': (TALK, 'A man in his thirties with a low, husky, breathy voice, giving quick orders under his breath in a dark corridor, quiet, urgent, close to the microphone.'),
 'comrade': (TALK, 'A broad-shouldered man in his late thirties with a warm, soft, slightly broken baritone, grieving at the grave of a friend, quiet, slow, holding back tears.'),
 'guest': ('Èdite, bìbite! Kraas pungnàndum est! Bène, bène!', 'A fat, drunken, jovial man of fifty with a loud, wheezy, booming voice, slurring a toast at a dinner table, laughing.'),
 'medicus': ('Nòolii mowèerii. Wùlnus làwoo. Sàtis est, iam sàtis.', 'A dry old man of seventy with a thin, creaky, scratchy voice, a doctor at work, calm, matter-of-fact, a little impatient.'),
 'me': (TALK, 'A man of twenty-seven with a clear, neutral, medium-pitched voice, plain and steady, speaking calmly and seriously, no accent of age.'),
 'crowd2': (SHOUT, 'A young man of nineteen with a high, cracking tenor voice, screaming with excitement at the top of his lungs from the stands of a stadium.'),
 'crowd3': (SHOUT, 'An old man of seventy with a cracked, hoarse, thin voice, shouting angrily from the stands of a stadium.'),
 'crowd4': (SHOUT, 'A huge fat butcher of forty-five with a deep, booming bass voice, bellowing from the stands of a stadium.'),
 'crowd5': (SHOUT, 'A wiry man of thirty with a nasal, piercing, reedy voice, yelling mockingly from the stands of a stadium.'),
 'crowd6': (SHOUT, 'A sailor of fifty with a rough, rasping, tobacco-hoarse baritone, roaring from the stands of a stadium.'),
 'crowd7': (SHOUT, 'A woman of thirty with a strong, shrill, high voice, shouting wildly from the top seats of a stadium.'),
 'crowd8': (SHOUT, 'An older woman of sixty with a harsh, cracked, low voice, shouting furiously from the top seats of a stadium.'),
}
if __name__ == '__main__':
    m = Q.load(); J = [(v, s) for s in range(3) for v in V]; o = Q.HOME + '/cand'; os.makedirs(o, exist_ok=True)
    for s in range(3):
        torch.manual_seed(100 + s); k = list(V); w, sr = m.generate_voice_design(text=[V[v][0] for v in k], language=['Italian'] * len(k), instruct=[V[v][1] for v in k], max_new_tokens=100)
        for v, x in zip(k, w): sf.write(f'{o}/{v}__{s}.wav', x, sr); open(f'{o}/{v}__{s}.txt', 'w').write(V[v][0])
        print(s, [round(len(x) / sr, 1) for x in w], flush=True)
