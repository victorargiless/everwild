"""Compone y graba la música del juego: cuatro piezas con el mismo tema, el de Vera.
Uso: python3 tools/musica.py public/musica   (necesita numpy, scipy y ffmpeg)"""
import sys, subprocess, numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
SR = 44100; rng = np.random.default_rng(7)
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def hz(n):
    s = NOTE[n[0]]; k = 1
    if n[1] in '#b': s += 1 if n[1] == '#' else -1; k = 2
    return 440 * 2 ** ((s + 12 * (int(n[k:]) + 1) - 69) / 12)
def T(d): return np.arange(int(d * SR)) / SR
def fade(x, a, r):
    n = len(x); a = max(1, int(a * SR)); r = min(n, max(1, int(r * SR))); x[:a] *= np.linspace(0, 1, a) ** 1.5; x[-r:] *= np.linspace(1, 0, r) ** 1.5; return x
def guitar(f, d, v):
    t = T(d + 1.6); x = np.zeros_like(t); pos = .17
    for k in range(1, 15):
        fk = f * k * np.sqrt(1 + 6e-5 * k * k)
        if fk > 9000: break
        x += np.sin(np.pi * k * pos) / k ** 1.15 * np.exp(-t * (1.1 + .55 * k + f / 500)) * np.sin(2 * np.pi * fk * t + rng.random() * .5)
    b = rng.standard_normal(len(t)) * np.exp(-t * 90) * .16
    return fade(x + b, .002, .3) * v * (.9 + rng.random() * .2)
def piano(f, d, v):
    t = T(d + 1.8); x = np.zeros_like(t)
    for k in range(1, 9):
        fk = f * k * np.sqrt(1 + 3.5e-4 * k * k)
        for q in (-.35, .35): x += np.exp(-1.05 * (k - 1)) * np.exp(-t * (.8 + .5 * k + f / 900)) * np.sin(2 * np.pi * (fk + q * .6) * t) * .5
    x += rng.standard_normal(len(t)) * np.exp(-t * 60) * .012
    return fade(x, .006, .5) * v
def box(f, d, v):
    t = T(2.8); return fade((np.sin(2 * np.pi * f * t) * np.exp(-t * 2.1) + .38 * np.sin(2 * np.pi * f * 3.01 * t) * np.exp(-t * 5) + .16 * np.sin(2 * np.pi * f * 6.2 * t) * np.exp(-t * 11)), .001, .4) * v
def ocarina(f, d, v):
    t = T(d + .22); vib = 1 + .0045 * np.sin(2 * np.pi * 4.7 * t) * np.clip((t - .22) * 3, 0, 1); ph = 2 * np.pi * np.cumsum(f * vib * (1 - .012 * np.exp(-t * 26))) / SR
    n = sosfilt(butter(2, [f * .9, f * 1.6], 'band', fs=SR, output='sos'), rng.standard_normal(len(t)))
    return fade((np.sin(ph) + .16 * np.sin(2 * ph) + .07 * np.sin(3 * ph) + n * .1), .055, .2) * v
def bowed(f, d, v, bright=1.):
    t = T(d + .9); x = np.zeros_like(t)
    for q in (-.9, 0, 1.1):
        ph = 2 * np.pi * np.cumsum(f * 2 ** (q * 5 / 1200) * (1 + .003 * np.sin(2 * np.pi * (4.6 + q * .4) * t + q))) / SR
        for k in range(1, 11):
            if f * k < 7000: x += np.sin(k * ph + q * k) / k ** (1.75 - .25 * bright) / 3
    return fade(x, min(.5, d * .35), .8) * v
def pad(f, d, v):
    t = T(d + 1.6); x = np.zeros_like(t)
    for q in (-7, -2, 3, 8):
        for k, a in ((1, 1), (2, .34), (3, .14), (4, .06)): x += a * np.sin(2 * np.pi * f * k * 2 ** (q / 1200) * t + q * k) * (1 + .25 * np.sin(2 * np.pi * (.11 + .02 * k) * t + q)) / 4
    return fade(x, 1.2, 1.5) * v
