import { BALANCE, type EventKind, type MajorEventKind, type MinorEventKind } from '../../config/balance';
import type { Rng } from '../../../utils/math';

export type EventPhase = 'idle' | 'active';
export interface EventHooks {
  /** 始められなかったら false。次の抽選まで待つ。 */
  start(kind: EventKind): boolean;
}

const MAJOR: MajorEventKind[] = ['cat', 'dog', 'parade'];
const MINOR: MinorEventKind[] = ['fire', 'construction'];
export const isMajor = (k: EventKind): k is MajorEventKind => (MAJOR as EventKind[]).includes(k);

/**
 * イベントの進行役。大イベントと小イベントの枠を1つずつ持ち、同じ枠のイベントは重ならない。
 * パレード中は道をふさがないように、小イベントも始めない。
 */
export class EventDirector {
  major: MajorEventKind | null = null;
  minor: MinorEventKind | null = null;
  private majorIn: number;
  private minorIn: number;
  private lastMajor: MajorEventKind | null = null;
  auto = true;

  constructor(private readonly rng: Rng, private readonly hooks: EventHooks) {
    this.majorIn = BALANCE.events.firstDelay;
    this.minorIn = 9;
  }

  phase(slot: 'major' | 'minor'): EventPhase { return this[slot] ? 'active' : 'idle'; }

  update(dt: number) {
    if (!this.auto) return;
    if (!this.major) {
      this.majorIn -= dt;
      if (this.majorIn <= 0 && !this.request(this.pickMajor())) this.majorIn = 5;
    }
    if (!this.minor && this.major !== 'parade') {
      this.minorIn -= dt;
      if (this.minorIn <= 0 && !this.request(this.rng.pick(MINOR))) this.minorIn = 5;
    }
  }

  /** イベントを始める。枠が使用中なら何もしない。 */
  request(kind: EventKind): boolean {
    if (isMajor(kind)) {
      if (this.major || (kind === 'parade' && this.minor === 'fire')) return false;
      if (!this.hooks.start(kind)) return false;
      this.major = this.lastMajor = kind;
    } else {
      if (this.minor || this.major === 'parade') return false;
      if (!this.hooks.start(kind)) return false;
      this.minor = kind;
    }
    return true;
  }

  finish(kind: EventKind) {
    if (this.major === kind) { this.major = null; this.majorIn = this.rng.in(BALANCE.events.majorInterval); }
    if (this.minor === kind) { this.minor = null; this.minorIn = this.rng.in(BALANCE.events.minorInterval); }
  }

  private pickMajor(): MajorEventKind {
    const options = MAJOR.filter((k) => k !== this.lastMajor);
    const w = BALANCE.events.weights;
    let r = this.rng.next() * options.reduce((a, k) => a + w[k], 0);
    for (const k of options) if ((r -= w[k]) <= 0) return k;
    return options[0]!;
  }
}
