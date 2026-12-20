import { backupKey, defaultMapSave, defaultSave, type MapSave, type SaveData, type SaveStorage } from '../../persistence/save';
import { getBuildWork } from '../build';
import { defaultWorkSave, stageBlocks, withWork, workSaveOf } from '../build/logic';
import { BALANCE } from '../config/balance';
import { clock } from '../core/clock';
import { sessionStatus, type SessionData } from '../core/session';
import { planVisits, type Visit } from '../core/visits';
import { MAPS } from '../maps';
import { Rng } from '../../utils/math';
import type { createGameStore } from './store';

/**
 * 開発・E2E専用の、セーブへの操作。DebugPanel からだけ読むので、本番ビルドには入らない。
 * 街が動いているときは、先に街をしまってから呼ぶ（前の街の書きこみと混ざらないように）。
 */
type Store = ReturnType<typeof createGameStore>;
const T = BALANCE.session, MIN = 60_000;

const startedAgo = (ms: number, s: Pick<SessionData, 'warned' | 'ended' | 'visits'> & Partial<Pick<SessionData, 'extended'>>): SessionData => {
  const startedAt = clock.now() - ms;
  return { startedAt, endsAt: startedAt + T.play, restUntil: startedAt + T.play + T.rest, extended: false, ...s };
};
/** 遊びはじめてから min 分たったことにする。時計はずらさず、はじめた時刻のほうを動かす。もう終わったセッションを、遊べる時刻へは戻さない */
export function sessionAt(store: Store, min: number) {
  store.getState().mutate((s) => (!s.session || (s.session.ended && min * MIN < T.play) ? s
    : { ...s, session: startedAgo(min * MIN, { extended: s.session.extended, ended: s.session.ended, visits: s.session.visits, warned: min * MIN > T.warnAt && s.session.warned }) }));
}
/** 休憩を、いま終わったことにする。ふつうに休憩が明けたときと同じ続き方になる。ずらした時計も戻す */
export function finishRest(store: Store) {
  store.getState().endSession();
  if (!store.getState().save.session?.ended) return;
  clock.reset();
  store.getState().mutate((s) => ({ ...s, session: startedAgo(T.play + T.rest, { extended: s.session!.extended, ended: true, warned: true, visits: s.session!.visits }) }));
}
/** セッションだけを、まだ始めていない状態に戻す。次にマップを選ぶと、新しい30分が始まる */
export function clearSession(store: Store) {
  clock.reset();
  store.getState().mutate((s) => ({ ...s, session: null }));
}

const edit = (store: Store, fn: (list: Visit[], played: number) => Visit[]) => store.getState().mutate((s) => (s.session && sessionStatus(s.session, clock.now()).kind === 'play'
  ? { ...s, session: { ...s.session, visits: fn(s.session.visits, clock.now() - s.session.startedAt) } } : s));
const put = (list: Visit[], v: Visit) => [...list.filter((x) => x.map !== v.map), v].sort((a, b) => a.at - b.at);
/** 任意のマップに、いまボスが来ることにする。平和なマップでなければ、予定どおりのときと同じく何も起きない */
export const visitNow = (store: Store, map: string, metal = false) => edit(store, (list, at) => put(list, { map, at, state: 'wait', told: false, metal }));
/** いない街で、ボスが待っている状態を作る。null で取り消す。動いている街なら、しまってから呼ぶ */
export const standby = (store: Store, map: string, raid: MapSave['raid']) => store.getState().mutate((s) => withMaps(s, [map], (_, m) => ({ ...m, raid, phase: raid ? 'PEACEFUL' : m.phase, bossWins: Math.max(1, m.bossWins), ...(raid ? { open: [], work: [], left: [] } : {}) })));
/** 30分の延長を、使った・使っていないことにする */
export const setExtended = (store: Store, extended: boolean) => store.getState().mutate((s) => (s.session ? { ...s, session: { ...s.session, extended } } : s));
/** 渡しそびれたコインがある状態を作る。次に街へ入ると受け取れる */
export const oweCoins = (store: Store, map: string, n: number) => store.getState().mutate((s) => withMaps(s, [map], (_, m) => ({ ...m, due: [...m.due, [`${m.epoch}|debug${clock.now()}|owed`, n]] })));
/** 次に来る予定を、いまにする */
export const nextVisitNow = (store: Store) => edit(store, (list, at) => { const n = list.find((v) => v.state === 'wait'); return n ? put(list, { ...n, at: Math.min(n.at, at) }) : list; });
/** 予定を作り直す。もう過ぎた時間帯の分は、来ないことにする */
export const replanVisits = (store: Store) => edit(store, (_, at) => planVisits(Object.keys(MAPS), new Rng()).map((v) => (v.at < at ? { ...v, state: 'skip' } : v)));
/** 街は壊さずに、緊急ニュースの画面と声だけを確かめる */
export const tryAlert = (store: Store, map: string) => edit(store, (list, at) => put(list, { map, at, state: 'came', told: false, metal: false }));

/** 0以上の安全な整数だけを受けつける。だめなら null */
export function parseCoins(text: string): number | null {
  const n = /^\d+$/.test(text.trim()) ? Number(text) : NaN;
  return Number.isSafeInteger(n) ? n : null;
}
export function setCoins(store: Store, n: number) { if (Number.isSafeInteger(n) && n >= 0) store.getState().mutate((s) => ({ ...s, coins: n })); }
export function addCoins(store: Store, n: number) { store.getState().mutate((s) => ({ ...s, coins: Math.min(Number.MAX_SAFE_INTEGER, s.coins + n) })); }

