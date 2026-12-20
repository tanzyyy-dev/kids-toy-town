import { beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../game/config/balance';
import { buyFacility } from '../game/core/bind';
import { clock } from '../game/core/clock';
import { canGo, PHASES, resumePhase } from '../game/core/phase';
import { MAP } from '../game/maps';
import type { IncidentKind } from '../game/maps/types';
import { withMap } from '../game/systems/economy/economy';
import { mapOf } from '../persistence/save';
import { newGame, step, until, type Game } from './play';

beforeEach(() => clock.reset());
const ruined = (seed = 1) => { const g = newGame(seed); g.sim.debugPhase('DEVASTATED'); return g; };
const levels = (g: Game, n: number, ids = MAP.facilities.map((f) => f.id)) => {
  g.store.getState().mutate((s) => withMap(s, { facilities: { ...mapOf(s).facilities, ...Object.fromEntries(ids.map((i) => [i, n])) } }));
  ids.forEach((i) => g.sim.debugLevel(i, n));
};
const id = (g: Game, part: string) => g.sim.incidents.list.find((i) => i.id.endsWith(part))!.id;

describe('フェーズ', () => {
  it('決まった順にしか進まない。30分の終わりだけは、どこからでも来る', () => {
    expect(PHASES.filter((p) => canGo('INTRO', p))).toEqual(['BOSS_INVASION', 'SESSION_END_INVASION']);
    expect(canGo('DEVASTATED', 'BOSS_READY')).toBe(false);
    expect(canGo('COOLDOWN', 'SESSION_END_INVASION')).toBe(false);
  });
  it('開き直すと、演出の途中からではなく、次の安定した状態になる', () => {
    expect((['BOSS_INVASION', 'BOSS_BATTLE', 'VICTORY_PARADE', 'SESSION_END_INVASION', 'RECOVERY'] as const).map(resumePhase)).toEqual(['DEVASTATED', 'BOSS_READY', 'PEACEFUL', 'COOLDOWN', 'RECOVERY']);
  });
});

describe('はじまりと初回の襲来', () => {
  it('はじめの街には、施設も働く車もない', () => {
    const g = newGame();
    expect(g.sim.facilities.levels).toBe(0);
    expect(g.sim.traffic.vehicles.every((v) => v.role === 'civil' && v.kind !== 'bus')).toBe(true);
    expect(g.sim.people.list).toHaveLength(13);
    expect(g.sim.incidents.list).toHaveLength(0);
  });
  it('5〜10秒でボスが来て、30秒以内に帰り、ひとりだけが立っている', () => {
    const g = newGame();
    const t = until(g, (s) => s.phase === 'BOSS_INVASION', 12);
    expect(t).toBeGreaterThan(5); expect(t).toBeLessThan(10);
    expect(until(g, (s) => s.phase === 'DEVASTATED', 30)).toBeLessThan(25);
    const up = g.sim.people.list.filter((p) => p.state !== 'down');
    expect(up.map((p) => p.id)).toEqual([MAP.hero]);
    expect(g.sim.incidents.list).toHaveLength(MAP.wreck.length);
    for (const k of ['fire', 'building', 'road', 'tree', 'rescue']) expect(g.sim.incidents.list.some((i) => i.kind === k), k).toBe(true);
    expect(g.sim.traffic.vehicles.every((v) => v.frozen)).toBe(true);
  });
  it('襲来の途中で閉じても、同じ壊れ方から始まり、二度は来ない', () => {
    const g = newGame();
    until(g, (s) => s.phase === 'BOSS_INVASION', 12); step(g, 4);
    const open = g.map.open;
    g.reload();
    expect(g.sim.phase).toBe('DEVASTATED');
    expect(g.sim.incidents.list.map((i) => i.id).sort()).toEqual([...open].sort());
    step(g, 20);
    expect(g.map.epoch).toBe(1);
  });
});

describe('助ける・直す', () => {
  it('最初に勧めるのは、倒れている人。助けると起きて喜び、10コイン', () => {
    const g = ruined(), goal = g.sim.goal()!;
    expect(goal.type).toBe('rescue');
    const p = g.sim.people.get(Number(goal.id.split('|')[3]))!;
    g.sim.tap(`inc:${goal.id}`);
    expect(until(g, () => p.state === 'cheer', 20)).toBeLessThan(15);
    expect(g.coins).toBe(110);
    expect(g.map.open).not.toContain(goal.id);
  });
  it('次は建物を勧め、人が歩いて直しに行く', () => {
    const g = ruined(); g.sim.doGoal(); step(g, 15);
    const goal = g.sim.goal()!;
    expect(goal).toMatchObject({ type: 'repair', kind: 'building' });
    g.sim.doGoal(); step(g, 0.2);
    const i = g.sim.incidents.all.get(goal.id)!;
    expect(i).toMatchObject({ state: 'going', unit: null });
    expect(i.people.length).toBeGreaterThan(0);
    until(g, (s) => !s.incidents.all.has(goal.id), 40);
    expect(g.sim.props.get(goal.id.split('|')[3]!)!.state).toBe('standing');
    expect(g.coins).toBe(120);
  });
  it('1人目を助けている途中でも、次のおすすめは「なおす」に進む', () => {
    const g = newGame();
    until(g, (s) => s.phase === 'DEVASTATED', 60);
    g.sim.doGoal();
    step(g, 1);
    expect(g.sim.stats.rescued).toBe(0);
    expect(g.sim.goal()).toMatchObject({ type: 'repair', kind: 'building' });
  });
  it('何度押しても、1件は1件。報酬も1回', () => {
    const g = ruined(), x = g.sim.goal()!.id;
    for (let i = 0; i < 20; i++) g.sim.tap(`inc:${x}`);
    expect(g.sim.dispatch.queue).toHaveLength(1);
    step(g, 20);
    expect(g.coins).toBe(110);
  });
  it('頼まなければ、しばらくは勝手に直らない。長く放っておくと、ゆっくり直り始める', () => {
    const g = ruined(), n = g.sim.incidents.list.length;
    step(g, 40);
    expect(g.sim.incidents.list.length).toBe(n);
    expect(g.sim.hint).toBe(true);
    step(g, 80);
    expect(g.sim.incidents.list.length).toBeLessThan(n);
    expect(g.sim.incidents.list.length).toBeGreaterThan(n - 10);
  });
  it('直した状態は、開き直しても残る', () => {
    const g = ruined(); g.sim.doGoal(); step(g, 15);
    const n = g.sim.incidents.list.length;
    g.reload();
    expect(g.sim.incidents.list).toHaveLength(n);
    expect(g.sim.people.list.filter((p) => p.state !== 'down')).toHaveLength(2);
  });
});

describe('作業の割り当て', () => {
  it('人手が足りないと列で待ち、順番に全部終わる', () => {
    const g = ruined();
    const ask = g.sim.incidents.list.filter((i) => i.kind === 'tree' || i.kind === 'road').slice(0, 6).map((i) => i.id);
    for (const i of ask) g.sim.ask(i);
    step(g, 0.5);
    expect(g.sim.dispatch.queue).toHaveLength(5);
    until(g, (s) => ask.every((i) => !s.incidents.all.has(i)), 240);
    expect(g.coins).toBe(160);
  });
  it('事件の種類ごとに、専門の施設の車が向かう', () => {
    const want: Partial<Record<IncidentKind, string>> = { fire: 'fire', rescue: 'hospital', building: 'works', road: 'works', tree: 'works', jam: 'police', animal: 'police' };
    for (const [kind, fac] of Object.entries(want)) {
      const g = newGame(); levels(g, 1); g.sim.debugPhase('PEACEFUL');
      const i = g.sim.raise(kind as IncidentKind)!;
      g.sim.ask(i.id); step(g, 0.3);
      expect(i.unit, kind).toMatch(new RegExp(`^${fac}-`));
      expect(g.sim.facilities.units.filter((u) => u.incident === i.id)).toHaveLength(1);
    }
  });
  it('施設が育つほど、作業が短い（20 → 10 → 5 → 2秒）', () => {
    const work = [0, 1, 2, 3].map((n) => {
      const g = ruined(); for (const p of g.sim.people.list.slice(1)) g.sim.people.set(p, 'down');
      if (n) levels(g, n, ['works']);
      const x = id(g, 'houseN1'); g.sim.stats.repaired = 5; g.sim.ask(x);
      const i = g.sim.incidents.all.get(x)!;
      until(g, () => i.state === 'working', 40);
      return i.duration;
    });
    expect(work).toEqual([20, 10, 5, 2]);
  });
  it('車が着けなくても、時間切れで作業が始まる', () => {
    const g = ruined(); levels(g, 1, ['works']);
    const x = id(g, 'houseN1'), i = g.sim.incidents.all.get(x)!;
    g.sim.ask(x); step(g, 0.5);
    g.sim.facilities.units[0]!.v!.frozen = true;
    until(g, () => i.state === 'working', BALANCE.dispatch.travelTimeout + 5);
  });
});

describe('施設', () => {
  it('建てると、2.6秒後に完成して車が出てくる。強くすると、前の車も残る', () => {
    const g = ruined(); g.store.getState().mutate((s) => ({ ...s, coins: 200 }));
    expect(buyFacility(g.store, g.sim, 'police')).toBe(true);
    expect(buyFacility(g.store, g.sim, 'police')).toBe(false);
    expect(g.sim.facilities.units).toHaveLength(0);
    step(g, 3);
    expect(g.sim.facilities.units.map((u) => u.v?.kind)).toEqual(['patrol']);
    expect(buyFacility(g.store, g.sim, 'police')).toBe(true); step(g, 3);
    expect(buyFacility(g.store, g.sim, 'police')).toBe(true); step(g, 3);
    expect(g.sim.facilities.units.map((u) => u.v?.kind ?? 'heli')).toEqual(['patrol', 'patrol', 'bike', 'heli']);
    expect(buyFacility(g.store, g.sim, 'police')).toBe(false);
    expect(g.coins).toBe(50);
    g.reload();
    expect(g.sim.facilities.get('police').level).toBe(3);
  });
  it('止まっている施設は働かず、直すと元のレベルで動き出す', () => {
    const g = newGame(); levels(g, 3, ['fire']);
    g.sim.debugPhase('DEVASTATED');
    const f = g.sim.facilities.get('fire');
    expect(f.halted).toBe(true); expect(g.sim.facilities.active('fire')).toBe(0); expect(g.sim.canBuild('fire')).toBe(false);
    g.sim.ask(id(g, 'facility|fire'));
    until(g, () => !f.halted, 60);
    expect(g.sim.facilities.active('fire')).toBe(3);
  });
});

describe('再戦とパレード', () => {
  it('全部が最大でも、壊れた物が残っていれば始まらない', () => {
    const g = ruined(); levels(g, 3); step(g, 5);
    expect(g.sim.phase).not.toBe('BOSS_READY');
    for (const i of g.sim.incidents.list) g.sim.ask(i.id);
    until(g, (s) => s.phase === 'BOSS_READY', 120);
  });
  const ready = () => { const g = newGame(); levels(g, 3); g.sim.debugPhase('BOSS_READY'); return g; };
  it('押さなくても始まり、応援しなくても、みんなの協力で追い返す', () => {
    const g = ready(); let work = 0;
    until(g, (s) => s.phase === 'BOSS_BATTLE', BALANCE.ready.autoStart + 2);
    const t = until(g, (s) => s.phase === 'VICTORY_PARADE', 130, (s) => { work = Math.max(work, s.facilities.units.filter((u) => u.state === 'work' || u.state === 'patrol').length); });
    expect(t).toBeGreaterThan(25);
    expect(work).toBeGreaterThan(5);
    expect(g.map.bossWins).toBe(1);
  });
  it('応援すると早くなるが、連打しても変わらない', () => {
    const win = (every: number) => { const g = ready(); g.sim.startBattle(); let w = 0; return until(g, (s) => s.phase === 'VICTORY_PARADE', 130, (s) => { if (++w % every === 0) s.attack(); }); };
    const none = win(1e9), slow = win(15), mash = win(1);
    expect(slow).toBeLessThan(none);
    expect(slow - mash).toBeLessThan(12);
  });
  it('パレードは30〜60秒。働く車がそろい、終わると平和な街になる', () => {
    const g = ready(); g.sim.debugPhase('VICTORY_PARADE');
    until(g, (s) => !!s.parade, 5);
    expect(g.sim.parade!.vehicles).toHaveLength(10 + 4);
    const t = until(g, (s) => s.phase === 'PEACEFUL', 70);
    expect(t).toBeGreaterThan(30); expect(t).toBeLessThan(62);
    expect(g.map).toMatchObject({ phase: 'PEACEFUL', paradeDone: true });
    expect(g.map.gifts.sort()).toEqual([...MAP.gifts].sort());
    expect(g.sim.traffic.vehicles.some((v) => v.role === 'parade')).toBe(false);
  });
  it('パレードの途中で閉じたら、パレードの続きから。勝ちの数は増えず、最後まで見ると平和になる', () => {
    const g = ready(); g.sim.debugPhase('VICTORY_PARADE'); step(g, 10); g.reload(); step(g, 5);
    expect(g.sim.phase).toBe('VICTORY_PARADE'); expect(g.sim.parade).not.toBeNull();
    until(g, (s) => s.phase === 'PEACEFUL', 90); expect(g.map.bossWins).toBe(1);
    g.reload(); step(g, 5); expect(g.sim.phase).toBe('PEACEFUL');
  });
  it('平和な街では、何もしなくても事件が起きて、解決する', () => {
    const g = newGame(); levels(g, 3); g.sim.debugPhase('PEACEFUL');
    const a = g.sim.stats.rescued + g.sim.stats.repaired; let patrol = false;
    step(g, 300, (s) => { patrol ||= s.facilities.units.some((u) => u.state === 'patrol'); });
    expect(g.sim.stats.rescued + g.sim.stats.repaired).toBeGreaterThan(a + 4);
    expect(g.sim.incidents.list.length).toBeLessThanOrEqual(4);
    expect(patrol).toBe(true);
  });
});
