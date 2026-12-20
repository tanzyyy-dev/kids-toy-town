import { COMMON_SFX, type SfxName } from './names';
import type { SoundSettings } from '../persistence/save';
import { BGM_LOOP } from './manifest';
import { VoiceGuide, type Speaker } from './voice';
import { VOICES, type VoiceId } from './voices';

/** 同じ音が重なってうるさくならないように、音ごとに間隔をあける（秒） */
const MIN_GAP: Partial<Record<SfxName, number>> = { horn: 0.16, tap: 0.04, topple: 0.2, cat: 0.5, dog: 0.45, siren: 3, engine: 0.4, hammer: 1.2, construction: 2, splash: 2, helicopter: 3, repair: 0.3, waves: 6, shiphorn: 0.5, shipengine: 2, winch: 1.5, container: 0.2, octopus: 0.5, splashdown: 0.18, gull: 2, seal: 1, dock: 1, train: 1.2, duck: 0.4, coin: 0.1, roar: 1, stomp: 0.2, tumble: 0.15, getup: 0.2, cheer: 1.5, fire: 1, bucket: 1.4, rescue: 0.2, buildstart: 1, takeoff: 2, landing: 1.5, propeller: 2, planetug: 2, bigbird: 0.6, flap: 0.25, chirp: 0.4, flyby: 1.5, blocksnap: 0.12, blockbuy: 0.15, firework: 0.4, zap: 0.11, beam: 0.28, jetwater: 0.45, boom: 0.11, bigboom: 1, shockwave: 0.6, charge: 1, finisher: 1, alert: 3, clang: 0.16, metalstep: 0.22, bonus: 1 };
const GAIN: Partial<Record<SfxName, number>> = { siren: 0.55, horn: 0.7, engine: 0.5, construction: 0.5, helicopter: 0.4, tap: 0.6, topple: 0.75, hammer: 0.6, splash: 0.5, roar: 0.7, cheer: 0.6, fire: 0.5, bucket: 0.5, takeoff: 0.55, landing: 0.5, propeller: 0.5, planetug: 0.4, bigbird: 0.7, flap: 0.55, flyby: 0.5, blocksnap: 0.75, blockbuy: 0.7, firework: 0.5, zap: 0.55, beam: 0.5, jetwater: 0.5, boom: 0.75, bigboom: 1, shockwave: 0.65, charge: 0.75, finisher: 0.9, alert: 0.75, clang: 0.55, metalstep: 0.7, bonus: 0.9 };
/** 音がこみ合っていても、かならず鳴らす見せ場の音 */
const MUST: ReadonlySet<SfxName> = new Set(['charge', 'finisher', 'bigboom', 'alert', 'bonus']);
const BGM_GAIN = 0.55;
/** 声のあいだの音楽の大きさ。下げるのは手早く、戻すのはゆっくり（秒）。続けて話すときに、上がり下がりさせない */
const DUCK = { to: 0.4, down: 0.07, hold: 0.25, up: 0.35 };
/** BGMのファイル名。manifest.ts にループ点がある */
export type Track = keyof typeof BGM_LOOP;

/**
 * 効果音とBGM。最初のタップまでは AudioContext を作らず、ファイルも読まない。
 * 読み込みや再生に失敗しても、ゲームは無音のまま続く。
 */
