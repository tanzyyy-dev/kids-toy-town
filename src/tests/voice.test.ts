import { existsSync, readdirSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import lines from '../../scripts/audio/voices.json';
import { AudioEngine } from '../audio/engine';
import { TownVoice } from '../audio/townVoice';
import { VoiceGuide, type Speaker } from '../audio/voice';
import { VOICES, type VoiceId } from '../audio/voices';
import { MAPS } from '../game/maps';
import type { Phase } from '../game/core/phase';
import { defaultSave, parseSave } from '../persistence/save';
import { kid, newGame, noon, step, until, type Game } from './play';

/** 鳴らすふりをする。読みこみは手で終わらせられる */
class FakeSpeaker implements Speaker {
  canSpeak = true; slow = false; broken = false;
  log: VoiceId[] = []; hushed = 0;
  private open: { start: () => boolean; done: () => void; on: boolean } | null = null;
  speak(id: VoiceId, start: () => boolean, done: () => void) {
    const me = this.open = { start: () => { const ok = start(); if (ok) this.log.push(id); return ok; }, done, on: false };
    if (this.broken) { done(); return; }
    if (!this.slow) this.loaded(me);
  }
  loaded(me = this.open) { if (!me) return; if (me.start()) me.on = true; else me.done(); }
  finish() { const o = this.open; this.open = null; o?.done(); }
  hush() { this.hushed++; this.open = null; }
}
function setup() {
  const out = new FakeSpeaker(), clock = { t: 100 }, v = new VoiceGuide(out, () => clock.t);
  v.enter('town');
  return { out, v, wait: (s: number) => { clock.t += s; }, end: (s = 2) => { clock.t += s; out.finish(); } };
}

describe('声の順番', () => {
  it('高い優先度は割りこみ、同じ優先度は待ち、低いものは重ねない', () => {
    const { out, v, end } = setup();
    expect(v.say('common/thanks')).toBe(true);
    expect(v.say('common/built')).toBe(true);
    expect(out.log).toEqual(['common/thanks', 'common/built']); expect(out.hushed).toBe(1);
    expect(v.say('common/cars')).toBe(true); expect(v.say('common/coin')).toBe(false);
    expect(v.say('kotokoto/boss')).toBe(true);
    expect(out.log.at(-1)).toBe('kotokoto/boss'); expect(v.queue).toEqual([]);
    expect(v.say('common/return')).toBe(true); expect(v.say('common/job')).toBe(true);
    expect(v.now!.id).toBe('kotokoto/boss');
    end(); expect(v.now!.id).toBe('common/return');
    end(); expect(v.now!.id).toBe('common/job');
    end(); expect(v.now).toBeNull();
  });
  it('同じ声を、続けて鳴らさない', () => {
    const { out, v, end, wait } = setup();
    v.say('common/built'); expect(v.say('common/built')).toBe(false); end();
    expect(v.say('common/built')).toBe(false); wait(10); expect(v.say('common/built')).toBe(true);
    expect(out.log).toHaveLength(2);
  });
  it('低い優先度は、間をあける。長く遊ぶほど、減っていく', () => {
    const { out, v, wait } = setup(), ids = ['common/thanks', 'common/fixed', 'common/yatta', 'common/coin'] as const;
    for (let i = 0; i < 600; i++) { if (v.say(ids[i % 4]!)) out.finish(); wait(1); }
    expect(out.log.length).toBeGreaterThan(8); expect(out.log.length).toBeLessThan(16);
  });
  it('待っているあいだに古くなった声と、状況に合わなくなった声は捨てる', () => {
    const { out, v, end } = setup();
    let ok = true;
    v.say('common/end'); v.say('common/built'); end(6); expect(v.now).toBeNull();
    v.say('common/rebuild'); v.say('common/guide-rescue', { still: () => ok }); ok = false; end(1); expect(v.now).toBeNull();
    expect(out.log).toEqual(['common/end', 'common/rebuild']);
    out.slow = true; v.say('common/ready'); end(0); // 読みこみに失敗
    v.say('common/battle-start'); const late = out['open']; v.enter('top'); out.loaded(late);
    expect(out.log).toEqual(['common/end', 'common/rebuild']); expect(v.now).toBeNull();
  });
  it('場面を出ると止まり、休憩中は休憩のあいさつだけになる', () => {
    const { out, v, end } = setup();
    v.say('common/built'); v.say('common/cars');
    v.enter('rest'); expect(v.now).toBeNull(); expect(v.queue).toEqual([]); expect(out.hushed).toBe(1);
    expect(v.say('common/job')).toBe(false); expect(v.say('yama/boss')).toBe(false);
    expect(v.say('common/rest')).toBe(true); expect(v.say('common/later')).toBe(true); end(); end();
    expect(out.log).toEqual(['common/built', 'common/rest', 'common/later']);
    v.enter(null); expect(v.say('common/built')).toBe(false);
    expect(v.say('common/thanks', { any: true })).toBe(true);
  });
  it('消音中は鳴らず、あとからまとめて鳴ることもない。読めなくても、次へ進む', () => {
    const { out, v } = setup();
    out.canSpeak = false;
    for (const id of VOICES) expect(v.say(id)).toBe(false);
    out.canSpeak = true; expect(v.queue).toEqual([]); expect(v.now).toBeNull();
    out.broken = true; v.say('common/built'); expect(v.now).toBeNull();
    out.broken = false; expect(v.say('common/built')).toBe(true);
  });
  it('開いたばかりの画面では、触るまで黙っている。カードを押したら、出発の声だけ', () => {
    vi.useFakeTimers();
    const { out, v } = setup();
    v.enter('top'); v.greet(['common/welcome', 'common/ask']); expect(out.log).toEqual([]);
    v.touched(); v.enter('town'); v.say('common/go'); vi.advanceTimersByTime(1000); expect(out.log).toEqual(['common/go']);
    v.enter('top'); v.greet(['common/ask']); v.touched(); v.touched(); vi.advanceTimersByTime(1000); expect(out.log).toEqual(['common/go', 'common/ask']);
    vi.useRealTimers();
  });
});

/** 街の出来事から頼まれた声を、すべて書きとめる */
function listen(g: Game) {
  const asked: VoiceId[] = [], clock = { t: 0 };
  const t = new TownVoice(g.sim, MAPS[g.store.getState().save.mapId]!.voice, (id) => { asked.push(id); return true; }, () => {}, () => clock.t);
  t.opened(); g.sim.on((e) => t.event(e));
  return { asked, look: () => { clock.t += 1 / 15; t.look(false); }, count: (id: VoiceId) => asked.filter((x) => x === id).length };
}
describe('街の出来事と声', () => {
  beforeEach(noon);
  const go = (g: Game, phase: Phase, max: number, each: () => void) => { const k = kid(g, 1); until(g, (s) => s.phase === phase, max, () => { k(); each(); }); };

  it('初回の襲来から、助ける・直す・建てるまでを、1回ずつ案内する', () => {
    const g = newGame(1), l = listen(g);
    go(g, 'BOSS_INVASION', 30, l.look); expect(l.asked).toEqual(['kotokoto/boss']);
    until(g, (s) => s.phase === 'DEVASTATED', 60, l.look);
    expect(l.asked.slice(0, 3)).toEqual(['kotokoto/boss', 'common/trouble', 'common/rebuild']);
    const k = kid(g, 2); until(g, () => l.asked.includes('common/cars'), 240, () => { k(); l.look(); });
    const guides = l.asked.filter((x) => x.startsWith('common/guide-'));
    expect(guides.slice(0, 3)).toEqual(['common/guide-rescue', 'common/guide-repair', 'common/guide-build']);
    for (const id of ['common/thanks', 'common/built', 'common/cars'] as const) expect(l.count(id), id).toBeGreaterThan(0);
    expect(l.count('common/cars')).toBe(1);
  });
  it('触らないときの案内は、2回まで', () => {
    const g = newGame(2); g.sim.debugPhase('DEVASTATED');
    const l = listen(g); g.sim.goal();
    // だれも直さないように、街は止めたままにする
    for (let i = 0; i < 15 * 300; i++) { g.sim.idle = i / 15; l.look(); }
    expect(l.count('common/guide-rescue')).toBe(2);
  });
  for (const [id, seed] of [['kotokoto', 3], ['minato', 3], ['sora', 3], ['yama', 3]] as const) it(`${id}：再戦・勝利・パレード・平和と、休憩の前後`, () => {
    const g = newGame(seed, undefined, id), own = MAPS[id]!.voice;
    g.sim.debugPhase('PEACEFUL');
    for (const f of g.sim.facilities.list) g.sim.debugLevel(f.def.id, f.def.levels.length);
    const l = listen(g);
    g.sim.debugPhase('BOSS_READY'); go(g, 'PEACEFUL', 400, l.look);
    const order = l.asked.filter((x) => ['common/ready', 'common/battle-start', 'common/battle-win', own.parade ?? 'common/parade', own.peace ?? 'common/peace'].includes(x));
    expect(order).toEqual(['common/ready', 'common/battle-start', 'common/battle-win', own.parade ?? 'common/parade', own.peace ?? 'common/peace']);
    g.store.getState().mutate((s) => ({ ...s, session: { ...s.session!, startedAt: 1, endsAt: 2 } }));
    const n = l.asked.length; step(g, 1); expect(l.asked.slice(n)).toEqual(['common/end', own.boss]);
    for (const v of l.asked) expect(v.startsWith('common/') || v.startsWith(`${id}/`), v).toBe(true);
  });
  it('滑走路・線路・ロープウェイが直ると、その声が1回だけ出る', () => {
    for (const [id, want] of [['sora', ['sora/reopen']], ['yama', ['yama/reopen', 'yama/ropeway']]] as const) {
      const g = newGame(1, undefined, id); g.sim.debugPhase('DEVASTATED');
      const l = listen(g), k = kid(g, 1, { build: false });
      until(g, () => want.every((w) => l.asked.includes(w)), 600, () => { k(); l.look(); });
      for (const w of want) expect(l.count(w), w).toBe(1);
    }
  });
  it('途中から続けるときは、することを思い出させる', () => {
    const g = newGame(4); until(g, (s) => s.stats.rescued > 0 && s.stats.repaired > 0, 240, kid(g, 1));
    g.sim.suspend(); g.reload(); expect(listen(g).asked).toEqual(['common/again']);
  });
});

describe('音楽を下げる', () => {
  /** 最後に決めた大きさだけを覚える、うその音の部品 */
  const param = () => ({ value: 1, cancelScheduledValues() {}, setValueAtTime(v: number) { this.value = v; }, linearRampToValueAtTime(v: number) { this.value = v; }, setTargetAtTime(v: number) { this.value = v; } });
  const node = () => ({ gain: param(), threshold: param(), ratio: param(), playbackRate: param(), connect(x: unknown) { return x; }, disconnect() {}, start() {}, stop() {}, onended: null as null | (() => void) });
  const made: ReturnType<typeof node>[] = [];
  let fail = false;
  beforeEach(() => {
    vi.useFakeTimers(); made.length = 0; fail = false;
    class Ctx { currentTime = 0; state = 'running'; destination = node(); createGain = node; createDynamicsCompressor = node; resume = async () => {}; suspend = async () => {}; createBufferSource = () => { const n = node(); made.push(n); return n; }; decodeAudioData = async () => ({ duration: 2 }); }
    vi.stubGlobal('window', { AudioContext: Ctx, setTimeout }); vi.stubGlobal('document', { hidden: false });
    vi.stubGlobal('fetch', async () => { if (fail) throw new Error('offline'); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  const engine = async () => { const a = new AudioEngine(); a.unlock(); await vi.advanceTimersByTimeAsync(10); return { a, v: new VoiceGuide(a, () => Date.now() / 1000) }; };

  it('声のあいだだけ下がり、終わり・中断・マップ移動・終わりの知らせが来ないときも元に戻る', async () => {
    const { a, v } = await engine(); v.enter('town');
    const speak = async (id: VoiceId) => { v.say(id, { any: true }); await vi.advanceTimersByTimeAsync(10); expect(a.status).toMatchObject({ voice: id, duck: 0.4 }); };
    await speak('common/built'); made.at(-1)!.onended!(); expect(a.status).toMatchObject({ voice: null, duck: 1 }); expect(v.now).toBeNull();
    await speak('common/built'); v.clear(); expect(a.status).toMatchObject({ voice: null, duck: 1 });
    await speak('common/built'); a.leave(); expect(a.status.duck).toBe(1); v.clear();
    await speak('common/built'); await vi.advanceTimersByTimeAsync(5000); expect(a.status).toMatchObject({ voice: null, duck: 1 }); expect(v.now).toBeNull();
  });
  it('読めない音声は、音楽を下げずに飛ばし、あとでもう一度読む', async () => {
    const { a, v } = await engine(); v.enter('town'); fail = true;
    v.say('common/built'); v.say('common/cars'); await vi.advanceTimersByTimeAsync(50);
    expect(v.now).toBeNull(); expect(a.status).toMatchObject({ voice: null, duck: 1 });
    fail = false; v.say('common/built'); await vi.advanceTimersByTimeAsync(10); expect(a.status.voice).toBe('common/built');
  });
  it('消音と「こえ」0では声を出さず、ほかのマップの声は読まない', async () => {
    const { a } = await engine();
    a.enter([], 'yama'); await vi.advanceTimersByTimeAsync(10);
    const voices = () => a.status.loaded.filter((n) => n.startsWith('voice/'));
    expect(voices().length).toBe(4); expect(voices().every((n) => n.startsWith('voice/yama/'))).toBe(true);
    a.leave(); expect(voices()).toEqual([]);
    a.apply({ muted: true, bgm: 0.5, se: 0.5, voice: 1 }); expect(a.canSpeak).toBe(false);
    a.apply({ muted: false, bgm: 0.5, se: 0.5, voice: 0 }); expect(a.canSpeak).toBe(false);
    a.apply({ muted: false, bgm: 0.5, se: 0.5, voice: 0.5 }); expect(a.canSpeak).toBe(true);
  });
});

describe('音声ファイルと設定', () => {
  it('一覧・セリフの定義・MP3が、過不足なくそろっている', () => {
    expect(Object.keys(lines.lines).sort()).toEqual([...VOICES].sort());
    for (const v of VOICES) expect(existsSync(`public/audio/voice/${v}.mp3`), v).toBe(true);
    expect(readdirSync('public/audio/voice', { recursive: true }).filter((f) => String(f).endsWith('.mp3'))).toHaveLength(VOICES.length);
    for (const m of Object.values(MAPS)) expect((lines.lines as Record<string, { text: string }>)[m.voice.boss]!.text).toContain(m.boss.name);
  });
  it('前からあるセーブには「こえ」の初期値が入り、変えた音量は残る', () => {
    const { voice, ...old } = defaultSave().sound, at = (sound: object) => parseSave(JSON.stringify({ ...defaultSave(), coins: 5, sound }))!;
    expect(at({ ...old, bgm: 0.2 })).toMatchObject({ coins: 5, sound: { muted: false, bgm: 0.2, se: 0.8, voice } });
    expect(at({ ...old, voice: 0 }).sound.voice).toBe(0);
    const g = newGame(); g.store.getState().setSound({ voice: 0.3 }); g.reload(); expect(g.store.getState().save.sound.voice).toBe(0.3);
  });
});
