import { BALANCE } from '../config/balance';
import type { Rng } from '../../utils/math';
import type { SessionData } from './session';

/**
 * 全マップをクリアしたあと、1つのセッションのあいだに、ボスがどのマップへ、いつ遊びに来るか。
 * セッションの記録の中に持つので、マップの移動・開き直しでは変わらず、次のセッションで新しくなる。
 */
export interface Visit {
  map: string;
  /** 遊びはじめてからのミリ秒 */
  at: number;
  /** wait: まだ / came: 来た（いない街では、ボスが待っている）/ skip: もう壊れていたなどで、来なかった */
  state: 'wait' | 'came' | 'skip';
  /** ぴかぴかのメタルボスが来る。予定を決めるときに決まり、あとから変わらない */
  metal: boolean;
  /** プレイヤーに知らせ終えた（または、もうそのマップへ行った） */
  told: boolean;
}
const W = BALANCE.visits;

/** 順番をまぜ、時間帯ごとに1マップずつ割り当てる */
export function planVisits(maps: readonly string[], rng: Rng): Visit[] {
  const order = [...maps];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); [order[i], order[j]] = [order[j]!, order[i]!]; }
  return order.slice(0, W.windows.length).map((map, i) => ({ map, at: Math.round(rng.in(W.windows[i]!)), state: 'wait', metal: rng.chance(W.metal), told: false }));
}
/** 時刻が来ているのに、まだ街に反映していないもの。終わったセッションの分は、もう来ない */
export const dueVisits = (s: SessionData | null, now: number): Visit[] =>
  (s && !s.ended ? s.visits.filter((v) => v.state === 'wait' && now >= s.startedAt + v.at) : []);
/** もうすぐ30分の終わりなので、新しく始めたり、呼びに行ったりしない */
export const tooLate = (s: SessionData, now: number) => now > s.startedAt + W.lastCall;
export const markVisits = (s: SessionData, which: (v: Visit) => boolean, p: Partial<Visit>): SessionData =>
  ({ ...s, visits: s.visits.map((v) => (which(v) ? { ...v, ...p } : v)) });

export function parseVisits(v: unknown): Visit[] {
  const out = new Map<string, Visit>();
  for (const d of Array.isArray(v) ? (v as unknown[]) : []) {
    const { map, at, state, metal, told } = (d ?? {}) as Record<string, unknown>;
    if (typeof map !== 'string' || out.has(map) || typeof at !== 'number' || !Number.isFinite(at) || at < 0) continue;
    if (state === 'wait' || state === 'came' || state === 'skip') out.set(map, { map, at, state, metal: metal === true, told: told === true });
  }
  return [...out.values()];
}
