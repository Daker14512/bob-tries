"""Maple Corner — mix for one episode and format: .venv/bin/python mix.py <ep> <long|short>  (run with the library's venv)
Reads episodes/<ep>/events_<fmt>.json and episodes/<ep>/voice/*.wav → episodes/<ep>/out/mix_<fmt>.wav
Score (Memphis Diorama §7): one warm piece in F, 96 bpm — upright piano, marimba, a bowed-vibraphone pad, soft pizzicato bass —
that only thins out, never stops; foley is small things (birds, the fountain, steps) kept under the music."""
import json, os, sys
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
LIB = os.environ.get('LIB', '/home/user/lemo-opuscar-main'); sys.path.insert(0, LIB)
from core.audio import sampler as S
from core.audio.sfx import SR, bp, lp, add, compress, limit, click, whoosh, pop, thump, step, noise, norm, t_

EP, FMT = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(HERE, 'episodes', EP)
J = json.load(open(f'{D}/events_{FMT}.json')); EV, DUR = J['ev'], J['dur']; N = int(DUR * SR)
at = lambda *ty: [e for e in EV if e['type'] in ty]
END = at('end')[0]['t']; S.seed(7); rng = np.random.default_rng(3)
E = []
def n(t, i, p, d, v, pan=0, **k):
    if 0 <= t < DUR: E.append(dict(t=t, inst=i, pitch=p, dur=d, vel=v, pan=pan, **k))