def shaker(v): t = T(.09); return sosfilt(butter(2, 5200, 'high', fs=SR, output='sos'), rng.standard_normal(len(t))) * np.sin(np.pi * np.clip(t / .09, 0, 1)) ** 2 * v
def drum(v, f=78): t = T(.5); return np.sin(2 * np.pi * (f * t + 5 * (1 - np.exp(-t * 28)))) * np.exp(-t * 9) * v + rng.standard_normal(len(t)) * np.exp(-t * 120) * .06 * v
class Mix:
    def __init__(s, bpm, beats): s.b = 60 / bpm; s.n = int(beats * s.b * SR); s.L = np.zeros(s.n + SR * 8); s.R = s.L.copy(); s.w = s.L.copy(); s.x = s.R.copy()
    def add(s, beat, x, pan=0., wet=.25, hum=.006):
        i = max(0, int((beat * s.b + rng.normal(0, hum)) * SR)); j = min(len(s.L), i + len(x)); x = x[:j - i]; l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        s.L[i:j] += x * l; s.R[i:j] += x * r; s.w[i:j] += x * l * wet; s.x[i:j] += x * r * wet
    def out(s, name, loop=True, gain=.86):
        t = T(3.4); ch = []
        for d, w in ((s.L, s.w), (s.R, s.x)):
            ir = sosfilt(butter(2, [180, 5200], 'band', fs=SR, output='sos'), rng.standard_normal(len(t)) * np.exp(-t * 2.1)); ir /= np.sqrt((ir ** 2).sum()); y = d + fftconvolve(w, ir)[:len(d)] * 1.15
            if loop: k = len(y) - s.n; z = y[:s.n].copy(); z[:k] += y[s.n:]; y = z
            ch.append(y)
        y = np.stack(ch, 1); y = np.tanh(y / np.percentile(np.abs(y), 99.7) * .8); y = y / np.abs(y).max() * gain
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '112k', f'{sys.argv[1]}/{name}.mp3'], input=y.astype('<f4').tobytes(), check=True); print(name, round(len(y) / SR, 1), 's')

# Tema de Vera: ocho compases que caben en un silbido
TEMA = [(0, 'F#4', 1), (1, 'A4', 1), (2, 'B4', 2), (4, 'A4', 3), (8, 'G4', 1), (9, 'F#4', 1), (10, 'E4', 2), (12, 'F#4', 3), (16, 'D4', 1), (17, 'F#4', 1), (18, 'A4', 2), (20, 'B4', 2.5), (22.5, 'A4', 1), (24, 'G4', 1), (25, 'E4', 1), (26, 'F#4', 1), (27, 'E4', 1), (28, 'D4', 3.5)]
TEMA_B = [(0, 'A4', 1.5), (1.5, 'B4', .5), (2, 'D5', 2), (4, 'C#5', 1), (5, 'B4', 1), (6, 'A4', 2), (8, 'B4', 1.5), (9.5, 'A4', .5), (10, 'G4', 2), (12, 'F#4', 1), (13, 'G4', 1), (14, 'A4', 2), (16, 'D5', 1.5), (17.5, 'C#5', .5), (18, 'B4', 2), (20, 'A4', 1), (21, 'F#4', 1), (22, 'D4', 2), (24, 'E4', 1), (25, 'F#4', 1), (26, 'G4', 1), (27, 'E4', 1), (28, 'D4', 4)]
AC = {'D': ['D3', 'A3', 'D4', 'F#4'], 'D/F#': ['F#2', 'A3', 'D4', 'F#4'], 'G': ['G2', 'B3', 'D4', 'G4'], 'A': ['A2', 'A3', 'C#4', 'E4'], 'Bm': ['B2', 'F#3', 'B3', 'D4'], 'Em': ['E2', 'G3', 'B3', 'E4'], 'F#m': ['F#2', 'A3', 'C#4', 'F#4'], 'Gmaj': ['G2', 'D3', 'B3', 'F#4']}
A8 = ['D', 'D/F#', 'Em', 'D', 'Bm', 'G', 'A', 'D']; B8 = ['Bm', 'A', 'G', 'D/F#', 'G', 'D', 'A', 'D']
def up(n, k=1): return n[:-1] + str(int(n[-1]) + k)

def camino():
    m = Mix(82, 160); P = [0, 2, 1, 3, 2, 1, 3, 2]
    for s, (ch, mel, inst) in enumerate([(A8, None, 0), (A8, TEMA, ocarina), (B8, TEMA_B, ocarina), (A8, TEMA, box), (B8, None, 0)]):
        for i, c in enumerate(ch):
            o = s * 32 + i * 4; q = AC[c]
            m.add(o, guitar(hz(q[0]), 3, .5), -.1, .16)
            for k in range(8): m.add(o + k * .5, guitar(hz(q[P[k]]) , 1, .27 if k % 2 else .33), -.35, .22)
            if s in (1, 2, 4): m.add(o, pad(hz(up(q[1]) if s == 2 else q[1]), 4 * m.b, .13), .3, .6)
            if s in (2, 3): m.add(o, bowed(hz(q[0]) * (1 if hz(q[0]) > 90 else 2), 4 * m.b, .11), .25, .4)
            if s > 0:
                for k in range(8): m.add(o + k * .5, shaker(.045 if k % 2 else .025), .45, .1)
                m.add(o, drum(.3), 0, .1); m.add(o + 2.5, drum(.17, 96), .1, .1)
        if mel:
            for b, n, d in mel: m.add(s * 32 + b, inst(hz(up(n) if inst is box else n) , d * m.b, .3 if inst is ocarina else .2), .15, .5)
        else:
            for b, n in ((6, 'A4'), (7, 'F#4'), (14, 'D5'), (15, 'A4'), (22, 'B4'), (23, 'A4'), (30, 'A4'), (31, 'F#4')): m.add(s * 32 + b, box(hz(up(n)), 1, .1), .5, .7)
    m.out('camino')
