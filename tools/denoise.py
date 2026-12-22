"""Spectral noise reduction for The Door recordings (copied from The Far Hill, 27 Nov). Reads SRC, writes cleaned copies to DST (same layout)."""
import sys, os, glob, wave, json, shutil
import numpy as np
SRC, DST = sys.argv[1], sys.argv[2]
ANALYSE = len(sys.argv) > 3 and sys.argv[3] == 'analyse'
N, H = 2048, 512
win = np.hanning(N).astype(np.float64)

def read(p):
    w = wave.open(p); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(np.float64) / 32768
    return x, sr
def write(p, x, sr):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    w = wave.open(p, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
    w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()); w.close()
def stft(x):
    pad = np.concatenate([np.zeros(N), x, np.zeros(N)])
    n = 1 + (len(pad) - N) // H
    fr = np.lib.stride_tricks.as_strided(pad, (n, N), (pad.strides[0] * H, pad.strides[0]))
    return np.fft.rfft(fr * win, axis=1), len(x)
def istft(X, L):
    fr = np.fft.irfft(X, axis=1) * win
    out = np.zeros(N + H * (len(fr) - 1)); norm = np.zeros_like(out)
    for i, f in enumerate(fr): out[i*H:i*H+N] += f; norm[i*H:i*H+N] += win**2
    out /= np.maximum(norm, 1e-8)
    return out[N:N+L]
def db(v): return 20*np.log10(max(v, 1e-9))

files = sorted(glob.glob(os.path.join(SRC, '*', '*.wav')))
# one noise profile for the room: the quietest frames across every clip
quiet = []; stats = []
for f in files:
    x, sr = read(f); X, _ = stft(x); P = np.abs(X)**2; e = P.sum(1)
    # (27 Nov, The Door) learn the room only from the body of each clip: the start and the long faded ending
    # (0.4 s) are near silence, and would make the room seem quieter than it is
    a, b = int(0.06 * sr / H) + 4, int(0.45 * sr / H) + 4
    quiet.append(P[a:max(a + 1, len(P) - b)]); stats.append((f, np.sqrt(np.mean(x**2)), np.sqrt(np.percentile(e, 10) / N)))
Q = np.concatenate(quiet); E = Q.sum(1)
Q = Q[E <= np.percentile(E, 3)]          # the room on its own: the quietest 3% of moments across all the clips
noise = np.sqrt(np.mean(Q, 0))
print('noise profile from', len(Q), 'frames; level', round(10*np.log10(np.mean(Q.sum(1))/N*2/ (win**2).sum()*N),1), 'dBFS approx')
freqs = np.fft.rfftfreq(N, 1/sr)
if ANALYSE:
    speech = np.median([s[1] for s in stats]); floor = np.median([s[2] for s in stats])
    print(f'{len(files)} clips  speech rms {db(speech):.1f} dBFS  noise floor ~{db(floor):.1f} dBFS  SNR ~{db(speech)-db(floor):.0f} dB')
    bands = [(0,80),(80,250),(250,1000),(1000,4000),(4000,8000),(8000,24000)]
    tot = (noise**2).sum()
    for a,b in bands:
        m=(freqs>=a)&(freqs<b); print(f'  noise {a:>5}-{b:<5} Hz: {100*(noise[m]**2).sum()/tot:5.1f}% of the noise')
    sys.exit()

ALPHA, FLOOR = 4.0, 0.07  # over-subtraction; the most it ever turns down (-23 dB), so it never sounds hollow
hp = np.clip((freqs - 55) / 30, 0, 1)  # a gentle high-pass from ~55-85 Hz: rumble and hum out
k = np.array([0.25, 0.5, 0.25])
# (28 Nov) the breathing lines (s1.*) and the opening lines (pre.*) were mostly recorded in the first, noisier sitting
# (about 15 dB more static under the voice): they get their own noise profile from each clip's quietest moments,
# a deeper reduction, and a soft gate that lowers what is left of the static between words (by at most 12 dB)
STRONG = ('s1.', 'pre.')
ALPHA_S, FLOOR_S = 5.0, 0.03
def gate(y, sr):
    m = int(0.01 * sr); n = len(y) // m
    if n < 8: return y
    env = np.sqrt((y[:n*m].reshape(n, m)**2).mean(1) + 1e-12); edb = 20*np.log10(env)
    thr = np.percentile(edb, 90) - 30                 # 30 dB under the voice
    g = np.clip((edb - thr) / 2, -12, 0)              # 2:1 below the threshold, at most -12 dB
    # open fast (10 ms), close slowly (about 200 ms): no word starts or tails are cut
    sm = np.empty_like(g); v = g[0]
    for i, t in enumerate(g): v = t if t > v else v + (t - v) * 0.05; sm[i] = v
    gl = np.repeat(10 ** (sm / 20), m); gl = np.concatenate([gl, np.full(len(y) - len(gl), gl[-1])])
    return y * np.convolve(gl, np.ones(m) / m, 'same')
before = []; after = []
for f in files:
    x, sr = read(f); X, L = stft(x); M = np.abs(X)
    strong = os.path.basename(os.path.dirname(f)).startswith(STRONG)
    nz, al, flo = noise, ALPHA, FLOOR
    if strong:
        P = M**2; e = P.sum(1); a, b = int(0.06 * sr / H) + 4, int(0.45 * sr / H) + 4
        body = P[a:max(a + 8, len(P) - b)]; eb = body.sum(1)
        own = np.sqrt(np.mean(body[eb <= np.percentile(eb, 12)], 0))
        nz, al, flo = np.maximum(noise, own), ALPHA_S, FLOOR_S
    snr = (M / (al * nz + 1e-12))**2
    G = np.maximum(flo, snr / (1 + snr))           # Wiener-style gain per bin
    # smooth the gain over time and frequency, so no warbly "musical noise"
    for _ in range(2): G = np.apply_along_axis(lambda r: np.convolve(r, k, 'same'), 0, G)
    G = np.apply_along_axis(lambda r: np.convolve(r, np.ones(5)/5, 'same'), 1, G)
    G = np.maximum(flo, G) * hp
    y = istft(X * G, L)
    if strong: y = gate(y, sr)
    # keep the same loudness of the voice as before
    y *= np.sqrt(np.mean(x**2)) / max(np.sqrt(np.mean(y**2)), 1e-9) * 0.98
    out = os.path.join(DST, os.path.relpath(f, SRC)); write(out, y, sr)
    def fl(z):
        Z,_ = stft(z); e=(np.abs(Z)**2).sum(1); return np.sqrt(np.percentile(e,10)/N)
    before.append(fl(x)); after.append(fl(y))
shutil.copy(os.path.join(SRC, 'manifest.json'), os.path.join(DST, 'manifest.json'))
print(f'cleaned {len(files)} clips; noise floor {db(np.median(before)):.1f} -> {db(np.median(after)):.1f} dBFS')