# —— the piece: piano chords on 1 and 3, marimba off-beats, pad underneath; during a panic only a soft marimba tremolo ——
B = 60 / 96; PROG = [['F2', 'C3'], ['D2', 'A2'], ['A#1', 'F2'], ['C2', 'G2']]
CH = [['F4', 'A4', 'C5'], ['D4', 'F4', 'A4'], ['A#3', 'D4', 'F4'], ['C4', 'E4', 'G4']]
panic = [(e['t'], e['t1']) for e in at('panic')]
quiet = lambda t: any(a - .2 <= t < b for a, b in panic)
t, bar = 1.2, 0
while t < END + 2 * B:
    k = bar % 4
    if not quiet(t): [n(t, 'vibraphone_bowed', p, 4 * B, .16, (i - 1) * .3) for i, p in enumerate(CH[k])]
    for q in range(4):
        tt = t + q * B
        if quiet(tt): continue
        if q in (0, 2): n(tt, 'contrabass_pizz', PROG[k][q // 2], B, .38, -.2); [n(tt + i * .02, 'upright', p, B * 1.6, .2, -.1) for i, p in enumerate(CH[k])]
        n(tt + B / 2, 'marimba', CH[k][(q + bar) % 3].replace('4', '5').replace('3', '4'), B / 2, .17, .3)
    t += 4 * B; bar += 1
for a, b in panic:
    tt = a
    while tt < b: n(tt, 'marimba', ['C5', 'C#5', 'D5'][int((tt - a) / .9) % 3], .1, .25, 0); tt += B / 4
# —— hits on the picture ——
for e in at('cheer'): [n(e['t'] + i * .07, 'kalimba', p, .5, .36, .2) for i, p in enumerate(['D5', 'F#5', 'A5', 'D6'])]
for e in at('sym'): n(e['t'], 'glockenspiel', 'A6', .4, .2, .3)
for e in at('shrug'): n(e['t'], 'vibraphone', 'C5', .6, .22); n(e['t'] + .18, 'vibraphone', 'A#4', .8, .2)
for e in at('slap'): [n(e['t'] + .3 + i * .35, 'upright', p, .5, .32) for i, p in enumerate(['C4', 'B3', 'A#3', 'A3'])]   # sad steps down
for e in at('squash'): [n(e['t'] + .4 + i * .06, 'harp', p, .8, .3, .2) for i, p in enumerate(['F4', 'A4', 'C5', 'F5', 'A5'])]   # §7: thump, spring, rising harp
for e in at('end'): [n(e['t'] + .2 + i * .14, 'glockenspiel', p, .9, .25) for i, p in enumerate(['C6', 'A5', 'F5', 'C6'])]; [n(e['t'] + .8, 'vibraphone', p, 3.5, .28) for p in ['F3', 'C4', 'A4', 'F5']]
music = S.room(S.render(E, dur=DUR), size=.35, mix=.15)
# —— foley ——
fx = np.zeros((N, 2))
def env(m, a, r): tt = np.arange(m) / SR; return np.minimum(1, tt / max(a, 1e-4)) * np.exp(-np.maximum(0, tt - a) / max(r, 1e-4))
for e in at('steps'):
    tt = e['t']
    while tt < e['t1']: add(fx, step(.4), tt, .3, rng.uniform(-.2, .2)); tt += 1 / 3
for e in at('boing'):
    m = int(.45 * SR); tt = np.arange(m) / SR; add(fx, norm(np.sin(2 * np.pi * np.cumsum(180 + 500 * tt / .45 + 60 * np.sin(2 * np.pi * 18 * tt)) / SR) * env(m, .005, .18), .5), e['t'] + .15, .5)
for e in at('pop', 'reach'): add(fx, pop(.6), e['t'], .35 if e['type'] == 'pop' else .15, rng.uniform(-.3, .3))
for e in at('whoosh'): add(fx, whoosh(min(.6, e['t1'] - e['t'] + .2)), e['t'], .5, 0)
for e in at('click'): add(fx, click(1.2), e['t'], .7)
for e in at('ratchet'):
    tt = e['t']
    while tt < e['t1']: add(fx, click(1.6, .6), tt, .45, .2); tt += .09
for e in at('tap'):
    tt = e['t']
    while tt < e['t1']: add(fx, click(.6, .7), tt, .35, -.1); tt += 2 * np.pi / 11
for e in at('hum'):
    d = 9.0; m = int(d * SR); tt = np.arange(m) / SR; add(fx, norm(lp(np.sign(np.sin(2 * np.pi * 100 * tt)) * .4 + .3 * np.sin(2 * np.pi * 200 * tt), 900) * np.minimum(1, tt / .5) * np.minimum(1, (d - tt) / .5), .4), e['t'], .12)
for e in at('smoke'): d = e['t1'] - e['t']; z = bp(noise(d), 2000, 7000); m = len(z); add(fx, norm(z * np.minimum(1, np.arange(m) / SR / .8) * np.minimum(1, (d - np.arange(m) / SR) / .3), .4), e['t'], .15)
for e in at('splash'): z = lp(noise(.6), 2500); add(fx, norm(z * env(len(z), .01, .15), .7), e['t'], .6)
for e in at('zap'):
    m = int(.7 * SR); cr = np.zeros(m); idx = rng.integers(0, m, 160); cr[idx] = rng.uniform(-1, 1, 160); add(fx, norm(bp(cr, 1500, 8000) * env(m, .005, .25), .8), e['t'], .5)
for e in at('slap'): add(fx, thump(.6, 90), e['t'] + .35, .5)
for e in at('squash'): add(fx, thump(.7, 70), e['t'] + .38, .5)
for e in at('steps'): pass
# room: the fountain under everything, a bird now and then
add(fx, norm(lp(noise(DUR), 3000) * .5, .06), 0, .05)
for tb in np.arange(3.0, DUR - 1, 6.3):
    for k in range(int(rng.integers(2, 4))):
        m = int(.09 * SR); tt = np.arange(m) / SR; f = 2600 + 900 * np.sin(np.pi * tt / .09) + rng.uniform(-200, 200)
        add(fx, norm(np.sin(2 * np.pi * np.cumsum(np.full(m, f)) / SR) * env(m, .01, .04), .12), tb + rng.uniform(0, 1.5) + k * .13, .12, rng.uniform(-.6, .6))
for e in at('panic'):
    tt = e['t']
    while tt < e['t1']: add(fx, step(.6), tt, .45, rng.uniform(-.4, .4)); tt += 1 / 7
# —— voice, ducking, levels ——
vo = np.zeros((N, 2))
for e in at('vo'):
    x, sr = sf.read(f'{D}/voice/{e["id"]}.wav'); x = x.mean(1) if x.ndim > 1 else x; x = resample_poly(x, SR, sr) if sr != SR else x
    add(vo, compress(x, thr=.2, ratio=3), e['t'], 1., 0)
rms = lambda z: np.sqrt(np.mean(z ** 2) + 1e-12)
venv = np.convolve(np.abs(vo).max(1), np.ones(int(.25 * SR)) / int(.25 * SR), 'same'); duck = (1 - .5 * np.clip(venv / venv.max() * 4, 0, 1))[:, None]
music *= duck; fx *= .75 + .25 * duck
tg = rms(vo[np.abs(vo).max(1) > 1e-3]) / 10 ** (10 / 20); music *= tg / rms(music[music.any(1)]); fx *= tg * 1.1 / rms(fx[fx.any(1)])
out = limit(vo + music + fx, .9); os.makedirs(f'{D}/out', exist_ok=True); sf.write(f'{D}/out/mix_{FMT}.wav', out.astype(np.float32), SR); print('mix', FMT, round(DUR, 2))
