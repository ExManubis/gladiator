"""Gets the recordings that build.py needs out of the 100STYLE archive (Zenodo 8127870, CC BY 4.0) without loading all 1.5 GB of it.

    python tools/gait/fetch.py folder      then: python tools/gait/build.py folder
"""
import io, os, sys, urllib.request, zipfile
URL = 'https://zenodo.org/api/records/8127870/files/100STYLE.zip/content'
WANT = ['Frame_Cuts.csv'] + [f'{s}/{s}_{t}.bvh' for s, ts in dict(Neutral='FW TR1 BW SW ID', Proud='FW TR1', Angry='FW TR1', ShieldedLeft='FW BW SW TR1 ID', LimpLeft='FW BW SW TR1 ID').items() for t in ts.split()]

class Remote(io.RawIOBase):
    """a file on the web, read piece by piece"""
    def __init__(self):
        self.p, self.a, self.b = 0, 0, b''
        with urllib.request.urlopen(urllib.request.Request(URL, headers={'Range': 'bytes=0-0'}), timeout=120) as r: self.n = int(r.headers['Content-Range'].split('/')[1])
    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.p
    def seek(self, o, whence=0): self.p = (0, self.p, self.n)[whence] + o; return self.p
    def read(self, n=-1):
        n = self.n - self.p if n < 0 else min(n, self.n - self.p)
        if n <= 0: return b''
        if not (self.a <= self.p and self.p + n <= self.a + len(self.b)):
            end = min(self.n, self.p + max(n, 1 << 22)) - 1
            with urllib.request.urlopen(urllib.request.Request(URL, headers={'Range': f'bytes={self.p}-{end}'}), timeout=120) as r: self.a, self.b = self.p, r.read()
        o = self.b[self.p - self.a:self.p - self.a + n]; self.p += len(o); return o

if __name__ == '__main__':
    z = zipfile.ZipFile(Remote())
    for n in WANT:
        out = os.path.join(sys.argv[1], n); os.makedirs(os.path.dirname(out), exist_ok=True); d = z.read(f'100STYLE/{n}'); open(out, 'wb').write(d); print(n, len(d))
