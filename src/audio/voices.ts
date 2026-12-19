/** 音声ガイドの一覧。ファイルは public/audio/voice/<名前>.mp3、セリフは scripts/audio/voices.json にある */
const COMMON = ['ask', 'welcome', 'go', 'trouble', 'rebuild', 'again', 'return', 'guide-rescue', 'guide-repair', 'guide-build', 'guide-upgrade', 'guide-boss', 'guide-cheer', 'ready', 'battle', 'win', 'parade', 'peace',
  'thanks', 'fixed', 'yatta', 'coin', 'built', 'stronger', 'cars', 'job', 'job-done', 'warn', 'end', 'rest', 'later'] as const;
export const VOICES = [...COMMON.map((n) => `common/${n}` as const),
  'kotokoto/boss', 'kotokoto/fire', 'kotokoto/peace', 'minato/boss', 'minato/ship', 'minato/peace', 'sora/boss', 'sora/reopen', 'sora/parade', 'yama/boss', 'yama/reopen', 'yama/ropeway', 'yama/parade'] as const;
export type VoiceId = (typeof VOICES)[number];

/** 高：場面が変わる大事な案内 / 中：できたこと・次にすること / 低：たまに聞こえれば十分なひとこと */
export const LOW = 0, MID = 1, HIGH = 2;
export type Priority = typeof LOW | typeof MID | typeof HIGH;
const HIGHS = ['go', 'boss', 'trouble', 'rebuild', 'return', 'win', 'warn', 'end', 'rest', 'later'], LOWS = ['thanks', 'fixed', 'yatta', 'coin', 'fire', 'ship'];
export const priorityOf = (id: VoiceId): Priority => { const n = id.split('/')[1]!; return HIGHS.includes(n) ? HIGH : LOWS.includes(n) ? LOW : MID; };
