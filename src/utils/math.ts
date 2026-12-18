export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (v: number) => clamp(v, 0, 1);
/** フレームレートに依存しない追従 */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const smooth = (t: number) => { const x = clamp01(t); return x * x * (3 - 2 * x); };
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const dampAngle = (a: number, b: number, rate: number, dt: number) => a + wrapAngle(b - a) * (1 - Math.exp(-rate * dt));
export const easeOutBack = (t: number) => { const x = clamp01(t) - 1; return 1 + 2.4 * x * x * x + 1.4 * x * x; };
export const easeOutBounce = (t: number): number => {
  const n = 7.5625, d = 2.75; let x = clamp01(t);
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
  return n * (x -= 2.625 / d) * x + 0.984375;
};

/** テストで再現できるように、乱数は必ずこれを通す */
export class Rng {
  private s: number;
  constructor(seed = (Math.random() * 2 ** 32) >>> 0) { this.s = seed >>> 0; }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  in(r: readonly [number, number]) { return this.range(r[0], r[1]); }
  chance(p: number) { return this.next() < p; }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.next() * list.length)]!; }
}
