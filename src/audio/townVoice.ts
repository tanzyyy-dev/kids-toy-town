import type { Goal, SimEvent } from '../game/sim';
import { BALANCE } from '../game/config/balance';
import type { MapVoice } from '../game/maps/types';
import type { SayOptions } from './voice';
import { MID, type VoiceId } from './voices';

/** 街のようす。どの声にするかを決めるのに使うぶんだけ */
export interface TownView {
  phase: string;
  bossWins: number;
  /** メタルボスが来ている */
  shiny?: boolean;
  stats: { rescued: number; repaired: number; built: number };
  idle: number;
  goal(): Goal | null;
  facilities: { get(id: string): { level: number }; list: readonly { level: number }[] };
}
type Say = (id: VoiceId, o?: SayOptions) => boolean;
type Guide = 'rescue' | 'repair' | 'build' | 'upgrade' | 'boss' | 'attack';
/** 教えてもさわらないとき、もう1度だけ言うまでの秒数 */
const REMIND = 25;

/**
 * 街の出来事を、声に置きかえる。鳴らすかどうかは VoiceGuide が決める。
 * 時間だけで鳴る声は作らない。はじめての「すること」だけ、あと1回思い出させる。
 */
export class TownVoice {
  private told = new Map<Guide, number>();
  private turn = 0;
  private cars = false;
  private first = { person: true, thing: true };
  constructor(private readonly sim: TownView, private readonly map: MapVoice, private readonly say: Say, private readonly forget: () => void, private readonly time: () => number = () => performance.now() / 1000) {}

  /** 街に入ったとき。途中から続けるのなら、することを思い出させる */
  opened() { if (this.recovering && this.sim.stats.rescued + this.sim.stats.repaired > 0) this.say('common/again'); }
  private get recovering() { return this.sim.phase === 'DEVASTATED' || this.sim.phase === 'RECOVERY'; }

  event(e: SimEvent) {
    if (e.type === 'phase') { this.forget(); this.phase(e.phase); return; }
    if (e.type !== 'news') return;
    const { news } = e, m = this.map;
    switch (news.what) {
      case 'solved': {
        if (this.sim.phase === 'BOSS_BATTLE') return;
        if (news.on === 'job') { this.say('common/job-done'); return; }
        const own = m.solved?.[news.kind];
        if (own) { this.say(own); return; }
        // はじめての「たすける」「なおす」は、かならずほめる
        const key = news.person ? 'person' : 'thing', first = this.first[key];
        this.first[key] = false;
        this.say(news.person ? 'common/thanks' : (['common/fixed', 'common/yatta', 'common/coin'] as const)[this.turn++ % 3]!, first ? { priority: MID } : {});
        break;
      }
      case 'job': this.say('common/job', { still: () => this.sim.goal()?.type === 'job' }); break;
      case 'reopen': if (m.reopen) this.say(m.reopen); break;
      case 'surrender': this.say('common/battle-win'); break;
      // 攻撃のたびには言わない。大事な場面だけ、その場面のあいだに言えるときに
      case 'battle': this.say(`common/battle-${news.at}`, { still: () => this.sim.phase === 'BOSS_BATTLE' }); break;
      case 'shoo': this.say('common/shoo'); break;
      // マップごとのパレードの声のあとに続けて
      case 'parade': this.say('common/parade-tip', { still: () => this.sim.phase === 'VICTORY_PARADE' }); break;
      case 'bonus': this.say(news.amount > BALANCE.economy.parade ? 'common/bonus-metal' : 'common/bonus'); break;
      case 'depart': { const own = m.depart?.[news.by]; if (own && this.sim.phase !== 'BOSS_BATTLE') this.say(own); break; }
      case 'built':
        this.say(news.level > 1 ? 'common/stronger' : 'common/built');
        if (news.cars && !this.cars) this.cars = this.say('common/cars');
        break;
    }
  }
  private phase(to: string) {
    const again = this.sim.bossWins > 0;
    switch (to) {
      case 'BOSS_INVASION': this.say(this.map.boss); if (this.sim.shiny) this.say('common/metal'); else if (again) this.say('common/return'); break;
      case 'DEVASTATED': if (again) this.say('common/again'); else { this.say('common/trouble'); this.say('common/rebuild'); } break;
      case 'BOSS_READY': this.say('common/ready'); break;
      case 'BOSS_BATTLE': this.say('common/battle-start'); break;
      case 'VICTORY_PARADE': this.say(this.map.parade ?? 'common/parade'); break;
      case 'PEACEFUL': this.say(this.map.peace ?? 'common/peace'); break;
      case 'SESSION_END_INVASION': this.say('common/end'); this.say(this.map.boss); break;
    }
  }

  /** いま勧めていることを、はじめての1回だけ声で教える。画面の大きなボタンと同じもの */
  look(panelOpen: boolean) {
    if (panelOpen) return;
    const g = this.guide();
    if (!g || !this.isNew(g)) return;
    const t = this.time(), at = this.told.get(g);
    if (at === Infinity || (at !== undefined && (t - at < REMIND || this.sim.idle < REMIND * 0.6))) return;
    if (this.say(`common/guide-${g}`, { alone: true, still: () => this.guide() === g })) this.told.set(g, at === undefined ? t : Infinity);
  }
  private guide(): Guide | null {
    const g = this.sim.goal();
    if (!g || g.type === 'job' || g.type === 'special') return null;
    return g.type === 'build' && this.sim.facilities.get(g.id).level > 0 ? 'upgrade' : g.type;
  }
  private isNew(g: Guide): boolean {
    const { stats, bossWins } = this.sim;
    if (g === 'rescue') return stats.rescued === 0;
    if (g === 'repair') return stats.repaired === 0;
    if (g === 'build') return stats.built === 0;
    if (g === 'upgrade') return this.sim.facilities.list.every((f) => f.level < 2);
    return bossWins === 0;
  }
}
