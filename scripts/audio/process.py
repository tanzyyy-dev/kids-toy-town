#!/usr/bin/env python3
"""採用した候補を整えて public/audio に書き出す（numpy と ffmpeg を使用）。

SE : モノラル化 → 無音を切る → 音量をそろえる（ピーク上限 -3dBFS）→ MP3 64kbps
BGM: ループ点の前後をクロスフェードして1周ぶんに畳む → 前後に余白 → MP3 96kbps
"""
import json, pathlib, subprocess
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW, OUT = ROOT / ".audio-work/raw", ROOT / "public/audio"
picks = json.loads((ROOT / "scripts/audio/picks.json").read_text())
loops = json.loads((ROOT / ".audio-work/loops.json").read_text())
SR = 44100
PAD = 0.25


def load(path, ch, af="anull"):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-af", af, "-ac", str(ch), "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, ch).copy()


def save(x, path, rate):
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", str(x.shape[1]), "-i", "-", "-map_metadata", "-1",
                    "-metadata", "comment=AI-generated audio", "-c:a", "libmp3lame", "-b:a", rate, str(path)], input=x.astype(np.float32).tobytes(), check=True)


def envelope(x, ms):
    n = int(SR * ms / 1000)
    return np.sqrt(np.convolve((x ** 2).mean(1), np.ones(n) / n, "same"))


db = lambda v: 20 * np.log10(max(v, 1e-9))
for name, p in picks["se"].items():
    # 高すぎる成分をやわらげて、耳に刺さらないようにする
    x = load(RAW / f"se-{name}-{p['seed']}.wav", 1, f"highpass=f=70,lowpass=f={p.get('lowpass', 9000)}")
    env = envelope(x, 12)
    on = np.where(env > env.max() * 10 ** (-38 / 20))[0]
    x = x[max(0, on[0] - int(0.012 * SR)):on[-1] + int(0.05 * SR)]
    if "max" in p:
        x = x[:int(p["max"] * SR)]
    if "drive" in p:
        # 低すぎてスマートフォンで聞こえない音に、倍音を足す
        x = np.tanh(x / np.abs(x).max() * p["drive"])
    fi, fo = int(0.006 * SR), min(len(x) // 3, int(p.get("fade", 0.08) * SR))
    x[:fi] *= np.linspace(0, 1, fi)[:, None]
    x[-fo:] *= (np.cos(np.linspace(0, np.pi, fo)) * 0.5 + 0.5)[:, None]
    gain = min(10 ** (p["level"] / 20) / envelope(x, 60).max(), 10 ** (-3 / 20) / np.abs(x).max())
    x *= gain
    save(x, OUT / f"se/{name}.mp3", "64k")
    print(f"se/{name}: {len(x)/SR:.2f}s peak {db(np.abs(x).max()):.1f} level {db(envelope(x, 60).max()):.1f} gain {db(gain):+.1f}dB")

manifest = {}
for name, p in picks["bgm"].items():
    lp = next(c for c in loops[name] if c["seed"] == p["seed"])
    x = load(RAW / f"bgm-{name}-{p['seed']}.wav", 2)
    s, n, xf = int(lp["start"] * SR), int(lp["length"] * SR), int(0.35 * SR)
    loop = x[s:s + n].copy()
    t = np.linspace(0, np.pi / 2, xf)[:, None]
    loop[:xf] = loop[:xf] * np.sin(t) + x[s + n:s + n + xf] * np.cos(t)
    loop *= 10 ** (-20 / 20) / np.sqrt((loop ** 2).mean())
    peak = np.abs(loop).max()
    if peak > 0.7:
        loop = np.tanh(loop / 0.7) * 0.7
    pad = int(PAD * SR)
    seam = np.abs(loop[0] - loop[-1]).max()
    save(np.concatenate([loop[-pad:], loop, loop[:pad + int(0.15 * SR)]]), OUT / f"bgm/{name}.mp3", "96k")
    manifest[name] = {"start": PAD, "length": round(n / SR, 4)}
    print(f"bgm/{name}: loop {n/SR:.2f}s peak {db(peak):.1f} seam {seam:.4f}")

(ROOT / "src/audio/manifest.ts").write_text(
    "/** scripts/audio/process.py が書き出す。手で編集しない。 */\nexport const BGM_LOOP = {\n"
    + "".join(f"  {k}: {{ start: {v['start']}, length: {v['length']} }},\n" for k, v in manifest.items()) + "} as const;\n")
