"""Reproduce the local Russian voice pack using pinned TeraTTSv2 graphs and FFmpeg."""

import argparse
import hashlib
import json
import math
from pathlib import Path
import re
import subprocess
import unicodedata

import numpy as np
import onnxruntime as ort

# Voice authoring needs only verified local files, never usage reporting.
ort.disable_telemetry_events()

SOURCE_RATE = 44100
MASTER_RATE = 24000
PCM = ["-f", "f32le", "-ac", "1", "-ar", str(MASTER_RATE)]
REVISION = "4c3bf2eb99c148cb657af10bd3bf717befb714c8"
HASHES = {
    "unicode_indexer.json": "c1ed0c0804b836bd0e38170ae7b5b00647d818c5f659fcf21fa0feea950aa04d",
    "styles/ru_f1/style_dp.npy": "189e1eabfccf8f0f76a6b10d84ba0fdde18de2ecc2c2e16e3a790f961db95382",
    "styles/ru_f1/style_ttl.npy": "489cb6d10f3e2528d7ac4b3e4d8b01ca54d44b98d193dd26684b16c3a24bd9a7",
    "styles/ru_f2/style_dp.npy": "48c10c8c3e6f9016e4ff625425450b99772a9246ffed6b062d236f23863b27d1",
    "styles/ru_f2/style_ttl.npy": "4947fa632443f8ad8343399ac258f67f1e85e9594cf5d42ef7e18d6f6fa3e763",
    "styles/ru_m1/style_dp.npy": "0bbdbe5044f5682152b1fe399f7681424870e03023e857b9706863a6d73bf9e9",
    "styles/ru_m1/style_ttl.npy": "0a49356abab63262e3183518eacadd9e073681f87b8bfd86f7b5aed0317fbd0c",
    "styles/ru_m5/style_dp.npy": "79741747bb75e0dac2357c089bc923926c4a34fe46b5ce9f85376b14b8e59bf9",
    "styles/ru_m5/style_ttl.npy": "6eccc64350dcc23a8e790eebd7abbec24b0055e6451d975deffa899885e26e99",
    "models/duration_predictor.onnx": "15248b4751493fe48543f01164cd9b74d103b4483c63367a01c344442ebf03d8",
    "models/sampler_distilled_cfg3_8step.onnx": "921a050f19794bf97234ca8ffc0298559eaca466d9f7f3b72ec41dfefb37acc6",
    "models/text_encoder.onnx": "d59b7911fe9e465988f26bedbf7c34ef9b2c5588d9b0da5f86d41340a3324a12",
    "models/vocoder.onnx": "d4e4cf9a9b9de8cca28f309c4cb7735327322b5a764ba61dfc3706c3c7942c07",
}


