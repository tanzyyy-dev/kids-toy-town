#!/usr/bin/env python3
"""BGM候補のループ点を探す（numpy と ffmpeg を使用）。

区間の頭と、そこから L 秒あとの音が最も似ている (start, L) を選ぶ。
似ている場所どうしをクロスフェードすれば、拍も和音もずれずにつながる。
出力: .audio-work/loops.json
"""
import json, pathlib, subprocess
from concurrent.futures import ProcessPoolExecutor
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / ".audio-work/raw"
SR, HOP, WIN = 22050, 512, 2048
MIN_LEN = {"town": 56, "animal": 34, "parade": 28, "invasion": 30, "recovery": 52, "battle": 38, "metal": 38, "top": 34, "port": 52, "tako": 30, "portwork": 52, "portparade": 28, "sky": 52, "poppo": 30, "skywork": 52, "airshow": 28, "mountain": 52, "gorori": 30, "railwork": 52, "railparade": 28}


def features(path):
    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(pcm, np.float32)
    n = (len(x) - WIN) // HOP
    frames = np.lib.stride_tricks.sliding_window_view(x, WIN)[::HOP][:n] * np.hanning(WIN)
    mag = np.abs(np.fft.rfft(frames, axis=1))
    freqs = np.fft.rfftfreq(WIN, 1 / SR)
    band = (freqs > 55) & (freqs < 5000)
    notes = np.round(12 * np.log2(freqs[band] / 440) + 69).astype(int)
    f = np.stack([mag[:, band][:, notes == k].sum(1) for k in range(notes.min(), notes.max() + 1) if (notes == k).any()], 1)
    f = np.log1p(f)
    onset = np.maximum(0, np.diff(f, axis=0, prepend=f[:1])) * 2
    f = np.concatenate([f - f.mean(1, keepdims=True), onset], 1)
    return f, np.sqrt((frames ** 2).mean(1))


def search(path):
    _, name, seed = path.stem.split("-")
    f, rms = features(path)
    sec = SR / HOP
    w = int(3.0 * sec)
    loud = np.median(rms)
    best = (-1, 0, 0)
    for s in range(int(0.5 * sec), int(16 * sec), 4):
        a = f[s:s + w]
        an = np.linalg.norm(a)
        if rms[s:s + w].mean() < loud * 0.6:
            continue
        for e in range(s + int(MIN_LEN[name] * sec), len(f) - w - int(1.0 * sec), 2):
            b = f[e:e + w]
            if rms[e:e + w].mean() < loud * 0.6:
                continue
            c = float((a * b).sum() / (an * np.linalg.norm(b) + 1e-9))
            if c > best[0]:
                best = (c, s / sec, (e - s) / sec)
    return name, {"seed": int(seed), "score": round(best[0], 4), "start": round(best[1], 4), "length": round(best[2], 4)}


if __name__ == "__main__":
    result = {}
    with ProcessPoolExecutor(6) as pool:
        for name, found in pool.map(search, sorted(RAW.glob("bgm-*.wav"))):
            result.setdefault(name, []).append(found)
            print(name, found, flush=True)
    (ROOT / ".audio-work/loops.json").write_text(json.dumps(result, indent=2))
