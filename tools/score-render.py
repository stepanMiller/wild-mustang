"""Original Wild Mustang music and effects. See docs/VALLEY_SCORE.md.
Python 3 + NumPy + SciPy + ffmpeg with libmp3lame. No soundfont or network.
Usage: python tools/score-render.py [path-to-output-register.json]
"""
from pathlib import Path
import hashlib
import json
import re
import subprocess
import sys
import numpy as np
from scipy import signal
from scipy.io.wavfile import read

BASE = Path(__file__).resolve().parents[1]
OUT = BASE / "public/assets/audio/score"
OUT.mkdir(exist_ok=True, parents=True)
RATE = 32000
TAU = np.pi * 2
BEAT = 60 / 96
SWING = .57
rng = np.random.default_rng(116)
assets = []


def time(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def env(t, *knots):
    return np.interp(t, *zip(*knots))


def hz(pitch):
    return 440 * 2 ** ((pitch - 69) / 12)


def filtered(x, low, high):
    return signal.sosfilt(signal.butter(2, [low, high], btype='bandpass', fs=RATE, output='sos'), x, axis=0)


def noise(t, low=100, high=13000):
    return filtered(rng.normal(size=len(t)), low, high)


def place(track, dt, x, gain=1, pan=0):
    start = round(dt * RATE)
    if start < 0:
        x, start = x[-start:], 0
    x = x[:max(0, len(track) - start)] * gain
    if track.ndim == 2 and x.ndim == 1:
        x = x[:, None] * np.sqrt([1 - pan, 1 + pan])
    track[start:start+len(x)] += x


def room(x, decay, mix):
    # Sparse tree / hillside reflections feeding a dense diffuse stereo tail.
    t = time(decay)
    y = np.copy(x)
    for channel in range(2 if x.ndim == 2 else 1):
        impulse = noise(t, 230, 5500) * (1 - np.exp(-t*50)) * np.exp(-t*6.8/decay)
        impulse *= .66 / np.linalg.norm(impulse)
        for dt, gain in [(.024, .44), (.058, .29), (.092, -.26), (.163, .19), (.279, .09)]:
            impulse[int(RATE * dt * (1 + channel * .08))] += gain
        source = x[:, channel] if x.ndim == 2 else x
        dest = y[:, channel] if x.ndim == 2 else y
        dest += mix * signal.fftconvolve(source, impulse)[:len(y)]
    return y


def pluck(pitch, seconds, kind='guitar'):
    """Two string polarisations, pick-position comb, dispersive modes, soundboard."""
    bass, bright = kind == 'bass', kind == 'steel'
    f = hz(pitch) * rng.uniform(.9991, 1.0009)
    t = time(seconds + .22)
    d = rng.uniform(.14, .23) if not bass else .245
    # Intonation settles after initial tension of the pluck.
    phase = TAU * f * (t + .00033 * (1 - np.exp(-t * 26)))
    x = np.zeros_like(t)
    for k in range(1, min(int(13500/f), 30)):
        freq = f * k
        body = 1 + sum(weight/(1 + ((freq-mode)/bw)**2) for mode, bw, weight in
                       [(105, 18, .41), (196, 50, .48), (395, 65, .34), (1320, 255, .33)])
        amp = body * np.sin(k*d*np.pi) / k**(1.05 if bright else 1.3)
        disp = k * np.sqrt(1 + (.00005 if bright else .000019) * k*k)
        cycle = phase * disp + rng.uniform(-.25, .25)
        decay = (1.25 if bright else 1.64) + (.55 if bass else .33)*k + .00069*freq
        x += amp * (np.sin(cycle) + .32*np.sin(cycle*1.00175+.44)) * np.exp(-t*decay)
    # Plectrum scrape, fingertip and bridge modes.
    x += (.3 if bright else .145)*noise(t, 1300, 6500)*np.exp(-t*137)
    x += .12*noise(t, 120, 970)*np.exp(-t*40)
    return x * (1 - np.exp(-t*650)) * np.exp(-np.maximum(t-seconds, 0)*29)


def reed(pitch, length, slide=0):
    """Breathy, reed-like whistle with pitch scoop, vibrato and overblow."""
    f = hz(pitch) * rng.uniform(.9988, 1.0012)
    t = time(length + .18)
    onset = .062 if length > .42 else .042
    shake = np.sin(TAU*(rng.uniform(4.5, 5.1)*t + .066*np.sin(9*t)))
    shape = (1 - np.exp(-t/onset)) * np.exp(-.4*t - 20*np.maximum(0, t-length))
    vib = .0042 * shake * np.minimum(1, t*3)
    pitch = 1 + vib + .003*np.sin(4*t) - .019*np.exp(-42*t) + slide*np.exp(-t*19)
    theta = TAU*f/RATE*np.cumsum(pitch + .0006*rng.normal(size=len(t)))
    tone = np.sin(theta) + .24*np.sin(2*theta+.9) + .13*np.sin(3*theta) + .026*np.sin(4*theta)
    air = noise(t, 1150, 6400)
    return shape * (tone + air*(.077+.2*np.exp(-t*23))) * (1+.045*shake)


def strings(pitch, length):
    t = time(length + .8)
    x = np.zeros_like(t)
    for ratio in [.994, .998, 1.003, 1.006]:
        f = hz(pitch)*ratio
        theta = TAU*f*(t+.00016*np.sin(rng.uniform(27, 35)*t+rng.uniform(0, 6)))
        for k in range(1, 10):
            x += np.sin(theta*k+rng.uniform(0, 6)) / k**1.5
    return .43*x*(1-np.exp(-3.1*t))*np.exp(-4.9*np.maximum(0, t-length))


def bell(pitch, felt=False):
    """Bell modes in non-integer ratios, beating rims and a felt or wood clapper."""
    t = time(2.15)
    x = np.zeros_like(t)
    for ratio, amp, decay in [(.501,.16,3), (1,1,2.1), (2.007,.32,3.8),
                              (2.402,.14,5.6), (3.03,.12,7), (4.11,.07,10), (6.28,.05,12)]:
        phase = TAU*hz(pitch)*ratio*t
        x += amp * (np.sin(phase) + .34*np.sin(phase*1.003)) * np.exp(-t*decay*(1.55 if felt else 1))
    x += .21*noise(t, 800, 9000)*np.exp(-170*t)
    if felt:
        x = .45*x + pluck(pitch-12, 1.93, 'steel')*.69
    return x * (1 - np.exp(-t*(260 if felt else 600))) * np.minimum(1, (2.15-t)*6)


# D major, D6/9, Gmaj9, Bm7, suspended dominant. Voicings low to high.
VOICINGS = {
    'D': (38,45,54,57,62,64), 'G': (43,50,55,59,62,69),
    'Bm': (35,42,50,57,59,66), 'A': (33,45,52,57,61,64),
    'Em': (40,47,52,55,59,66), 'F#m': (42,49,54,57,61,64),
    'D/F#': (42,50,54,57,62,69), 'Asus': (33,45,52,57,62,64)
}

# Each line gives one bar, events in swung quarter-note beats.
TRAIL = [
    ('D', [(0,69, .48), (SWING,74,.86), (1+SWING,71,1.73)]),
    ('G', [(1,69,.81), (2,66,1.21)]),
    ('D/F#', [(0,64,.43), (SWING,66,.66), (1+SWING,69,1.34), (3,62,.74)]),
    ('Asus', []),
    ('Bm', [(0,66,.5), (SWING,71,.87), (1+SWING,69,1.94)]),
    ('G', [(SWING,67,.4), (1,66,.49), (1+SWING,64,1.58)]),
    ('Em', [(0,59,1.14), (1+SWING,62,.99), (3,64,.73)]),
    ('A', []),
    ('G', [(0,69,.48), (SWING,74,.86), (1+SWING,71,1.72)]),
    ('D/F#', [(0,69,1.18), (1+SWING,66,.81), (3,69,.64)]),
    ('Em', [(0,67,.49), (SWING,71,.89), (1+SWING,76,1.71)]),
    ('A', [(0,73,1.02), (1+SWING,69,1.65)]),
    ('Bm', [(0,66,.45), (SWING,69,.85), (1+SWING,71,1.27), (3,69,.72)]),
    ('G', [(0,67,1.47), (2,64,.91)]),
    ('D', [(0,62,2.51)]),
    ('Asus', [])
]
RIDE = [
    ('D', TRAIL[0][1]),
    ('G', [(0,74,.85),(1,76,.49),(1+SWING,78,1.62)]),
    ('Bm', [(0,81,.98),(1,78,.4),(1+SWING,76,.9),(3,74,.78)]),
    ('A', [(0,73,1.63),(2,69,.91)]),
    ('G', TRAIL[0][1]),
    ('D/F#', [(0,69,.92),(1,66,1.08),(2+SWING,69,.8)]),
    ('Em', [(0,67,.54),(SWING,71,.88),(1+SWING,76,1.44)]),
    ('Asus', [(0,74,.99),(1,73,1.01),(2+SWING,69,.75)])
]


def arrange(bars, ride=False):
    duration = len(bars)*4*BEAT
    song = np.zeros((round(RATE*(duration+5)), 2))
    def add(beat, x, gain, pan):
        place(song, max(0, .018+beat*BEAT+rng.normal(0,.007)), x, gain*rng.uniform(.91,1.08), pan)
    for i, (name, melody) in enumerate(bars):
        chord = VOICINGS[name]
        measure = i*4
        # Alternating thumb, fingers and a light brush on the off-beat.
        pattern = [[0,2,3,4,1,3,2,4], [0,2,4,3,1,4,3,2], [0,3,2,4,1,3,5,4]][i%3]
        for j, index in enumerate(pattern):
            if not ride and ((j==6 and i%2) or (j==7 and i%4==3)):
                continue
            beat = measure + j//2 + SWING*(j%2)
            add(beat, pluck(chord[index], 1.27 if j%4==0 else .88),
                [.48,.24,.31,.2,.39,.2,.25,.19][j], -.35)
            if ride or 8<=i<=13:
                t = time(.2)
                shaker = noise(t, 4300, 11000) * (1-np.exp(-180*t)) * np.exp(-35*t)
                add(beat-.018, shaker, .091 if j in (2,6) else .044, .48)
        if i%2==1 or ride:
            for j in [1,3] if ride else [3]:
                for k, pitch in enumerate(chord[2:5]):
                    add(measure+j+k*.029, pluck(pitch, .23, 'steel'), .1, .49)
            t = time(.23)
            scrape = noise(t, 1250, 2500) * np.sin(np.pi*t/.23)**2
            add(measure+3.68, scrape, .025, -.37)
        for offset in ([0,2] if ride or i in range(4,14) else [0]):
            bass = chord[0] if not offset else chord[0]+(7 if i%2==0 else -5)
            add(measure+offset, pluck(bass, 1.12, 'bass'), .37, .02)
            t = time(.25)
            tap = (noise(t, 70, 650)+.16*np.sin(TAU*(93*t-53*t*t)))*np.exp(-23*t)
            add(measure+offset, tap, .34 if ride else .14, .06)
        if ride or 4 <= i < 15:
            for p, side in [(chord[2],.54), (chord[3],-.32), (chord[4],.26)]:
                add(measure, strings(p, 2.32), .06 if ride else .043, side)
        for j, (at, note, length) in enumerate(melody):
            beat, length = measure+at, BEAT*length
            if (i<4 or i>=12) and not ride:
                add(beat, pluck(note,length,'steel'), .66, .18)
                if i==0:
                    add(beat, bell(note), .108, .38)
            else:
                add(beat, reed(note, length, -.046 if j==1 else 0), .275 if ride else .22, .09)
                add(beat, pluck(note-12, length, 'steel'), .31, .48)
                if ride and i in (0,4):
                    add(beat, bell(note), .125, -.15)
    # Circular overlap of room tails keeps the end of the bar in time.
    song = room(song, 2, .28)
    end = round(RATE*duration)
    song[:len(song)-end] += song[end:]
    return song[:end]


def cadence(short=False):
    song = np.zeros((round((3.2 if short else 5.2)*RATE),2))
    for j,(at,note) in enumerate(zip([.01,.31,.87,1.44] if short else [.01,.37,.98,1.76,2.14,2.85],
                                     [69,74,71,74] if short else [69,74,71,69,66,62])):
        place(song, at, bell(note), .25, (-1)**j*.32)
        place(song, at, pluck(note, 1.23, 'steel'), .51, .16)
        place(song, at, reed(note, .34 if j<2 else .5), .21, -.13)
    for at, root in ([(0,'G'),(.87,'Asus'),(1.44,'D')] if short else
                     [(0,'G'),(.98,'Bm'),(1.76,'Asus'),(2.85,'D')]):
        for j,p in enumerate(VOICINGS[root][:5]):
            place(song, at+j*.023, pluck(p, 1.6), .38, -.36)
            if j>=2:
                place(song, at, strings(p, .85), .062, .49)
    return room(song, 1.42, .32)


def evening():
    t = time(13)
    x = noise(t, 210, 1350)*(.15+.1*np.sin(t*1.44)) + noise(t, 1800, 7500)*.05
    for at, freq in [(.5,3680),(1.2,3610),(2.6,2770),(3.4,2830),(5.05,3640),(5.76,3620),
                     (6.48,3660),(8.05,2800),(10.86,3570),(11.74,2740)]:
        for i in range(rng.integers(3,6)):
            dt = time(.034)
            carrier = np.sin(TAU*(freq*dt + 3600*dt**2)+rng.uniform(0,6))
            place(x, at+.047*i, carrier*np.sin(np.pi*dt/.034)**2, rng.uniform(.07,.16))
    return room(x, 1.25, .3)


def knock(f, length, wood=True):
    t = time(length)
    x = noise(t, 230, 6000)*np.exp(-t*70)
    for n, ratio in enumerate([1,1.57,2.5,3.8] if wood else [1, 2.68, 4.12, 5.45]):
        x += .74*np.sin(TAU*f*ratio*t)*np.exp(-t*(1+.2*n)*(34 if wood else 14))/(n+1)
    return x * (1 - np.exp(-t*500))


def lasso():
    t = time(.97)
    # Rope slides through a taut loop, then flicks loose and falls.
    x = noise(t, 340, 2200)*env(t,(0,0),(.09,.5),(.185,.2),(.207,1.25),(.252,0),(.43,.29),(.71,0))
    x += noise(t, 1700, 8600)*(.6+.4*np.sin(TAU*(29*t+94*t*t)))*env(t,(0,0),(.2,.25),(.28,0))
    place(x, .203, knock(274,.22), .45)
    place(x, .226, knock(144,.2), .29)
    place(x, .477, knock(113,.24), .21)
    return room(x, .53, .25)


def gate():
    t = time(1.6)
    x = noise(t, 120, 1900)*env(t,(0,0),(.15,.16),(.38,.03),(.8,.12),(.91,0))
    for at, f, amp, wood in [(0,250,.36,True),(.07,982,.21,False),(.15,663,.13,False),
                             (.225,136,.52,True),(.88,91,.88,True),(.923,167,.54,True),
                             (1.036,271,.28,True),(1.054,832,.11,False)]:
        place(x, at, knock(f,.48,wood), amp)
    # Hinge under load. Irregular stick-slip motion, with shifting overtones.
    phase = TAU*(223*t + 49*t*t + .32*np.sin(36*t))
    x += (np.sin(phase)+.36*np.sin(phase*2)+.32*np.sin(phase*5))*(
        .62+.38*np.sin(107*t+81*t*t))*env(t,(0,0),(.26,0),(.48,.099),(.75,.06),(.82,0))
    return room(x, .8, .26)


def horse(herd=False):
    sr, sample = read(OUT.parent / 'sfx/horse-call.wav')
    x = filtered(signal.resample_poly(sample / 32768, RATE, sr), 155, 7800)
    if herd:
        y = np.zeros((len(time(2.83)),2))
        for at, rate, pan, level in [(0,.913,-.46,1),(.41,1.16,.52,.79),(.95,.83,.15,.69)]:
            place(y, at, signal.resample_poly(x,1000,round(rate*1000)),level,pan)
    else:
        y = np.zeros(len(time(1.75)))
        place(y, 0, signal.resample_poly(x,100,121))
        place(y, .22, signal.resample_poly(filtered(x, 420, 4000),100,119),.26)
    return room(y, 1.45, .36)


def levels(command):
    report = subprocess.run(command + ['-af', 'ebur128=peak=true', '-f', 'null', '-'],
                            capture_output=True, check=True, text=True).stderr
    return (float(re.findall(r'I:\s+(-?[0-9.]+) LUFS', report)[-1]),
            float(re.findall(r'Peak:\s+(-?[0-9.]+) dBFS', report)[-1]))


def save(name, role, clip, target, musical=False):
    channels = clip.ndim
    peak_limit = -4.5 if musical else -6
    stereo = channels == 2
    path = OUT / (name+'.mp3')
    clip = filtered(clip, 48, 13200)
    # Tame close peaks before loudness matching, without level pumping.
    clip = np.tanh(.17*clip/np.std(clip))
    length = len(clip)/RATE
    n = round(RATE*(.012 if length>10 else .09))
    clip[-n:] *= np.linspace(1,0,n).reshape( (n,1) if stereo else (n,) )
    clip[:128] *= np.linspace(0,1,128).reshape((128,1) if stereo else (128,))
    wav = ['ffmpeg', '-hide_banner','-f','f32le','-ar',str(RATE),'-ac',str(channels),'-i','pipe:0']
    ff = ['ffmpeg','-hide_banner','-i', str(path)]
    bitrate = '112k' if stereo else '64k'
    def encode(gain):
        subprocess.run(wav+['-loglevel','error','-b:a',bitrate,'-codec:a','libmp3lame','-y',str(path)],
                       input=(clip*10**(gain/20)).astype('<f4').tobytes(), check=True)
        return levels(ff)
    lu, peak = encode(-6)
    lu, peak = encode(-6+min(target-lu, peak_limit-peak))
    data = path.read_bytes()
    item = dict(id=name, role=role, kind='score', type='music' if musical else 'effect',
                path='assets/audio/score/'+path.name, bytes=len(data), sha256=hashlib.sha256(data).hexdigest(),
                durationSeconds=length, sampleRate=RATE, channels=channels, codec='mp3', bitrate=int(bitrate[:-1])*1000,
                integratedLUFS=lu, truePeakDbTP=peak, decodedFloat32BytesEstimate=len(clip)*4*channels,
                creator='Wild Mustang project', license='MIT', source='tools/score-render.py',
                attributionRequired=True, modifications='Original synthesis, spatial mix and mastering. Encoded locally with libmp3lame.')
    if name in ('foal','herd'):
        sample = next(a for a in json.loads((OUT.parent/'audio-manifest.json').read_text())['assets'] if a['id']=='horse-call')
        for field in ('creator','license','source','distribution','licenseRegister','distributionRevision','attributionRequired'):
            item[field] = sample[field]
        item.update(input=sample['path'], originalBytes=sample['bytes'], originalSha256=sample['sha256'],
                    modifications='Derived from the local CC BY 3.0 horse-call. Filtered, repitched, layered, reverberated and encoded by tools/score-render.py. Stylised, not a distinct animal recording.')
    assets.append(item)
    print(name,len(data),lu,peak,flush=True)


save('trail','Song of the Valley, fingerpicked theme', arrange(TRAIL), -22, True)
save('ride','Reunion variation', arrange(RIDE, True), -21, True)
save('finale','Song of the Valley, resolving phrase', cadence(), -20, True)
save('rescue-win','Herd Rescue closing phrase', cadence(True), -21, True)
save('evening','Wind in the grass and cricket calls', evening(), -30)
save('bell','Bronze bell, A4', room(bell(69), 1.5, .37), -23)
save('echo','Felt striker and low plucked octave, A', room(bell(69, True), 1.45, .45), -23)
save('lasso','Sliding rope and opening knot', lasso(), -22)
save('gate','Latch, hinge and wooden stop', gate(), -22)
save('foal','Young horse answer', horse(), -20)
save('herd','Layered herd response', horse(True), -21)
if len(sys.argv)>1:
    Path(sys.argv[1]).write_text(json.dumps(assets, indent=2)+'\n')
