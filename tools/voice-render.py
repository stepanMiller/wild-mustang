"""Re-render Wild Mustang dialogue from a local manifest, offline. See docs/VALLEY_VOICES.md."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess

import numpy as np
import onnxruntime as ort
from piper_tts import PiperVoice, SynthesisConfig
from piper_tts.config import PiperConfig

# SHA-256 for the ONNX file and the matching phoneme/configuration map.
HASHES = {
    "denis": (
        "15fab56e11a097858ee115545d0f697fc2a316c41a291a5362349fb870411b0a",
        "831c860dac0b5073eaa81610a0a638ec23d90a6cf8e5f871b4485c2cec3767c8",
    ),
    "dmitri": (
        "9ed9941bac7373f2ec1be36627e0e71a349a59ca5522d4363fd50701db05193a",
        "c3741c9c1558fc38e902fd80d39155c32a7d019d7d17e3a43eac66b7bd3fbe09",
    ),
}
# Voice, pitch ratio (varispeed), inference length, separation between sentences.
CAST = {
    "Ветер": ("dmitri", 0.90, 0.995, 0.25),
    "Алекс": ("dmitri", 1.045, 1.095, 0.235),
    "Капитан": ("dmitri", 0.805, 0.88, 0.285),
    "Рассказчик": ("denis", 0.935, 0.963, 0.315),
}
PACE = {
    "valley-trust": 1.045,
    "valley-finale": 1.04,
    "valley-again": 1.04,
    "rescue-watch": 0.985,
    "story-promise": 1.14,
    "story-offer": 1.14,
    "story-cine-3-5": 1.09,
    "story-mountain-home": 1.14,
}
GAPS = {
    "story-offer": 0.345,
    "story-mountain-home": 0.370,
    "story-promise": 0.350,
    "valley-finale": 0.335,
    "rescue-watch": 0.215,
}
SR = 22050
PCM = ["-f", "f32le", "-ar", "24000", "-ac", "1"]


def load_voice(folder, name, seed):
    model = folder / f"ru_RU-{name}-medium.onnx"
    config = model.with_suffix(".onnx.json")
    for file, expected in zip((model, config), HASHES[name]):
        if hashlib.sha256(file.read_bytes()).hexdigest() != expected:
            raise ValueError(f"Unexpected model version: {file}")
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 2
    opts.inter_op_num_threads = 1
    ort.set_seed(seed)
    return PiperVoice(
        session=ort.InferenceSession(
            str(model), sess_options=opts, providers=["CPUExecutionProvider"]
        ),
        config=PiperConfig.from_dict(json.loads(config.read_text(encoding="utf-8"))),
    )


def sentences(voice, text, seed):
    # Disambiguate Russian stress without changing any visible game text.
    text = (
        text.replace("другом берегу", "друго́м берегу́")
        .replace(" уже ", " уже́ ")
        .replace("Тихо-тихо…", "Тихо, тихо.")
    )
    for phones in voice.phonemize(text):
        # Remove a spurious internal start-of-sentence marker after 'теперь'.
        line = "".join(phones).replace("tʲipʲˈerɪ^", "tʲipʲˈerʲ")
        if seed == 2042:
            line = (
                line.replace("u ʌɡʌnkˈof", "ˈu ʌɡʌnʲkˈof")
                .replace("k ˈɪvʌm u", "k ˈivam u")
                .replace("mʲˈeɭkʌ", "mʲˈeɭɭkʌ")
            )
        if "^" in line or set(line) - set(voice.config.phoneme_id_map):
            raise ValueError(line)
        yield list(line)


def speak(voice, row, seed, model):
    key, text, actor = row["id"], row["text"], row["speaker"]
    _, ratio, length, gap = CAST[actor]
    if seed == 2042:
        length, gap = (1.04, 0.26) if actor == "Ветер" else (1.173, 0.30)
    elif seed == 304:
        length, gap = (1.08 if actor == "Ветер" else 1.215), 0.26
        if key == "story-willow-tracks":
            gap = 0.172
    elif seed == 836 and model == "denis":
        # The narrator's original recording session included six test readings.
        if actor == "Ветер":
            ratio, length, gap = 1.055, 1.055, 0.245
        elif actor == "Капитан":
            ratio, length, gap = 0.845, 0.875, 0.30
        if key == "rescue-watch":
            length = 1.02
    if key == "story-promise" or (seed == 836 and not (key == "rescue-watch" and model == "denis")):
        length = PACE.get(key, length)
    cfg = SynthesisConfig(length_scale=length, noise_scale=0.45, noise_w_scale=0.245)
    parts = []
    for phones in sentences(voice, text, seed):
        audio = voice.phoneme_ids_to_audio(voice.phonemes_to_ids(phones), cfg)
        peak = np.max(np.abs(audio))
        if not np.isfinite(peak) or peak < 0.01:
            raise ValueError(f"{key}: empty voice")
        audio = audio / peak
        # Preserve quiet consonants. Keep 40 ms on each side inside the desired gap.
        indices = np.flatnonzero(abs(audio) > 0.003)
        guard = round(0.04 * SR * ratio)
        audio = (
            np.pad(audio[indices[0] : indices[-1] + 1], (guard, guard))
            if indices[0] < guard
            else audio[indices[0] - guard : indices[-1] + guard]
        )
        n = round(0.009 * SR)
        ramp = np.linspace(0, 1, n)
        audio[:n] *= ramp
        audio[-n:] *= ramp[::-1]
        if parts:
            parts.append(np.zeros(round(SR * ratio * (GAPS.get(key, gap) - 0.08))))
        parts.append(audio)
    track = np.pad(np.concatenate(parts), (round(0.022 * SR), round(0.063 * SR)))
    rate = str(round(SR * ratio))
    return ffmpeg(
        track.astype("<f4").tobytes(),
        "-f",
        "f32le",
        "-ar",
        rate,
        "-ac",
        "1",
        "-i",
        "-",
        "-af",
        "highpass=f=73,aresample=24000:resampler=soxr:precision=24",
        *PCM,
        "-",
    )


def ffmpeg(data, *arguments):
    return subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *arguments],
        input=data,
        check=True,
        stdout=subprocess.PIPE,
    ).stdout


def measure(*arguments, data=None):
    result = subprocess.run(
        [
            "ffmpeg",
            "-hide_banner",
            *arguments,
            "-af",
            "loudnorm=I=-19:TP=-2:LRA=8:print_format=json",
            "-f",
            "null",
            "-",
        ],
        input=data,
        check=True,
        stderr=subprocess.PIPE,
    )
    stats = json.loads(re.search(r"{[^{}]+}", result.stderr.decode()).group(0))
    return float(stats["input_i"]), float(stats["input_tp"])


def master(data, output):
    # Measure after encoding too, to include MPEG gain loss and inter-sample peaks.
    loudness, peak = measure(*PCM, "-i", "-", data=data)
    gain = -18.60 - loudness
    for _ in range(4):
        ffmpeg(
            data,
            *PCM,
            "-i",
            "-",
            "-af",
            f"volume={gain}dB,alimiter=limit=0.735:attack=4:release=65:latency=1:level=0",
            "-codec:a",
            "libmp3lame",
            "-b:a",
            "80k",
            "-map_metadata",
            "-1",
            str(output),
        )
        loudness, peak = measure("-i", str(output))
        if abs(loudness + 19) <= 0.2 and peak <= -2:
            return loudness, peak
        gain += min(-19 - loudness, -2.05 - peak)
    raise ValueError(f"{output}: unexpected level {loudness}, {peak}")


# Extra takes use the same words with authoring-only pauses or stress signs.
# Each session advances the model's seeded noise stream in manifest order.
RETAKES = {
    "rescue-resume-escape": ("поляне.", "поляне!"),
    "valley-echo": ("он, у огоньков", "он! У огонько́в"),
    "valley-bells": ("Слышишь звон", "Слышишь, звон"),
    "valley-first": ("арке", "арке"),
    "valley-home": ("услышат", "услы́шат"),
    "story-storm-tracks": ("мелко", "ме́лко"),
    "story-open-2": ("камни и", "камни, и"),
    "story-willow-tracks": ("ведут к ивам", "ведут, к и́вам"),
    "story-open-3": ("Табун близко.", "Табу́н, близко."),
    "story-mountain-crest": ("табун.", "табун!"),
}
PICKUPS = {
    "valley-first": ("следующей", "сле́дующей"),
    "story-willow-tracks": ("ивам у", "и́вам. У"),
    "story-open-3": ("Табун близко. Иди", "Табу́н близко! Иди́"),
    "story-meet": ("Эй, ты", "Эй! Ты"),
    "story-promise": ("табун.", "табу́н!"),
}


def sessions(rows):
    for actor in ("Ветер", "Алекс", "Рассказчик"):
        group = [
            r
            for r in rows
            if r["speaker"] == actor or (actor == "Ветер" and r["speaker"] == "Капитан")
        ]
        if actor == "Рассказчик":
            tests = [
                r
                for r in rows
                if r["speaker"] in ("Ветер", "Капитан")
                and not r["id"].startswith(("rescue-resume-", "valley-"))
            ]
            group = tests + group
        yield CAST[actor][0], 836, group, {}
    for seed, tweaks in ((2042, RETAKES), (304, PICKUPS)):
        yield "dmitri", seed, [r for r in rows if r["id"] in tweaks], tweaks


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("models", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument(
        "--manifest", type=Path, default=Path("public/assets/audio/audio-manifest.json")
    )
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    assets = json.loads(args.manifest.read_text(encoding="utf-8"))["assets"]
    rows = [r for r in assets if re.fullmatch(r"(rescue|story|valley)-[a-z0-9-]+", r["id"])]
    if not rows:
        raise ValueError("The audio manifest contains no dialogue")
    for model, seed, group, tweaks in sessions(rows):
        voice = load_voice(args.models, model, seed)
        for row in group:
            key = row["id"]
            if key in tweaks:
                row = {**row, "text": row["text"].replace(*tweaks[key])}
            raw = speak(voice, row, seed, model)
            selected = 304 if key in PICKUPS else 2042 if key in RETAKES else 836
            if seed != selected or CAST[row["speaker"]][0] != model:
                continue
            path = args.output / f"{key}.mp3"
            lu, tp = master(raw, path)
            print(key, f"{len(raw) / 96000:.2f} s, {lu} LUFS, {tp} dBTP", flush=True)


if __name__ == "__main__":
    main()
