"""
(27 Nov) Tone matching: your takes come from different sittings (some close and warm, some further off and thin),
so consecutive lines can sound as if they had different filters. This gives every clip the same tonal balance:
the average spectrum of all your takes is the reference, and each clip gets a gentle, smooth EQ curve toward it
(a smooth bass/treble curve, at most +-8 dB, 80% of the way). Loudness is left to the app (ownLevelFix).

Usage: python -I tools/tonematch.py SRC DST      (run after denoise.py; DST must be a separate folder)
"""
import glob, os, shutil, sys, wave
import numpy as np

SRC, DST = sys.argv[1], sys.argv[2]
assert os.path.abspath(SRC) != os.path.abspath(DST), 'DST must be a separate folder'
N, H = 2048, 512
win = np.hanning(N)
EDGES = 60 * 2 ** (np.arange(0, 25) / 3)  # 60 Hz .. ~15 kHz in third octaves
MAXDB, AMOUNT = 8.0, 0.8

def read(p):
    w = wave.open(p); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768
    if w.getnchannels() > 1: x = x.reshape(-1, w.getnchannels()).mean(1)
    return x, sr

def write(p, x, sr):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    w = wave.open(p, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
    w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes()); w.close()

def stft(x):
    pad = np.concatenate([np.zeros(N), x, np.zeros(N)])
    n = 1 + (len(pad) - N) // H
    fr = np.stack([pad[i * H:i * H + N] for i in range(n)])
    return np.fft.rfft(fr * win, axis=1), len(x)

def istft(X, n):
    fr = np.fft.irfft(X, axis=1) * win
    out = np.zeros((len(fr) - 1) * H + N); norm = np.zeros_like(out)
    for i, f in enumerate(fr): out[i * H:i * H + N] += f; norm[i * H:i * H + N] += win ** 2
    return (out / np.maximum(norm, 1e-8))[N:N + n]

def bands(X, sr):
    """The clip's tonal balance: mean power per band over its voiced frames, in dB."""
    P = np.abs(X) ** 2
    e = P.sum(1); act = P[e > np.percentile(e, 55)]
    f = np.fft.rfftfreq(N, 1 / sr)
    m = act.mean(0)
    return np.array([10 * np.log10(m[(f >= EDGES[i]) & (f < EDGES[i + 1])].mean() + 1e-14) for i in range(len(EDGES) - 1)])

files = sorted(glob.glob(os.path.join(SRC, '*', '*.wav')))
data = {}
for p in files:
    x, sr = read(p); X, n = stft(x); b = bands(X, sr)
    data[p] = (X, n, sr, b - b.mean())  # shape only: loudness is the app's job
ref = np.median(np.stack([d[3] for d in data.values()]), axis=0)

centres = np.sqrt(EDGES[:-1] * EDGES[1:])
moved = []
for p, (X, n, sr, shape) in data.items():
    # only the broad shape (how much bass, how much treble: what a different distance from the mic changes), not the
    # band-by-band detail, which is just the words in the clip: a gentle curve fitted over log-frequency
    lf = np.log2(centres / 1000)
    coef = np.polyfit(lf, ref - shape, 2, w=np.where((centres > 80) & (centres < 10000), 1.0, 0.3))
    g = np.clip(np.polyval(coef, lf), -MAXDB, MAXDB) * AMOUNT
    g -= np.average(g, weights=10 ** (ref / 10))  # keep the overall level where it was
    f = np.fft.rfftfreq(N, 1 / sr)
    curve = np.interp(np.log(np.maximum(f, 1)), np.log(centres), g)
    y = istft(X * 10 ** (curve / 20), n)
    peak = np.abs(y).max()
    if peak > 0.97: y *= 0.97 / peak
    write(os.path.join(DST, os.path.relpath(p, SRC)), y, sr)
    moved.append(np.abs(g).max())
for extra in glob.glob(os.path.join(SRC, '*.json')):
    shutil.copy(extra, DST)
print(f'matched {len(files)} clips to one tone; largest correction {max(moved):.1f} dB, median {np.median(moved):.1f} dB')
