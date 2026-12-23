"""Small things that the voice tools share, and where they find models. VOICE_HOME is a folder outside the repository: see docs/VOICE-MAKING.md."""
import os, subprocess, sys, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.environ.get('VOICE_HOME', os.path.expanduser('~/voice-models'))


def latin_ipa(text, register):
    r = subprocess.run([sys.executable, os.path.join(HERE, 'latin.py'), text, '--register', register, '--format', 'ipa'],
                       capture_output=True, text=True, check=True)
    return r.stdout.strip()


def level(x, sr, hop=.01):
    n = int(sr * hop)
    return 20 * np.log10(np.sqrt(np.mean(x[:len(x) // n * n].reshape(-1, n) ** 2, 1)) + 1e-6)


def save(path, x, sr):
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