/** 復興と再戦とパレードを終えたあとと、同じ記録。コインは渡さない。もう追い返していたら、回数は増やさない */
const cleared = (id: string, m: MapSave): MapSave => {
  const def = MAPS[id]!;
  return {
    ...m, played: true, phase: 'PEACEFUL', facilities: Object.fromEntries(def.facilities.map((f) => [f.id, f.levels.length])),
    epoch: Math.max(1, m.epoch), open: [], work: [], bossWins: Math.max(1, m.bossWins), paradeDone: true, back: false, raid: null, metal: false, left: [], gifts: [...def.gifts],
  };
};
const withMaps = (s: SaveData, ids: readonly string[], fn: (id: string, m: MapSave) => MapSave): SaveData =>
  ({ ...s, maps: { ...s.maps, ...Object.fromEntries(ids.map((id) => [id, fn(id, s.maps[id]!)])) } });
export function clearMaps(store: Store, ids: readonly string[]) { store.getState().mutate((s) => withMaps(s, ids, cleared)); }
/** 1つのマップだけを未プレイに戻す。コイン・時間・ほかのマップは変えない */
export function resetMap(store: Store, id: string) { store.getState().mutate((s) => withMaps(s, [id], defaultMapSave)); }
/** 何も遊んでいない状態に戻す。旧版の写しも消す */
export function wipeSave(store: Store, storage: SaveStorage | null) {
  clock.reset();
  store.getState().mutate(() => defaultSave());
  store.getState().clearGift();
  for (const v of [1, 2]) storage?.removeItem(backupKey(v));
}

// ───────── ブロック建築デバッグ操作 ─────────

export function debugUnlockBuild(store: Store) {
  store.getState().mutate((s) => ({ ...s, builds: { ...s.builds, unlocked: true } }));
}
export function debugOwnWork(store: Store, workId: string) {
  store.getState().mutate((s) => withWork({ ...s, builds: { ...s.builds, unlocked: true } }, workId, { owned: true }));
}
/** 報酬や無料ブロックを重複付与せずに、指定個数のブロックをキューへ追加 */
export function debugAddBlocks(store: Store, workId: string, count: number) {
  const def = getBuildWork(workId);
  if (!def) return;
  store.getState().mutate((s) => {
    const ws = workSaveOf(s, workId);
    const bought = new Set(ws.purchased);
    const picks = stageBlocks(def, ws.stage).filter((b) => !bought.has(b.id)).slice(0, count).map((b) => b.id);
    if (!picks.length) return s;
    return withWork({ ...s, builds: { ...s.builds, unlocked: true } }, workId, {
      owned: true,
      purchased: [...ws.purchased, ...picks],
      queue: [...ws.queue, ...picks],
    });
  });
}
/** 指定段階までを完成済みにする（前段階のブロックをすべて配置済みにし、ギミックを解放） */
export function debugCompleteStage(store: Store, workId: string, targetStage: number) {
  const def = getBuildWork(workId);
  if (!def) return;
  const clamped = Math.max(0, Math.min(targetStage, def.stages.length - 1));
  store.getState().mutate((s) => {
    const ids: string[] = [];
    const completedStages: number[] = [];
    const gimmicks: string[] = [];
    for (let i = 0; i <= clamped; i++) {
      const st = def.stages[i]!;
      for (const b of st.blocks) ids.push(b.id);
      completedStages.push(i);
      for (const g of st.gimmicks) if (!gimmicks.includes(g.id)) gimmicks.push(g.id);
    }
    return withWork({ ...s, builds: { ...s.builds, unlocked: true } }, workId, {
      owned: true,
      freeGranted: true,
      stage: clamped,
      completedStages,
      purchased: ids,
      placed: ids,
      queue: [],
      gimmicks,
      stats: { ...workSaveOf(s, workId).stats, blocksPlaced: ids.length },
    });
  });
}
/** 現在の段階の完成率（0〜100）を直接設定 */
export function debugSetStagePct(store: Store, workId: string, pct: number) {
  const def = getBuildWork(workId);
  if (!def) return;
  store.getState().mutate((s) => {
    const ws = workSaveOf(s, workId);
    const prevIds: string[] = [];
    const completedStages: number[] = [];
    const gimmicks: string[] = [];
    for (let i = 0; i < ws.stage; i++) {
      const st = def.stages[i]!;
      for (const b of st.blocks) prevIds.push(b.id);
      completedStages.push(i);
      for (const g of st.gimmicks) if (!gimmicks.includes(g.id)) gimmicks.push(g.id);
    }
    const cur = def.stages[ws.stage]!;
    const n = Math.round((Math.max(0, Math.min(100, pct)) / 100) * cur.blocks.length);
    const curPlaced = cur.blocks.slice(0, n).map((b) => b.id);
    const all = [...prevIds, ...curPlaced];
    if (n >= cur.blocks.length) {
      completedStages.push(ws.stage);
      for (const g of cur.gimmicks) if (!gimmicks.includes(g.id)) gimmicks.push(g.id);
    }
    return withWork({ ...s, builds: { ...s.builds, unlocked: true } }, workId, {
      owned: true,
      freeGranted: true,
      completedStages,
      purchased: all,
      placed: all,
      queue: [],
      gimmicks,
      stats: { ...ws.stats, blocksPlaced: all.length },
    });
  });
}
/** 建築作品1つだけを初期状態に戻す（コイン・タウン・解放状態は残す） */
export function debugResetWork(store: Store, workId: string) {
  store.getState().mutate((s) => withWork(s, workId, defaultWorkSave()));
}
