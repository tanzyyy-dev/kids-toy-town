import { clock } from '../game/core/clock';
import { buyFacility, createTown, endSessionIfDue } from '../game/core/bind';
import type { Phase } from '../game/core/phase';
import { createGameStore } from '../game/state/store';
import type { ToyTownSim } from '../game/sim';
import { mapOf, SAVE_KEY, type SaveStorage } from '../persistence/save';

export function memoryStorage(init: Record<string, string> = {}): SaveStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(init));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); }, removeItem: (k) => { data.delete(k); } };
}
/** 日付の変わり目にテストを走らせても結果が変わらないように、昼の12時から始める */
export function noon() { clock.reset(); const d = new Date(clock.now()); clock.shift(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime() - d.getTime()); }
export const raw = (s: { data: Map<string, string> }) => JSON.parse(s.data.get(SAVE_KEY)!);

/** 画面なしで遊ぶための一式。街の時間と時計を、いっしょに進める */
export function newGame(seed = 1, storage = memoryStorage(), mapId = 'kotokoto') {
  const store = createGameStore(storage);
  let here = mapId;
  const boot = () => { const ok = store.getState().enterMap(here); if (ok) store.getState().checkDaily(); return createTown(store, seed); };
  const g = { store, storage, sim: boot(), reload() { g.store.getState().refresh(); g.sim = boot(); },
    /** 画面と同じ順番で、別のマップへ移る */
    move(id: string) { g.sim.suspend(); here = id; g.sim = boot(); }, get map() { return mapOf(store.getState().save); }, get coins() { return store.getState().save.coins; } };
  return g;
}
export type Game = ReturnType<typeof newGame>;

const DT = 1 / 15;
export function step(g: Game, sec: number, each: (s: ToyTownSim) => void = () => {}) {
  for (let t = 0; t < sec; t += DT) { g.sim.update(DT); clock.shift(DT * 1000); endSessionIfDue(g.store, g.sim); each(g.sim); }
}
export function until(g: Game, cond: (s: ToyTownSim) => boolean, max = 120, each: (s: ToyTownSim) => void = () => {}): number {
  let t = 0;
  while (!cond(g.sim)) {
    if (t > max) throw new Error(`timeout ${max}s: ${JSON.stringify(g.sim.snapshot()).slice(0, 900)}`);
    step(g, DT, each); t += DT;
  }
  return t;
}
/** 子ども役。every 秒に1回、勧められたことをする。build を false にすると、施設を建てない */
export function kid(g: Game, every: number, opt: { build?: boolean; onTap?: () => void } = {}) {
  let wait = every;
  return () => {
    wait -= DT;
    if (wait > 0) return;
    wait = every;
    const goal = g.sim.goal();
    if (!goal) return;
    opt.onTap?.();
    if (goal.type === 'build') {
      if (opt.build !== false) { buyFacility(g.store, g.sim, goal.id); return; }
      const i = g.sim.incidents.open[0];
      if (i) g.sim.ask(i.id);
      return;
    }
    g.sim.doGoal();
  };
}
export const reach = (g: Game, phase: Phase, every: number, max: number) => until(g, (s) => s.phase === phase, max, kid(g, every));

/** 新しいゲームを、平和な街まで遊ぶ。途中で行き詰まらないこと、二重に払わないことも確かめる */
export function playThrough(seed: number, every: number, mapId = 'kotokoto') {
  clock.reset();
  const g = newGame(seed, memoryStorage(), mapId), play = kid(g, every, { onTap: () => { taps++; } }), move = () => play(), at: Partial<Record<Phase, number>> = {};
  let shoos = 0;
  g.sim.on((e) => { if (e.type === 'news' && e.news.what === 'shoo') shoos++; });
  let taps = 0, stuck = 0, queue = 0, travel = 0, first = 0;
  while (g.sim.phase !== 'PEACEFUL') {
    if (g.sim.time > 1700) throw new Error(`30分で終わらない: ${JSON.stringify(g.sim.snapshot()).slice(0, 900)}`);
    step(g, DT, move);
    at[g.sim.phase] ??= g.sim.time;
    if (g.sim.facilities.levels && !first) first = g.sim.time;
    for (const i of g.sim.incidents.list) { if (i.state === 'queued') queue = Math.max(queue, i.t); if (i.state === 'going') travel = Math.max(travel, i.t); }
    for (const v of g.sim.traffic.vehicles) if (!v.frozen && !v.parked && !v.scripted) stuck = Math.max(stuck, v.stuck);
  }
  const s = g.sim.stats, solved = s.rescued + s.repaired;
  // はじめのコイン + 事件 + 追い返したごほうび + パレードのごほうび − 施設
  if (100 + solved * 10 + shoos * 20 + 100 - 600 !== g.coins) throw new Error(`コインの計算が合わない: ${solved}件 ${g.coins}枚`);
  if (queue > 90) throw new Error(`列が詰まった: ${queue}秒`);
  const r = { map: mapId, every, seed, taps, firstBuild: Math.round(first), ready: Math.round(at.BOSS_READY ?? at.BOSS_BATTLE ?? 0), victory: Math.round(at.VICTORY_PARADE!), peaceful: Math.round(at.PEACEFUL!), solved, coins: g.coins, maxQueue: Math.round(queue), maxTravel: Math.round(travel), maxStuck: Math.round(stuck) };
  console.log(JSON.stringify(r));
  return r;
}
