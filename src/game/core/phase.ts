/** ゲーム全体の進み方。遷移できる相手はここだけで決める。 */
export const PHASES = ['INTRO', 'BOSS_INVASION', 'DEVASTATED', 'RECOVERY', 'BOSS_READY', 'BOSS_BATTLE', 'VICTORY_PARADE', 'PEACEFUL', 'SESSION_END_INVASION', 'COOLDOWN'] as const;
export type Phase = (typeof PHASES)[number];
export const isPhase = (v: unknown): v is Phase => PHASES.includes(v as Phase);

const NEXT: Record<Phase, readonly Phase[]> = {
  INTRO: ['BOSS_INVASION'],
  BOSS_INVASION: ['DEVASTATED'],
  DEVASTATED: ['RECOVERY'],
  RECOVERY: ['BOSS_READY'],
  BOSS_READY: ['BOSS_BATTLE'],
  BOSS_BATTLE: ['VICTORY_PARADE'],
  VICTORY_PARADE: ['PEACEFUL'],
  // 休憩が明けたあとの、1回だけの再襲来
  PEACEFUL: ['BOSS_INVASION'],
  SESSION_END_INVASION: ['COOLDOWN'],
  // 休憩が明けたら、壊れた街の復興から始める
  COOLDOWN: ['DEVASTATED'],
};
/** 30分の終わりは、どのフェーズからでも来る */
export const canGo = (from: Phase, to: Phase) =>
  NEXT[from].includes(to) || (to === 'SESSION_END_INVASION' && from !== 'COOLDOWN' && from !== 'SESSION_END_INVASION');

/** 途中の進みぐあいが残っている場面は、そこから続ける。記録がなければ、下の resumePhase の決まりで進める */
export function resumeFrom(m: { phase: Phase; left: readonly string[]; paradeDone: boolean }): Phase {
  if (m.phase === 'BOSS_INVASION' && m.left.length) return 'BOSS_INVASION';
  if (m.phase === 'VICTORY_PARADE' && !m.paradeDone) return 'VICTORY_PARADE';
  return resumePhase(m.phase);
}
/**
 * ページを開き直したときの続き方。演出の途中からは再開せず、
 * 同じ出来事が二度起きない側のフェーズへ進める（または戻す）。
 */
export function resumePhase(p: Phase): Phase {
  switch (p) {
    case 'BOSS_INVASION': return 'DEVASTATED';
    case 'BOSS_BATTLE': return 'BOSS_READY';
    case 'VICTORY_PARADE': return 'PEACEFUL';
    case 'SESSION_END_INVASION': return 'COOLDOWN';
    default: return p;
  }
}