def sha256(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


class Studio:
    """Local ONNX inference only. No network, remote code or generated user content."""

    def __init__(self, models):
        for name, expected in HASHES.items():
            if sha256(models / name) != expected:
                raise ValueError(f"{name} does not match TeraSpace/TeraTTSv2 at {REVISION}")
        self.table = json.loads((models / "unicode_indexer.json").read_text())
        self.voices = {
            name: {tag: np.load(models / "styles" / name / (tag + ".npy"), allow_pickle=False)
                   for tag in ("style_ttl", "style_dp")}
            for name in ("ru_m5", "ru_m1", "ru_f1", "ru_f2")
        }
        options = ort.SessionOptions()
        options.intra_op_num_threads = 3
        options.inter_op_num_threads = 1
        options.add_session_config_entry("session.intra_op.allow_spinning", "0")
        self.networks = {
            name: ort.InferenceSession(
                str(models / "models" / (name + ".onnx")), options, providers=["CPUExecutionProvider"]
            )
            for name in ("text_encoder", "duration_predictor", "sampler_distilled_cfg3_8step", "vocoder")
        }

    def encode(self, text):
        ids = np.array([[self.table[ord(c)] for c in text]], dtype=np.int64)
        if ids.min() < 0:
            raise ValueError(f"Unknown symbol in {text}")
        return {"text_ids": ids, "text_mask": np.ones((1, 1, len(text)), dtype=np.float32)}

    def speak(self, take):
        # TeraTTSv2 expects decomposed characters and explicit + before stressed vowels.
        p = unicodedata.normalize("NFKD", "<ru>" + take["prompt"] + "</ru>")
        style = self.voices[take["style"]]
        dp = dict(self.encode(p.replace("+", "")), style_dp=style["style_dp"])
        seconds = float(self.networks["duration_predictor"].run(None, dp)[0].item())
        samples = SOURCE_RATE * seconds * take["durationScale"] / 1.05
        if not (SOURCE_RATE * .42 < samples < SOURCE_RATE * 12):
            raise ValueError(f"Review duration prediction for {p}")
        frames = math.ceil(samples / 3072)
        enc = dict(self.encode(p), style_ttl=style["style_ttl"])
        noise = np.random.default_rng(take["seed"]).standard_normal((1, 144, frames))
        inputs = {
            "initial_latent": noise.astype(np.float32),
            "guidance": np.array([3], dtype=np.float32),
            "latent_mask": np.ones((1, 1, frames), dtype=np.float32),
            "text_emb": self.networks["text_encoder"].run(None, enc)[0],
            "style_ttl": style["style_ttl"],
            "text_mask": enc["text_mask"],
        }
        sample = self.networks["sampler_distilled_cfg3_8step"].run(None, inputs)[0]
        wave = self.networks["vocoder"].run(None, {"latent": sample})[0][0, :round(samples)]
        if not np.isfinite(wave).all() or np.max(np.abs(wave)) < .01:
            raise ValueError(f"Invalid waveform for {p}")
        return wave


def ffmpeg(*args, data=None, report=False):
    result = subprocess.run(
        ["ffmpeg", "-nostdin", "-hide_banner", "-y", "-loglevel", "info" if report else "error",
         "-filter_threads", "1", *args],
        input=data, capture_output=True, check=True,
    )
    if report:
        msg = re.search(rb"\{[^{}]*\"input_i\"[^{}]*\}", result.stderr)
        stats = json.loads(msg.group(0))
        return float(stats["input_i"]), float(stats["input_tp"])
    return result.stdout


def measure(*args, data=None):
    return ffmpeg(*args, "-af", "loudnorm=I=-19:LRA=9:TP=-2:print_format=json",
                  "-f", "null", "-", data=data, report=True)


def finish(wave, take, target):
    # Keep speech in float through gain matching. Some raw styles peak above unity.
    wave = wave.astype("<f4") / max(1., float(np.max(np.abs(wave))) * 1.02)
    wave[:220] *= np.linspace(0, 1, 220)
    wave[-485:] *= np.linspace(1, 0, 485)
    wave = np.pad(wave, (882, 2205))
    raw = ffmpeg(
        "-f", "f32le", "-ar", str(round(SOURCE_RATE * take["rate"])), "-ac", "1", "-i", "-",
        "-af", "highpass=f=66,aresample=24000:resampler=soxr:precision=28", *PCM, "-",
        data=wave.tobytes(),
    )
    level, _ = measure(*PCM, "-i", "-", data=raw)
    gain = -18.58 - level
    for _ in range(5):
        ffmpeg(
            *PCM, "-i", "-", "-af",
            f"volume={gain}dB,alimiter=limit=0.705:attack=4:release=65:latency=1:level=0",
            "-c:a", "libmp3lame", "-b:a", "96k", "-map_metadata", "-1", str(target), data=raw,
        )
        lu, tp = measure("-i", str(target))
        if abs(lu + 19) <= .21 and tp <= -2:
            break
        gain += min(-19 - lu, -2.1 - tp)
    else:
        raise ValueError(f"{target}: levels {lu} LUFS, {tp} dBTP require a manual remix")
    x = np.frombuffer(ffmpeg("-i", str(target), *PCM, "-"), dtype="<f4")
    return dict(
        bytes=target.stat().st_size, sha256=sha256(target), durationSeconds=round(len(x) / MASTER_RATE, 6),
        decodedPCMpeak=round(float(np.max(np.abs(x))), 6), decodedPCMrms=round(float(np.sqrt(np.mean(x*x))), 6),
        integratedLUFS=lu, truePeakDBTP=tp, codec="mp3", sampleRate=MASTER_RATE, channels=1, bitrate=96000,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("models", type=Path)
    parser.add_argument("output", type=Path, help="Audio review folder, outside the game")
    parser.add_argument("--manifest", type=Path, default=Path("public/assets/audio/audio-manifest.json"))
    parser.add_argument("--ids", nargs="+", help="Render selected cues only")
    args = parser.parse_args()
    manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
    rows = {r["id"]: r for r in manifest["assets"] if r["kind"] == "voice"}
    folder = args.output / "voice"
    folder.mkdir(parents=True, exist_ok=True)
    tts = Studio(args.models)
    for cue in args.ids or rows:
        row = rows[cue]
        if not re.fullmatch(r"[a-z0-9-]+", cue):
            raise ValueError(cue)
        take = row["take"]
        if take["style"] in ("ray", "lev", "mira"):
            if take["style"] == "mira":
                left, right, mix = "ru_f1", "ru_f2", float(take["blendF1"])
            else:
                left, right, mix = "ru_m5", "ru_m1", float(take["blendM5"])
            tts.voices[take["style"]] = {
                k: mix * tts.voices[left][k] + (1 - mix) * tts.voices[right][k]
                for k in ("style_ttl", "style_dp")
            }
        audio = tts.speak(take)
        path = folder / (cue + ".mp3")
        row.update(finish(audio, take, path))
        print(cue, row["durationSeconds"], row["integratedLUFS"], row["truePeakDBTP"], flush=True)
    manifest["totalBytes"] = sum(row["bytes"] for row in manifest["assets"])
    review = args.output / "audio-manifest.json"
    review.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
