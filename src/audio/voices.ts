/** 音声ガイドの一覧。ファイルは public/audio/voice/<名前>.mp3、セリフは scripts/audio/voices.json にある */
const COMMON = ['ask', 'welcome', 'go', 'trouble', 'rebuild', 'again', 'return', 'guide-rescue', 'guide-repair', 'guide-build', 'guide-upgrade', 'guide-boss', 'guide-attack', 'ready', 'battle-start', 'battle-attack', 'battle-nice', 'battle-almost', 'battle-special', 'battle-go', 'battle-win', 'parade', 'peace',
  'thanks', 'fixed', 'yatta', 'coin', 'built', 'stronger', 'cars', 'job', 'job-done', 'warn', 'end', 'rest', 'later',
  'build-unlock1', 'build-unlock2', 'build-open', 'build-buy', 'build-arrived', 'build-progress', 'build-almost', 'build-stage1', 'build-grow', 'build-stage2', 'build-stage3', 'build-together', 'alert-wait', 'alert-go', 'metal', 'shoo', 'parade-tip', 'bonus', 'bonus-metal'] as const;
export const VOICES = [...COMMON.map((n) => `common/${n}` as const),
  'kotokoto/boss', 'kotokoto/fire', 'kotokoto/peace', 'minato/boss', 'minato/ship', 'minato/peace', 'sora/boss', 'sora/reopen', 'sora/parade', 'yama/boss', 'yama/reopen', 'yama/ropeway', 'yama/parade',
  // ほかのマップへの緊急連絡。そのマップにいなくても使うので、知らせるときに読む
  'alert/kotokoto', 'alert/minato', 'alert/sora', 'alert/yama'] as const;
export type VoiceId = (typeof VOICES)[number];

/** 高：場面が変わる大事な案内 / 中：できたこと・次にすること / 低：たまに聞こえれば十分なひとこと */
export const LOW = 0, MID = 1, HIGH = 2;
export type Priority = typeof LOW | typeof MID | typeof HIGH;
const HIGHS = ['go', 'boss', 'trouble', 'rebuild', 'return', 'battle-special', 'battle-go', 'battle-win', 'warn', 'end', 'rest', 'later', 'build-unlock1', 'build-unlock2', 'build-stage1', 'build-stage2', 'build-stage3', 'build-together', 'alert-go', 'metal', 'bonus', 'bonus-metal'], LOWS = ['thanks', 'fixed', 'yatta', 'coin', 'fire', 'ship', 'build-arrived', 'build-progress'];
export const priorityOf = (id: VoiceId): Priority => { const [of, n] = id.split('/') as [string, string]; return of === 'alert' || HIGHS.includes(n) ? HIGH : LOWS.includes(n) ? LOW : MID; };
