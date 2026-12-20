import { BALANCE } from '../config/balance';
import { parseVisits, type Visit } from './visits';

/** 遊ぶ時間と休憩。すべて絶対時刻（ミリ秒）で持ち、画面の状態には頼らない。 */
export interface SessionData {
  startedAt: number;
  endsAt: number;
  restUntil: number;
  /** 終了予告を出したか */
  warned: boolean;
  /** 終了時の襲来を、街の状態に反映したか */
  ended: boolean;
  /** 休憩に入ってから、おとなが30分のばした。1回の休憩につき1回だけ */
  extended: boolean;
  /** このセッションで、ボスがどのマップへいつ来るか。全マップをクリアするまでは空 */
  visits: Visit[];
}
export type SessionStatus =
  | { kind: 'none' }
  | { kind: 'play'; left: number; total: number; warning: boolean }
  | { kind: 'rest'; left: number; total: number }
  | { kind: 'over' };

const T = BALANCE.session;
export const newSession = (now: number, visits: Visit[] = []): SessionData =>
  ({ startedAt: now, endsAt: now + T.play, restUntil: now + T.play + T.rest, warned: false, ended: false, extended: false, visits });

export function sessionStatus(s: SessionData | null, now: number): SessionStatus {
  if (!s) return { kind: 'none' };
  if (now < s.endsAt) return { kind: 'play', left: s.endsAt - now, total: T.play, warning: now >= s.startedAt + T.warnAt };
  if (now < s.restUntil) return { kind: 'rest', left: s.restUntil - now, total: T.rest };
  return { kind: 'over' };
}

/**
 * 端末の時計が戻されたときの手当て。残り時間が決まりより長くならないように、予定をずらす。
 * 時計を進めて休憩を飛ばすことは防げない（docs/SESSION_MANAGEMENT.md）。
 */
export function normalizeSession(s: SessionData, now: number): SessionData {
  if (!s.ended && s.endsAt - now > T.play) return { ...s, startedAt: now, endsAt: now + T.play, restUntil: now + T.play + T.rest };
  if (s.ended && s.restUntil - now > T.rest) return { ...s, startedAt: now - T.play, endsAt: now, restUntil: now + T.rest };
  return s;
}

/** いま、おとなが30分のばせるか。終わりの襲来がすんで、休憩しているあいだだけ */
export const canExtend = (s: SessionData | null, now: number) => !!s?.ended && !s.extended && sessionStatus(s, now).kind === 'rest';

export function parseSession(v: unknown): SessionData | null {
  if (!v || typeof v !== 'object') return null;
  const d = v as Record<string, unknown>;
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
  if (!ok(d.startedAt) || !ok(d.endsAt) || !ok(d.restUntil) || d.endsAt < d.startedAt || d.restUntil < d.endsAt) return null;
  return { startedAt: d.startedAt, endsAt: d.endsAt, restUntil: d.restUntil, warned: d.warned === true, ended: d.ended === true, extended: d.extended === true, visits: parseVisits(d.visits) };
}
