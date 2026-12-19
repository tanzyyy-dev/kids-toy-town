#!/usr/bin/env python3
"""音声ガイドを作る。セリフ・話し方・採用したシードは voices.json だけに書く。

  voice.py generate [id…]  Irodori-TTS で候補を .audio-work/voice/raw に作る（既にある候補は飛ばす）
  voice.py build           採用した候補を整えて、public/audio/voice に MP3 で書き出す

generate には irodori-tts-cli と参照音声、build には numpy と ffmpeg がいる。
参照音声は .audio-work/voice/reference.wav に置くか、環境変数 VOICE_REF で指定する。
"""
import json, os, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
WORK, OUT = ROOT / ".audio-work/voice", ROOT / "public/audio/voice"
conf = json.loads((ROOT / "scripts/audio/voices.json").read_text())
SR = 44100
raw = lambda id, seed: WORK / "raw" / f"{id.replace('/', '-')}-{seed}.wav"


def generate(only):
    ref = pathlib.Path(os.environ.get("VOICE_REF", WORK / "reference.wav"))
    if not ref.exists():
        sys.exit("参照音声がありません。VOICE_REF で指定してください")
    jobs = []
    for id, l in conf["lines"].items():
        if only and id not in only:
            continue
        style = conf["styles"][l["style"]]
        for seed in dict.fromkeys([*conf["seeds"], *([l["seed"]] if l["seed"] else [])]):
            if not raw(id, seed).exists():
                jobs.append({"text": style["tag"] + l["say"], "style_caption": style["caption"], "ref_wav": str(ref), "seed": seed, "output_wav": str(raw(id, seed))})
    if not jobs:
        return print("新しく作る候補はありません")
    (WORK / "raw").mkdir(parents=True, exist_ok=True)
    batch = WORK / "batch.jsonl"
    batch.write_text("".join(json.dumps(j, ensure_ascii=False) + "\n" for j in jobs))
    m = conf["model"]
    subprocess.run([os.environ.get("IRODORI_TTS_BIN", "irodori-tts-cli"), "--version", m["version"], "--quant", m["quant"], "--backend", m["backend"], "--batch-jsonl", str(batch), "--offline"], check=True)
    print(f"{len(jobs)}候補を作りました")


def build():
    import numpy as np
    db = lambda v: 20 * np.log10(max(v, 1e-9))

    def level(x):
        """声が出ているところだけの音量。間の長さに左右されない"""
        n = int(SR * 0.05)
        e = np.sqrt(np.convolve(x ** 2, np.ones(n) / n, "same"))
        return np.sqrt((e[e > e.max() * 0.1] ** 2).mean()), e

    total = 0
    for id, l in conf["lines"].items():
        pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", str(raw(id, l["seed"])), "-af", "highpass=f=90,lowpass=f=12000", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        x = np.frombuffer(pcm, np.float32).copy()
        # 前後の無音を切る。語尾と、最初の子音は残す
        _, e = level(x)
        on = np.where(e > e.max() * 10 ** (-40 / 20))[0]
        x = x[max(0, on[0] - int(0.03 * SR)):on[-1] + int(0.10 * SR)]
        # 音量をそろえる。とがった山だけを、やわらかく抑える
        x *= 10 ** (-16 / 20) / level(x)[0]
        over, knee, top = np.abs(x).max(), 0.5, 10 ** (-3 / 20)
        if over > knee:
            a = np.abs(x)
            x = np.where(a > knee, np.sign(x) * (knee + (top - knee) * np.tanh((a - knee) / (top - knee))), x)
        fi, fo = int(0.008 * SR), int(0.06 * SR)
        x[:fi] *= np.linspace(0, 1, fi)
        x[-fo:] *= np.linspace(1, 0, fo)
        path = OUT / f"{id}.mp3"
        path.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-map_metadata", "-1", "-metadata", "comment=AI-generated audio", "-c:a", "libmp3lame", "-b:a", "64k", str(path)],
                       input=x.astype(np.float32).tobytes(), check=True)
        total += path.stat().st_size
        print(f"{id:24} {len(x) / SR:4.2f}s peak {db(np.abs(x).max()):5.1f} level {db(level(x)[0]):5.1f} over {db(over):+5.1f}")
    print(f"{len(conf['lines'])}ファイル {total / 1024:.0f}KB")


{"generate": lambda: generate(sys.argv[2:]), "build": build}.get(sys.argv[1] if len(sys.argv) > 1 else "", lambda: sys.exit(__doc__))()
