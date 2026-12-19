import { LOW, priorityOf, type Priority, type VoiceId } from './voices';

/** 実際に鳴らす側。AudioEngine が受けもつ */
export interface Speaker {
  /** いま声を出せるか（最初のタップの前・消音中・画面が隠れているときは false） */
  readonly canSpeak: boolean;
  /** 鳴らす。終わるか失敗したら done を1回だけ呼ぶ。stop のあとは呼ばない */
  speak(id: VoiceId, start: () => boolean, done: () => void): void;
  hush(): void;
}
/** 声を出してよい場面。休憩中は、休憩のあいさつだけ */
export type Scene = 'top' | 'town' | 'rest' | null;
export interface SayOptions {
  priority?: Priority;
  /** 鳴らす直前に確かめる。もう状況に合わなければ捨てる */
  still?: () => boolean;
  /** ほかの声があるあいだは、頼まなかったことにする */
  alone?: boolean;
  /** 場面と間隔の決まりを通らない（試聴用） */
  any?: boolean;
}
interface Line { id: VoiceId; priority: Priority; until: number; still?: () => boolean }

/** 同じ声は、しばらく繰り返さない（秒） */
const GAP = 10, WAIT: Record<Priority, number> = { 0: 0, 1: 5, 2: 9 }, MAX_QUEUE = 3;
/** 低い優先度の声どうしの間隔（秒）。長く遊ぶほど、あいだが空く */
const LOW_GAP = { first: 14, step: 8, max: 70 };
const REST: readonly VoiceId[] = ['common/rest', 'common/later'];

/**
 * 音声ガイドの順番を決める。声は、いつも1つだけ。
 * 高い優先度は低いものを止めて割りこみ、同じ優先度は順番を待つ。待つあいだに古くなった声は捨てる。
 */
export class VoiceGuide {
  now: Line | null = null;
  queue: Line[] = [];
  scene: Scene = null;
  private last = new Map<VoiceId, number>();
  private lowAt = -Infinity;
  private lows = 0;
  private greeting: readonly VoiceId[] | null = null;
  constructor(private readonly out: Speaker, private readonly time: () => number = () => performance.now() / 1000) {}

  /** 場面を切り替える。前の場面の声は残さない */
  enter(scene: Scene) {
    if (scene === this.scene) return;
    this.scene = scene; this.lows = 0; this.lowAt = -Infinity; this.greeting = null;
    this.clear();
  }
  /** 鳴っている声も、待っている声も止める */
  clear() {
    this.queue = [];
    if (this.now) { this.now = null; this.out.hush(); }
  }
  /** 順番を待っている声だけを捨てる（フェーズが変わったとき） */
  forget() { this.queue = []; }

  /** 声を頼む。鳴るか、順番に並べたら true */
  say(id: VoiceId, o: SayOptions = {}): boolean {
    const t = this.time(), priority = o.priority ?? priorityOf(id);
    if (!this.out.canSpeak || (o.alone && this.now)) return false;
    if (!o.any) {
      if (!this.scene || (this.scene === 'rest' && !REST.includes(id)) || t - (this.last.get(id) ?? -Infinity) < GAP) return false;
      if (priority === LOW && (this.now || t - this.lowAt < Math.min(LOW_GAP.max, LOW_GAP.first + LOW_GAP.step * this.lows))) return false;
    }
    if (this.now?.id === id || this.queue.some((q) => q.id === id)) return false;
    const line: Line = { id, priority, until: t + WAIT[priority], still: o.still };
    if (!this.now) { this.start(line); return true; }
    if (priority === LOW) return false;
    if (priority > this.now.priority) {
      this.queue = this.queue.filter((q) => q.priority >= priority);
      this.now = null; this.out.hush();
      this.start(line);
      return true;
    }
    const at = this.queue.findIndex((q) => q.priority < priority);
    this.queue.splice(at < 0 ? this.queue.length : at, 0, line);
    this.queue.length = Math.min(this.queue.length, MAX_QUEUE);
    return this.queue.includes(line);
  }

  /** 次に画面を触ったときのあいさつ。ページを開いただけでは鳴らさない */
  greet(ids: readonly VoiceId[]) { this.greeting = ids; }
  /** 画面を触った。カードを押したのなら、出発の声のほうが先に来て、あいさつは消える */
  touched() {
    const ids = this.greeting;
    if (!ids) return;
    setTimeout(() => { if (this.greeting !== ids) return; this.greeting = null; for (const id of ids) this.say(id); }, 450);
  }

  private start(line: Line) {
    this.now = line;
    const mine = () => this.now === line;
    this.out.speak(line.id, () => {
      // 読みこみを待つあいだに、古くなっていないか
      if (!mine() || this.time() > line.until + 3 || line.still?.() === false) return false;
      const t = this.time();
      this.last.set(line.id, t);
      if (line.priority === LOW) { this.lowAt = t; this.lows++; }
      return true;
    }, () => { if (!mine()) return; this.now = null; this.next(); });
  }
  private next() {
    while (!this.now && this.queue.length) {
      const line = this.queue.shift()!;
      if (this.time() <= line.until && line.still?.() !== false) this.start(line);
    }
  }
}
