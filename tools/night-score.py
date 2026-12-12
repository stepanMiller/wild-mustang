"""Render Starlight for Wild Mustang. No samples, soundfonts or network.
Usage: python tools/night-score.py [path-to-single-asset.json]
"""
from pathlib import Path
import hashlib
import json
import re
import subprocess
import sys
import numpy as np
from scipy import signal

OUTPUT = Path(__file__).resolve().parents[1] / 'public/assets/audio/score/starlight.mp3'
SR = 32000
PI2 = 2 * np.pi
STEP = 60 / 75 / 3  # eighths, two groups of three per measure
rng = np.random.default_rng(4118)

# Bass, three bowed voices and a top note for the fingerpicked part.
CHORDS = {
    'D':    (38, 50, 54, 57, 64),
    'D/C#': (37, 45, 54, 62, 66),
    'Bm':   (35, 47, 54, 57, 62),
    'G':    (43, 50, 55, 59, 69),
    'D/F#': (42, 50, 57, 62, 66),
    'Em':   (40, 47, 55, 62, 66),
    'G/A':  (33, 50, 55, 59, 62),
    'A':    (33, 52, 57, 61, 64),
    'A/C#': (37, 45, 52, 57, 64),
    'Asus': (33, 52, 57, 62, 64),
    'D/A':  (33, 50, 54, 57, 64),
}

# Music in D major. Each event gives the eighth offset, MIDI pitch and
# written duration. Rests make space for the foal, dialogue and footfalls.
# The opening A-D-B call belongs to the game's Song of the Valley.
SCORE = [
    ('D',    [(2,69,.9), (3,74,1.9), (5,71,2.4)]),
    ('D/C#', [(2,69,1), (3,66,2.3)]),
    ('Bm',   [(0,62,2), (2,66,1), (3,69,2.6)]),
    ('G',    [(0,67,3.8)]),
    ('D/F#', [(1,66,1), (2,69,1), (3,74,2.3)]),
    ('Em',   [(0,71,1.9), (2,69,1), (3,67,2)]),
    ('G/A',  [(0,64,1), (1,62,2.7), (4,59,1.6)]),
    ('A',    [(0,61,3.4)]),

    ('D',    [(0,62,2.5), (3,69,1.8), (5,71,.9)]),
    ('A/C#', [(0,73,3.6), (4,69,1.9)]),
    ('Bm',   [(0,74,1.9), (2,73,1), (3,71,1.8), (5,69,.9)]),
    ('G',    [(0,67,3.7), (4,62,1.9)]),
    ('D/F#', [(0,66,1.8), (2,69,1), (3,74,2.8)]),
    ('Em',   [(0,76,1.9), (2,74,1), (3,71,2.8)]),
    ('Asus', [(0,69,2.2), (3,64,1.5), (5,66,.9)]),
    ('D',    [(0,62,3.5)]),

    ('G',    [(0,59,2.5), (3,62,1.7), (5,64,.9)]),
    ('D/F#', [(0,66,3.9), (4,64,1.8)]),
    ('Em',   [(0,62,1.8), (2,59,1), (3,55,2.9)]),
    ('Bm',   [(0,54,4.2)]),
    ('G',    [(0,55,2.5), (3,59,1.7), (5,62,.9)]),
    ('D/A',  [(0,66,1.9), (2,69,1), (3,74,2.6)]),
    ('G/A',  [(0,71,1.9), (2,67,1), (3,64,2.9)]),
    ('A',    [(0,61,3.8)]),

    ('D',    [(0,69,1.7), (2,74,1), (3,71,2.6)]),
    ('A/C#', [(0,69,2.5), (3,73,2.8)]),
    ('Bm',   [(0,74,2.8), (3,78,1.9), (5,76,.9)]),
    ('G',    [(0,74,1.9), (2,71,1), (3,69,2.2)]),
    ('D/F#', [(0,66,3.3), (4,62,1.8)]),
    ('Em',   [(0,64,2), (2,67,.9), (3,71,2.4)]),
    ('G/A',  [(0,69,1.8), (2,67,1), (3,62,2.8)]),
    ('Asus', []),
]
LENGTH = round(SR * len(SCORE) * 6 * STEP)


def clock(seconds):
    return np.arange(round(seconds * SR)) / SR


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def breeze(t, low, high):
    sos = signal.butter(2, [low, high], btype='bandpass', fs=SR, output='sos')
    return signal.sosfilt(sos, rng.normal(size=len(t)))


