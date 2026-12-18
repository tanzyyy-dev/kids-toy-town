/** 時刻はすべてここを通す。テストとデバッグでは、ずらして時間制限を早送りできる。 */
const KEY = 'kotokoto-town:debug-clock';
const tab = __DEBUG_TOOLS__ && typeof window !== 'undefined' ? window.sessionStorage : null;
let offset = Number(tab?.getItem(KEY)) || 0;
export const clock = {
  now: () => Date.now() + offset,
  /** 開発・E2E専用。ずらした量は、同じタブの中なら再読み込みしても続く */
  shift(ms: number) { offset += ms; tab?.setItem(KEY, String(offset)); },
  reset() { offset = 0; tab?.removeItem(KEY); },
};