def noche():
    m = Mix(58, 96)
    for s, ch in enumerate([['Bm', 'Gmaj', 'D', 'A'] * 2, A8, B8]):
        for i, c in enumerate(ch):
            o = s * 32 + i * 4; q = AC[c]
            for n in q[1:]: m.add(o, pad(hz(n), 4 * m.b, .13), rng.uniform(-.5, .5), .7)
            m.add(o, bowed(hz(q[0]), 4 * m.b, .13, .4), -.2, .5)
            for k, j in ((0, 1), (1, 2), (2, 3)): m.add(o + k + .5, guitar(hz(q[j]), 2, .15), -.3, .5, .02)
            if i % 4 == 3: m.add(o + 2, box(hz('F#5'), 1, .07), .6, .9); m.add(o + 3, box(hz('A5'), 1, .05), .6, .9)
    for b, n, d in TEMA: m.add(32 + b, box(hz(up(n)), d, .19), .25, .8, .02)
    for b, n, d in TEMA_B: m.add(64 + b, ocarina(hz(n), d * m.b, .15), -.2, .9, .02)
    m.out('noche', gain=.7)
def hogar():
    m = Mix(96, 144)  # vals
    W = lambda M: [(b * .75, n, d * .75) for b, n, d in M]
    for s, (ch, mel) in enumerate([(A8, TEMA), (B8, TEMA_B), (A8, TEMA)] ):
        for r in range(2):
            for i, c in enumerate(ch):
                o = s * 48 + r * 24 + i * 3; q = AC[c]
                m.add(o, piano(hz(q[0]), 2.4, .36), -.2, .2)
                for k in (1, 2): [m.add(o + k, piano(hz(n), .7, .13), -.1, .25) for n in q[1:]]
                if r or s: m.add(o, bowed(hz(q[1]), 3 * m.b, .085), .35, .5)
                if r: [m.add(o + k, guitar(hz(q[1 + k]), 1, .17), .45, .25) for k in range(3)]
            for b, n, d in W(mel): (m.add(s * 48 + r * 24 + b, piano(hz(up(n)), d * m.b, .28), .1, .35), r and m.add(s * 48 + r * 24 + b, ocarina(hz(n) , d * m.b, .13 if s != 1 else .19), .3, .5))
    m.out('hogar', gain=.78)
def final():
    m = Mix(76, 80)
    for s, (ch, mel) in enumerate([(A8, TEMA), (B8, TEMA_B)]):
        for i, c in enumerate(ch):
            o = 4 + s * 32 + i * 4; q = AC[c]; g = .5 + .5 * min(1, (s * 8 + i) / 7)
            for k in range(8): m.add(o + k * .5, piano(hz(q[[0, 1, 2, 3, 2, 3, 2, 1][k]]), 1.5, .17 * g + .05), -.2, .35)
            for n in q: m.add(o, bowed(hz(n) * (2 if hz(n) < 90 else 1), 4 * m.b, .09 * g), rng.uniform(-.6, .6), .5)
            if s: [m.add(o, bowed(hz(up(n)), 4 * m.b, .05), rng.uniform(-.7, .7), .6) for n in q[1:]]; m.add(o, drum(.42, 60), 0, .3); m.add(o + 2, drum(.22, 60), 0, .3)
        for b, n, d in mel:
            m.add(4 + s * 32 + b, box(hz(up(n)), d, .15), .3, .7); m.add(4 + s * 32 + b, (ocarina if not s else bowed)(hz(n) if not s else hz(up(n)), d * m.b, .24 if not s else .15), .05, .55)
            if s: m.add(4 + s * 32 + b, piano(hz(up(n)), d * m.b, .2), .1, .4)
    for n in ('D2', 'D3', 'A3', 'D4', 'F#4', 'A4'): m.add(68, bowed(hz(n) * (2 if n == 'D2' else 1), 8, .1), 0, .6); m.add(68, piano(hz(n), 6, .16), 0, .5)
    for k, n in enumerate(('F#5', 'A5', 'B5', 'A5')): m.add(70 + k, box(hz(n), 1, .13), .3, .9)
    m.out('final', loop=False)
for f in (camino, noche, hogar, final): f()