export class AudioEngine implements Speaker {
  private ctx: AudioContext | null = null;
  private se!: GainNode;
  private bgm!: GainNode;
  private voice!: GainNode;
  /** 声のあいだだけ音楽を下げる。つまみの音量とは別に持つので、どこで止めても元に戻せる */
  private duck!: GainNode;
  private talking: { id: VoiceId; end: () => void } | null = null;
  private map: string | null = null;
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private ready = new Map<string, AudioBuffer>();
  private last = new Map<string, number>();
  /** null は、音楽を止める（休憩中と、マップの移動中） */
  private track: Track | null = null;
  /** いまのマップだけで使う音 */
  private extra: readonly SfxName[] = [];
  private sources = new Set<AudioBufferSourceNode>();
  private playing: { track: Track; gain: GainNode; src: AudioBufferSourceNode } | null = null;
  private settings: SoundSettings = { muted: false, bgm: 0.6, se: 0.8, voice: 0.9 };
  private pending: [SfxName, number, number][] = [];
  private active = 0;

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume(); return; }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      const ctx = (this.ctx = new Ctor());
      // 重なっても音が割れないように、最後に軽くまとめる
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -12; limiter.ratio.value = 8; limiter.connect(ctx.destination);
      this.se = ctx.createGain(); this.se.connect(limiter);
      this.duck = ctx.createGain(); this.duck.connect(limiter);
      this.bgm = ctx.createGain(); this.bgm.connect(this.duck);
      this.voice = ctx.createGain(); this.voice.connect(limiter);
      this.applyVolume(0);
      void ctx.resume();
    } catch { this.ctx = null; return; }
    for (const n of [...COMMON_SFX, ...this.extra]) void this.load(`se/${n}`);
    this.loadVoices();
    void this.startBgm();
  }

  get unlocked() { return !!this.ctx; }

  private load(name: string): Promise<AudioBuffer | null> {
    let p = this.buffers.get(name);
    if (!p) {
      p = (async () => {
        try {
          const res = await fetch(`${import.meta.env.BASE_URL}audio/${name}.mp3`);
          if (!res.ok) return null;
          const buf = await this.ctx!.decodeAudioData(await res.arrayBuffer());
          this.ready.set(name, buf);
          // 読み込み中に押された最初の1音を、遅れすぎない範囲で鳴らす
          const i = this.pending.findIndex(([n]) => `se/${n}` === name);
          if (i >= 0) { const [n, r, v] = this.pending.splice(i, 1)[0]!; this.play(n, r, v); }
          return buf;
        } catch { return null; }
      })();
      this.buffers.set(name, p);
    }
    return p;
  }

  play(name: SfxName, rate = 1, volume = 1) {
    const ctx = this.ctx;
    if (!ctx || this.settings.muted || document.hidden) return;
    const buf = this.ready.get(`se/${name}`);
    if (!buf) { if (this.pending.length < 2) this.pending.push([name, rate, volume]); return; }
    const now = ctx.currentTime;
    if (now - (this.last.get(name) ?? -9) < (MIN_GAP[name] ?? 0.06) || (this.active > 10 && !MUST.has(name))) return;
    this.last.set(name, now);
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf;
    src.playbackRate.value = rate * (0.97 + Math.random() * 0.06);
    g.gain.value = volume * (GAIN[name] ?? 0.8);
    src.connect(g).connect(this.se);
    this.active++; this.sources.add(src);
    src.onended = () => { this.active--; this.sources.delete(src); src.disconnect(); g.disconnect(); };
    src.start();
  }

  setTrack(track: Track | null) {
    if (this.track === track) return;
    this.track = track;
    if (!track) { this.fadeOut(); return; }
    if (this.ctx) void this.startBgm();
  }
  /** マップに入る。そのマップだけの音を読む */
  enter(names: readonly SfxName[], map: string | null = null) {
    this.extra = names; this.map = map;
    for (const k of [...this.buffers.keys()]) if (k.startsWith('bgm/') && k !== `bgm/${this.track}`) this.drop(k);
    if (this.ctx) for (const n of names) void this.load(`se/${n}`);
    this.loadVoices();
  }
  /** 遊んでいるとちゅうで要るようになった音を、足して読む */
  more(names: readonly SfxName[]) {
    this.extra = [...new Set([...this.extra, ...names])];
    if (this.ctx) for (const n of names) void this.load(`se/${n}`);
  }
  /** 声は、使うときに1つずつ読む。このマップだけの声（3〜4個）は、すぐに出せるように先に読む */
  private loadVoices() { if (this.ctx && this.map && this.canSpeak) for (const v of VOICES) if (v.startsWith(`${this.map}/`)) void this.load(`voice/${v}`); }
  /** マップを出る。鳴っている音を止め、そのマップだけの音と曲を手放す */
  leave() {
    this.pending = []; this.hush();
    for (const s of this.sources) { try { s.stop(); } catch { /* もう止まっている */ } }
    this.setTrack(null);
    for (const n of this.extra) this.drop(`se/${n}`);
    for (const k of [...this.buffers.keys()]) if (k.startsWith('bgm/') || (k.startsWith('voice/') && !k.startsWith('voice/common/'))) this.drop(k);
    this.extra = []; this.map = null;
  }
  private drop(key: string) { this.buffers.delete(key); this.ready.delete(key); }
  /** 動作確認用：読みこみ済みの音と、いまの曲 */
  get status() { return { track: this.track, playing: this.playing?.track ?? null, loaded: [...this.ready.keys()], active: this.active, voice: this.talking?.id ?? null, duck: this.ctx ? this.duck.gain.value : 1 }; }

  // ───────── 音声ガイド。順番は VoiceGuide が決める ─────────

  get canSpeak() { return !!this.ctx && !this.settings.muted && this.settings.voice > 0 && !document.hidden; }
  speak(id: VoiceId, start: () => boolean, done: () => void) {
    this.hush();
    const ctx = this.ctx;
    if (!ctx) { done(); return; }
    void this.load(`voice/${id}`).then((buf) => {
      // 読めなければ、何もなかったことにして次へ。あとでもう一度読めるように、失敗は覚えない
      if (!buf) this.drop(`voice/${id}`);
      if (!buf || !start()) { done(); return; }
      const src = ctx.createBufferSource(), g = ctx.createGain();
      let timer = 0;
      const end = () => {
        if (this.talking !== me) return;
        this.talking = null; clearTimeout(timer); src.onended = null;
        const t = ctx.currentTime;
        g.gain.setTargetAtTime(0, t, 0.02); src.stop(t + 0.1);
        this.setDuck(1, t + DUCK.hold, DUCK.up);
      }, me = { id, end };
      this.talking = me;
      src.buffer = buf; src.connect(g).connect(this.voice);
      src.onended = () => { end(); done(); };
      // 端末の都合で終わりの知らせが来なくても、音楽を下げたままにしない
      timer = window.setTimeout(() => { if (this.talking === me) { end(); done(); } }, buf.duration * 1000 + 1500);
      this.setDuck(DUCK.to, ctx.currentTime, DUCK.down);
      src.start();
    });
  }
  hush() { this.talking?.end(); }
  private setDuck(to: number, at: number, sec: number) {
    const p = this.duck.gain, now = p.value;
    p.cancelScheduledValues(0); p.setValueAtTime(now, this.ctx!.currentTime); p.setTargetAtTime(to, at, sec);
  }

  private async startBgm() {
    const ctx = this.ctx, track = this.track;
    if (!ctx || !track || this.playing?.track === track) return;
    const buf = await this.load(`bgm/${track}`);
    if (this.track !== track || !buf || this.playing?.track === track) return;
    const t = ctx.currentTime;
    this.fadeOut();
    const gain = ctx.createGain(), src = ctx.createBufferSource();
    const loop = BGM_LOOP[track];
    src.buffer = buf;
    // 素材は「1周 + 余白」で書き出してあるので、どこで折り返しても継ぎ目が出ない
    src.loop = true; src.loopStart = loop.start; src.loopEnd = loop.start + loop.length;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(BGM_GAIN, t + 1.6);
    src.connect(gain).connect(this.bgm);
    src.start(0, loop.start);
    this.playing = { track, gain, src };
  }
  private fadeOut() {
    const old = this.playing;
    if (!old || !this.ctx) return;
    const t = this.ctx.currentTime;
    old.gain.gain.cancelScheduledValues(t);
    old.gain.gain.setValueAtTime(old.gain.gain.value, t);
    old.gain.gain.linearRampToValueAtTime(0, t + 1.4);
    old.src.stop(t + 1.5);
    old.src.onended = () => { old.src.disconnect(); old.gain.disconnect(); };
    this.playing = null;
  }

  apply(s: SoundSettings) { this.settings = s; this.applyVolume(0.08); }
  private applyVolume(ramp: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, { muted, bgm, se, voice } = this.settings;
    for (const [node, v] of [[this.bgm, bgm], [this.se, se], [this.voice, voice]] as const) {
      node.gain.cancelScheduledValues(t);
      node.gain.setTargetAtTime(muted ? 0 : v * v, t, ramp || 0.001);
    }
  }

  setHidden(hidden: boolean) {
    if (!this.ctx) return;
    if (hidden) void this.ctx.suspend(); else void this.ctx.resume();
  }
}
export const audio = new AudioEngine();
export const voice = new VoiceGuide(audio);