def bow(note, duration, singing=False):
    """Slow bow changes, independent vibrato and quiet textured attacks."""
    t = clock(duration + .79)
    attack = .13 if singing else .34
    amp = (1 - np.exp(-t/attack)) ** 1.6 * np.exp(-6 * np.maximum(0, t-duration))
    amp *= 1 + .11 * np.sin(PI2 * (.43*t + rng.random()))
    result = np.zeros_like(t)
    for cents in ((-1, 2) if singing else (-6, -1, 5)):
        f = hz(note) * 2 ** ((cents + rng.normal(0, .85)) / 1200)
        vibrato = np.sin(PI2 * (rng.uniform(4.5, 5.65)*t + rng.random()) + .17*np.sin(6*t))
        phase = PI2*f*(t + (.00018 if singing else .00009)*vibrato
                       * (1 - np.exp(-t*4)) - .0003*(1 - np.exp(-t*20)))
        # Body modes leave the bow's fundamental warm on small speakers.
        for k, level in enumerate((1, .58, .36, .22, .135, .12, .09, .08, .045), 1):
            roll = 1 / (1 + (k*f / 1720)**2)
            result += level * roll * np.sin(k*phase + rng.random()*PI2)
    result += (.07 + .24*np.exp(-t*9)) * breeze(t, 700, 3900)
    return amp * result / (1.42 if singing else 1.75)


def felt(note, duration, plucked=False):
    """Damped, slightly inharmonic strings in pairs, played with felt or fingers."""
    t = clock(duration + .68)
    f = hz(note) * rng.uniform(.9991, 1.0009)
    phase = PI2*f*(t + .00015*(1 - np.exp(-t*34)))
    result = np.zeros_like(t)
    pick = rng.uniform(.22, .30)
    for k in range(1, min(18, int(9100/f))):
        mode = phase*k*np.sqrt(1 + .000086*k*k)
        falloff = (.73 + .115*k if not plucked else 1.56 + .24*k) + .00043*k*f
        strength = (np.sin(k*pick*np.pi) if plucked else np.cos((k-1)*.22)) / k**1.19
        result += strength*(np.sin(mode) + .48*np.sin(1.00165*mode+.35))*np.exp(-t*falloff)
    result += .28*breeze(t, 180, 1900)*np.exp(-53*t)
    result += .11*breeze(t, 1200, 4800)*np.exp(-98*t)
    return result * (1-np.exp(-t*(300 if plucked else 104))) * np.exp(-11*np.maximum(0, t-duration))


def gleam(note):
    """Soft metallic afterglow, high partials decay before the fundamental."""
    t = clock(3.2)
    phase = PI2*hz(note)*t
    x = sum(g * np.sin(phase*r) * np.exp(-t*d)
            for r, g, d in [(1,1,1.35), (1.003,.26,1.9), (2.01,.26,3.3), (2.72,.05,6)])
    return x * (1-np.exp(-t*38))**2 * np.minimum(1, (3.2-t)*4)


def hoof():
    t = clock(.32)
    f = rng.uniform(116, 141)
    thud = np.sin(PI2*f*(t+.0015*(1-np.exp(-t*92))))*np.exp(-30*t)
    wood = .52*np.sin(PI2*2.52*f*t)*np.exp(-52*t)
    brush = breeze(t, 280, 2200)*np.exp(-24*t)
    return (thud + wood + brush) * (1-np.exp(-t*220))


def arrange():
    # Place every release in the next bar, including across the loop boundary.
    song = np.zeros((LENGTH, 2))

    def put(at, sound, gain, pan):
        start = round((STEP*at + rng.normal(0, .006))*SR) % LENGTH
        n = min(len(sound), LENGTH-start)
        stereo = sound[:, None] * gain * rng.uniform(.94, 1.05) * np.sqrt([1-pan, 1+pan])
        song[start:start+n] += stereo[:n]
        song[:len(sound)-n] += stereo[n:]

    for i, (name, notes) in enumerate(SCORE):
        chord = CHORDS[name]
        bar = i*6
        lift = np.interp(i, [0,5,8,13,16,19,22,26,29,31], [.74,.89,1,1.05,.84,.74,.96,1.14,.91,.72])
        # A low open string anchors each group. The middle section answers
        # the felt piano in a lower, bowed register above a simpler pattern.
        put(bar, felt(chord[0], STEP*5.2), .34*lift, 0)
        for k, side in enumerate((.33, -.54, .58), 1):
            put(bar-.24+.08*k, bow(chord[k], STEP*5.6), .076*lift, side)
        pattern = ([1,2,3,4,3,2], [1,3,2,4,2,3], [1,2,4,3,2,3])[i%3]
        for j, index in enumerate(pattern):
            if (i%4 == 3 and j >= 4) or (16 <= i <= 19 and j in [1,4]) or (i == 31 and j > 1):
                continue
            put(bar+j, felt(chord[index], .84, True),
                lift * [.244,.15,.13,.184,.146,.11][j], -.32 if j%3 else -.18)
        if i in range(4, 16) or i in range(20, 30):
            # Two pairs of muffled taps, moving gently in the stereo field.
            for j, gain in [(0,.135), (.67,.061), (3,.105), (3.62,.054)]:
                put(bar+j, hoof(), gain*lift, .14 if j < 3 else -.13)
        for j, (at, note, duration) in enumerate(notes):
            hold = duration*STEP
            if 16 <= i < 24:
                put(bar+at-.11, bow(note, hold, True), .161*lift, .02)
                if j == 0:
                    put(bar+at, felt(note+12, hold), .105, .31)
            else:
                put(bar+at, felt(note, hold+.17), (.34 if duration >= 1.5 else .295)*lift, .12)
                if 8 <= i < 15 or 24 <= i < 29:
                    put(bar+at, bow(note-12, hold, True), .082*lift, .21)
        if i in [0,3,6,9,13,15,18,21,24,27,30]:
            put(bar+3.06, gleam(chord[3]+12), .093, .52)
            put(bar+4.15, gleam(chord[4]+12), .058, -.47)
    return song


