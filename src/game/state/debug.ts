import { backupKey, defaultMapSave, defaultSave, type MapSave, type SaveData, type SaveStorage } from '../../persistence/save';
import { BALANCE } from '../config/balance';
import { clock } from '../core/clock';
import type { SessionData } from '../core/session';
import { MAPS } from '../maps';
import type { createGameStore } from './store';

/**
 * 開発・E2E専用の、セーブへの操作。DebugPanel からだけ読むので、本番ビルドには入らない。
 * 街が動いているときは、先に街をしまってから呼ぶ（前の街の書きこみと混ざらないように）。
 */
type Store = ReturnType<typeof createGameStore>;
const T = BALANCE.session, MIN = 60_000;

const startedAgo = (ms: number, s: Pick<SessionData, 'warned' | 'ended'>): SessionData => {
  const startedAt = clock.now() - ms;
  return { startedAt, endsAt: startedAt + T.play, restUntil: startedAt + T.play + T.rest, ...s };
};
/** 遊びはじめてから min 分たったことにする。時計はずらさず、はじめた時刻のほうを動かす。もう終わったセッションを、遊べる時刻へは戻さない */
export function sessionAt(store: Store, min: number) {
  store.getState().mutate((s) => (!s.session || (s.session.ended && min * MIN < T.play) ? s
    : { ...s, session: startedAgo(min * MIN, { ended: s.session.ended, warned: min * MIN > T.warnAt && s.session.warned }) }));
}
/** 休憩を、いま終わったことにする。ふつうに休憩が明けたときと同じ続き方になる。ずらした時計も戻す */
export function finishRest(store: Store) {
  store.getState().endSession();
  if (!store.getState().save.session?.ended) return;
  clock.reset();
  store.getState().mutate((s) => ({ ...s, session: startedAgo(T.play + T.rest, { ended: true, warned: true }) }));
}
/** セッションだけを、まだ始めていない状態に戻す。次にマップを選ぶと、新しい30分が始まる */
export function clearSession(store: Store) {
  clock.reset();
  store.getState().mutate((s) => ({ ...s, session: null }));
}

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
    epoch: Math.max(1, m.epoch), open: [], work: [], bossWins: Math.max(1, m.bossWins), paradeDone: true, back: false, gifts: [...def.gifts],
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
