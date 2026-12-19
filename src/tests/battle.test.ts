import { beforeEach, describe, expect, it } from 'vitest';
import { BATTLE } from '../game/config/battle';
import { clock } from '../game/core/clock';
import { endSessionIfDue } from '../game/core/bind';
import { MAP, MAPS } from '../game/maps';
import { withMap } from '../game/systems/economy/economy';
import { mapOf } from '../persistence/save';
import type { SimEvent } from '../game/sim';
import { newGame, step, until, type Game } from './play';

beforeEach(() => clock.reset());
const fight = (map: string, n = 3): Game & { log: SimEvent[] } => {
  const g = newGame(1, undefined, map);
  g.store.getState().mutate((s) => withMap(s, { facilities: { ...mapOf(s).facilities, ...Object.fromEntries(MAP.facilities.map((f) => [f.id, n])) } }));
  MAP.facilities.forEach((f) => g.sim.debugLevel(f.id, n));
  const log: SimEvent[] = []; g.sim.on((e) => { log.push(e); });
  g.sim.debugPhase('BOSS_READY'); g.sim.startBattle();
  return Object.assign(g, { log });
};
const said = (g: { log: SimEvent[] }, at: string) => g.log.filter((e) => e.type === 'news' && e.news.what === 'battle' && e.news.at === at).length;

describe.each(Object.keys(MAPS))('%s の再戦', (map) => {
  it('何も押さなくても、撃ち合って、必殺技まで自動で出て勝つ', () => {
    const g = fight(map); let shots = 0, top = 0, blasts = 0, counter = 0, last = 0;
    const t = until(g, (s) => s.phase === 'VICTORY_PARADE', 130, (s) => {
      const b = s.battle; if (!b) return;
      top = Math.max(top, b.shots.length); blasts = Math.max(blasts, b.blasts.length);
      if (b.shots.some((x) => x.weapon === 'orb')) counter++;
      if (b.shots.some((x) => x.might === 0)) shots++;
      // 体力は減るだけ。必殺技の前に、なくなることはない
      const p = s.encounter!.power; expect(p).toBeGreaterThanOrEqual(last); last = p;
      if (b.finale < 0) expect(p).toBeLessThanOrEqual(BATTLE.finishAt + 1e-9);
    });
    expect(t).toBeGreaterThan(25); expect(shots).toBeGreaterThan(50); expect(counter).toBeGreaterThan(20);
    expect(top).toBeLessThanOrEqual(BATTLE.maxShots + 3); expect(blasts).toBeLessThanOrEqual(BATTLE.maxBlasts);
    expect([said(g, 'special'), said(g, 'go')]).toEqual([1, 1]);
    expect(g.map.bossWins).toBe(1); expect(g.sim.battle).toBeNull();
    expect(g.sim.air?.squad ?? null).toBeNull();
    expect(g.sim.air?.planes.filter((a) => a.role === 'show' && a.state === 'SHOW').length ?? 0).toBe(g.sim.air?.show?.team.length ?? 0);
  });
  it('施設の車が本当の発射元になり、弾はボスに届いてから、ゲージを減らす', () => {
    const g = fight(map), ids = new Set<string>();
    until(g, (s) => s.encounter!.standing, 30);
    for (let i = 0; i < 400; i++) {
      const before = g.sim.encounter!.power, landed = new Set(g.sim.battle!.shots.filter((s) => s.landed));
      step(g, 1 / 30);
      const b = g.sim.battle!;
      for (const s of b.shots) if (s.weapon !== 'orb') { ids.add(s.by!.id); expect(Math.hypot(s.to.x - g.sim.encounter!.boss.x, s.to.z - g.sim.encounter!.boss.z)).toBeLessThan(4); }
      if (g.sim.encounter!.power > before && b.finale < 0) expect(b.shots.some((s) => s.landed && !landed.has(s)) || b.blasts.some((x) => x.t < 0.1) || b.shots.length === 0).toBe(true);
    }
    expect(ids.size).toBeGreaterThan(4);
    expect([...ids].some((id) => g.sim.facilities.units.some((u) => u.id === id))).toBe(true);
  });
  it('ボタンと必殺技を連打しても、必殺技は1回、勝ちも1回、コインも増えない', () => {
    const g = fight(map); let fired = 0;
    until(g, (s) => s.phase === 'VICTORY_PARADE', 130, (s) => { s.attack(); if (s.special()) fired++; s.special(); s.tap('boss'); s.doGoal(); });
    expect(fired).toBeLessThanOrEqual(1); expect(said(g, 'go')).toBe(1);
    expect(g.log.filter((e) => e.type === 'phase' && e.phase === 'VICTORY_PARADE')).toHaveLength(1);
    expect(g.map.bossWins).toBe(1);
    step(g, 3); expect(g.map.bossWins).toBe(1); expect(g.sim.special()).toBe(false);
  });
  it('反撃を受けても、街はこわれず、事件もコインも変わらない', () => {
    const g = fight(map);
    until(g, (s) => s.encounter!.standing, 30);
    const open = g.sim.incidents.list.length, coins = g.store.getState().save.coins, down = [...g.sim.props.props.values()].filter((p) => p.state !== 'standing').length;
    g.sim.battle!.counter();
    step(g, BATTLE.counterWind + 0.1);
    expect(g.sim.battle!.shots.some((s) => s.weapon === 'orb')).toBe(true);
    expect(g.store.getState().save.coins).toBeGreaterThanOrEqual(coins);
    expect(g.sim.incidents.list.length).toBe(open);
    expect([...g.sim.props.props.values()].filter((p) => p.state !== 'standing').length).toBe(down);
  });
});

describe('再戦のとちゅうで', () => {
  it('必殺技の最中に30分が終わっても、待たせず、戦いは残らない', () => {
    const g = fight('sora');
    until(g, (s) => s.encounter!.standing, 30);
    g.sim.debugBattle('special'); step(g, 1);
    expect(g.sim.battle!.finale).toBeGreaterThan(0);
    clock.shift(31 * 60_000);
    expect(endSessionIfDue(g.store, g.sim)).toBe(true);
    expect(g.sim.phase).toBe('SESSION_END_INVASION');
    expect(g.sim.battle).toBeNull(); expect(g.sim.air!.squad).toBeNull();
    step(g, 40);
    expect(g.sim.ended).toBe(true); expect(g.map.bossWins).toBe(0);
  });
  it('閉じて開き直すと、再戦の前から始まり、勝ちは数えられていない', () => {
    const g = fight('minato');
    until(g, (s) => s.encounter!.standing, 30); g.sim.debugBattle('special'); step(g, 1); g.reload();
    expect(g.sim.phase).toBe('BOSS_READY'); expect(g.sim.battle).toBeNull(); expect(g.map.bossWins).toBe(0);
  });
  it('別のタウンへ移ると、戦いは残らず、もどると再戦の前から始められる', () => {
    const g = fight('sora');
    until(g, (s) => s.encounter!.standing, 30); g.sim.debugBattle('special'); step(g, 1);
    g.move('kotokoto'); expect(g.sim.battle).toBeNull(); expect(g.sim.encounter).toBeNull(); step(g, 5); expect(g.map.bossWins).toBe(0);
    g.move('sora'); expect(g.sim.phase).toBe('BOSS_READY'); expect(g.sim.air!.squad).toBeNull(); expect(g.map.bossWins).toBe(0);
  });
});