def mix(song):
    # Circular convolution carries the previous bar's room into the first.
    t = clock(2.85)
    mono = song.mean(axis=1)
    for side in range(2):
        ir = breeze(t, 155, 3850) * (1-np.exp(-t*32)) * np.exp(-t*2.56)
        ir *= .41 / np.linalg.norm(ir)
        for delay, gain in [(.031,.28), (.052,.18), (.093,-.12), (.158,.11)]:
            ir[round(SR*delay*(1+.12*side))] += gain
        wet = signal.fftconvolve(.72*mono+.28*song[:,side], ir)
        song[:,side] += .56*wet[:LENGTH]
        song[:len(wet)-LENGTH,side] += .56*wet[LENGTH:]
    sos = signal.butter(2, [45, 10500], btype='bandpass', fs=SR, output='sos')
    x = signal.sosfilt(sos, np.vstack((song[-SR//4:], song)), axis=0)[-LENGTH:]
    x = np.tanh(.174*x/np.std(x))
    # Cut a few milliseconds before the downbeat at a quiet stereo crossing.
    idx = np.arange(LENGTH-round(.056*SR), LENGTH-round(.019*SR))
    cut = idx[np.argmin(np.max(np.abs(x[idx]), axis=1))]
    x = np.roll(x, -cut, axis=0)
    edge = np.sin(np.linspace(0, .5*np.pi, round(.001*SR)))**2
    x[:len(edge)] *= edge[:,None]
    x[-len(edge):] *= edge[::-1,None]
    return x


def encode(song, gain):
    pcm = (song*10**(gain/20)).astype('<f4').tobytes()
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','f32le',
                    '-ar', str(SR), '-ac', '2', '-i', '-', '-codec:a','libmp3lame',
                    '-b:a','112k', '-write_xing', '1', str(OUTPUT)], input=pcm, check=True)
    stats = subprocess.run(['ffmpeg','-hide_banner','-i',str(OUTPUT),'-af','ebur128=peak=true',
                            '-f','null','-'], capture_output=True, check=True, text=True).stderr
    return (float(re.findall(r'I:\s+(-?[0-9.]+) LUFS', stats)[-1]),
            float(re.findall(r'Peak:\s+(-?[0-9.]+) dBFS', stats)[-1]))


def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    song = mix(arrange())
    lu, peak = encode(song, -7)
    lu, peak = encode(song, -7 + min(-22-lu, -6-peak))
    data = OUTPUT.read_bytes()
    decoded = subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(OUTPUT),'-f','f32le','-'])
    samples = np.frombuffer(decoded, dtype='<f4').reshape(-1, 2)
    seam = np.max(np.abs(samples[0]-samples[-1]))
    if len(samples) != LENGTH or seam > .001 or peak > -5.9 or abs(lu+22) > .25:
        raise ValueError(f'Check loop: {len(samples)} samples, seam {seam}, {lu} LUFS, {peak} dBTP')
    asset = dict(id='starlight', role='Starry Trail, night theme in 6/8', kind='score',
                 type='music', path='assets/audio/score/starlight.mp3', bytes=len(data),
                 sha256=hashlib.sha256(data).hexdigest(), durationSeconds=LENGTH/SR,
                 sampleRate=SR, channels=2, codec='mp3', bitrate=112000,
                 integratedLUFS=lu, truePeakDbTP=peak, decodedFloat32BytesEstimate=len(decoded),
                 creator='Wild Mustang project', license='MIT', source='tools/night-score.py',
                 attributionRequired=True,
                 modifications='Original synthesis, circular stereo reverberation and mastering. Encoded locally with libmp3lame.')
    print(f'{LENGTH/SR:.1f} s, {lu} LUFS, {peak} dBTP, loop boundary {seam:.6f}')
    if len(sys.argv) > 1:
        Path(sys.argv[1]).write_text(json.dumps(asset, indent=2)+'\n')


if __name__ == '__main__':
    main()
