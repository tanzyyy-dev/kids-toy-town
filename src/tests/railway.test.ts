import { afterEach, describe, expect, it } from 'vitest';
import { clock } from '../game/core/clock';
import type { IncidentKind } from '../game/maps/types';
import type { ToyTownSim } from '../game/sim';
import { memoryStorage, newGame, reach, step, until, type Game } from './play';

const town = (seed = 1, level = 0) => {
  const g = newGame(seed, memoryStorage(), 'yama');
  if (level) for (const f of g.sim.facilities.list) g.sim.debugLevel(f.def.id, level);
  return g;
};
const peace = (seed = 1, level = 0) => { const g = town(seed, level); g.sim.debugPhase('PEACEFUL'); step(g, 0.5); return g; };
const rail = (g: Game) => g.sim.railway!;
afterEach(() => clock.reset());

/** 線路の上にいるものすべての、車体のまんなか。id が同じものは同じ編成 */
const bodies = (s: ToyTownSim) => [
  ...s.railway!.trains.flatMap((t) => t.spec.cars.map((o) => ({ id: `t${t.id}`, half: 1.2, ...t.pose(o) }))),
  ...s.railway!.cars.map((c) => ({ id: `c${c.id}`, half: c.spec.length / 2, ...c.pose })),
];
/** 2つの車体が重なっているか（前後3か所の円で見る） */
const hit = (a: { x: number; z: number; heading: number; half: number }, b: typeof a) => {
  if (Math.hypot(a.x - b.x, a.z - b.z) > 4) return false;
  const pts = (o: typeof a) => [-0.75, 0, 0.75].map((k) => ({ x: o.x + Math.sin(o.heading) * k * o.half, z: o.z + Math.cos(o.heading) * k * o.half }));
  return pts(a).some((p) => pts(b).some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 1.25));
};

describe('山の鉄道', () => {
  it.each([1, 2, 3])('15分間、ぶつからず、はみ出さず、止まったままにならない（種 %i）', (seed) => {
    const g = peace(seed, 3), R = rail(g), visits = new Map<string, number>(), wait = new Map<number, number>(), was = new Map<number, number | null>(), used = new Set<string>();
    let longest = 0, carHits = 0, jump = 0, car = 0;
    const before = new Map<number, { x: number; z: number }>();
    step(g, 900, (s) => {
      const all = bodies(s);
      for (const a of all) for (const b of all) if (a.id < b.id) expect(hit(a, b), `${a.id} ${b.id} ${a.x.toFixed(1)},${a.z.toFixed(1)}`).toBe(false);
      for (const t of R.trains) {
        const p = t.pose(0), q = before.get(t.id); before.set(t.id, { x: p.x, z: p.z });
        if (q) jump = Math.max(jump, Math.hypot(p.x - q.x, p.z - q.z));
        // 区間には1編成だけ
        if (t.at === null) { expect(R.holder[t.sec]).toBe(t); expect(t.dir === 1 || !R.field.open.every(Boolean) || t.left < 80).toBe(true); }
        if (t.at !== null && was.get(t.id) === null) visits.set(`${t.id}@${t.at}`, (visits.get(`${t.id}@${t.at}`) ?? 0) + 1);
        was.set(t.id, t.at);
        const w = t.speed < 0.05 ? (wait.get(t.id) ?? 0) + 1 / 15 : 0; wait.set(t.id, w); longest = Math.max(longest, w);
        for (const v of s.traffic.vehicles) if (!v.hidden && !v.parked && s.traffic.onCrossing(v)) for (const o of t.spec.cars) { const c = t.pose(o); if (Math.hypot(c.x - v.x, c.z - v.z) < 1.6) carHits++; }
      }
      for (const c of R.cars) if (c.state !== 'home') used.add(c.kind);
      for (const v of s.traffic.vehicles) if (v.role === 'civil') car = Math.max(car, v.stuck);
    });
    console.log(JSON.stringify({ seed, visits: [...visits], longest: Math.round(longest), carHits, jump, car, used: [...used] }));
    // どちらの列車も、どちらの駅にも、何度も止まって、また出発する
    for (const t of R.trains) for (const at of [0, 1]) expect(visits.get(`${t.id}@${at}`) ?? 0).toBeGreaterThan(6);
    expect(longest).toBeLessThan(75); expect(jump).toBeLessThan(0.4); expect(carHits).toBe(0);
  });

  it('遮断機が下りているあいだ、車は線の手前で待ち、上がると走りだす', () => {
    const g = peace(4, 1), R = rail(g), waited = new Set<number>(), passed = new Set<number>();
    step(g, 420, (s) => {
      for (const v of s.traffic.vehicles) {
        if (v.role !== 'civil' || Math.abs(v.x + 9.8) > 8) continue;
        const n = Math.abs(v.z + 0.7) < 1.5 ? 0 : Math.abs(v.z - 8) < 1.5 ? 1 : -1;
        if (n >= 0 && R.closing[n] && v.speed < 0.05) waited.add(v.id);
        if (waited.has(v.id) && Math.abs(v.x + 9.8) < 1 && v.speed > 0.5) passed.add(v.id);
      }
    });
    expect(waited.size).toBeGreaterThan(0); expect(passed.size).toBeGreaterThan(0);
  });

  it('線路がこわれると、その区間には入らない。もう片方の区間で行き来し、直すとまた一周する', () => {
    const g = peace(1), R = rail(g);
    until(g, () => !R.busy(0), 60);
    const i = g.sim.raise('track', '2')!;
    expect(i).toBeTruthy();
    const way = new Set<number>(), secs = new Set<number>();
    step(g, 0.2);
    // だれも直さないように、事件だけ止めておく
    i.t = -999;
    g.sim.incidents.set(i, 'open'); i.t = -999;
    step(g, 80, () => { for (const t of R.trains) if (t.at === null) { secs.add(t.sec); way.add(t.dir); } expect(R.holder[0]).toBe(null); });
    expect([...secs]).toEqual([1]); expect(way.size).toBe(2);
    g.sim.ask(i.id);
    until(g, (s) => !s.incidents.all.has(i.id), 60);
    until(g, () => R.trains.some((t) => t.at === null && t.sec === 0 && t.dir === 1), 60);
  });

  it('鉄橋・駅・踏切は、人の手だけでも直せる', () => {
    for (const [kind, target] of [['bridge', 'bridge'], ['station', 'stationB'], ['crossing', 'gateM1'], ['track', '0'], ['track', '1'], ['ropeway', 'ropeway']] as const) {
      const g = peace(2);
      until(g, (s) => { const i = s.raise(kind, target); if (i && (kind === 'ropeway' || !rail(g).busy(target === '0' ? 1 : 0))) return true; if (i) s.incidents.remove(i); return false; }, 60);
      const i = g.sim.incidents.find(kind, target)!;
      g.sim.ask(i.id);
      const t = until(g, (s) => !s.incidents.all.has(i.id), 90);
      expect(i.unit, kind).toBe(null); expect(t, kind).toBeLessThan(60);
    }
  });

  it('作業車が線路を通って現場へ行き、直して、車庫へ帰り、列車がまた走る', () => {
    for (const [level, kind, target] of [[1, 'track', '2'], [2, 'track', '0'], [3, 'bridge', 'bridge'], [3, 'crossing', 'gateF2'], [3, 'station', 'stationA']] as const) {
      const g = peace(3); g.sim.debugLevel('railway', level);
      const R = rail(g), sec = R.sectionOf(kind === 'track' ? 'road' : 'prop', target)!;
      until(g, () => !R.busy(sec), 60);
      const i = g.sim.raise(kind, target)!; g.sim.ask(i.id);
      let near = 99; const used = new Set<string>();
      until(g, (s) => !s.incidents.all.has(i.id), 90, () => { for (const c of R.cars) if (c.state === 'work') { used.add(c.kind); near = Math.min(near, Math.hypot(c.x - i.x, c.z - i.z)); } });
      expect(used.size, `${kind} ${target}`).toBe(1); expect(near).toBeLessThan(6.6);
      until(g, (s) => R.cars.every((c) => c.state === 'home') && s.facilities.units.filter((u) => u.rail).every((u) => u.state === 'home'), 60);
      until(g, () => R.trains.some((t) => t.at === null && t.sec === sec), 60);
    }
  });

  it('手前がこわれていて作業車が通れないときは、人が直す', () => {
    const g = peace(5, 1), R = rail(g);
    until(g, () => !R.busy(0), 60);
    g.sim.raise('track', '2'); const far = g.sim.raise('track', '1')!;
    step(g, 0.1);
    expect(R.canReach(R.cars[0]!, far)).toBe(false);
    until(g, (s) => !s.incidents.list.some((i) => i.kind === 'track'), 90);
  });

  it('ロープウェイは往復し、こわれるとその場で止まり、直すとまた動く', () => {
    const g = peace(1), W = g.sim.ropeway!, ends = new Set<string>();
    step(g, 60, () => { if (W.parked) ends.add(W.k < 0.5 ? 'low' : 'high'); });
    expect(ends.size).toBe(2);
    until(g, () => W.moving && W.k > 0.3 && W.k < 0.7, 40);
    const i = g.sim.raise('ropeway')!; step(g, 2.5);
    const k = W.k; step(g, 0.5); expect(W.k).toBeCloseTo(k, 2); expect(W.k).toBeGreaterThan(0.1);
    g.sim.ask(i.id); until(g, (s) => !s.incidents.all.has(i.id), 60);
    step(g, 3); expect(W.k).not.toBeCloseTo(k, 1);
  });
});

describe('やまタウンの物語', () => {
  it('襲来では、列車もゴンドラも駅で止まってから壊れる。はじめての「なおす」で列車が走りだす', () => {
    for (const seed of [1, 2, 3, 4]) {
      const g = town(seed), R = rail(g), W = g.sim.ropeway!, sfx: string[] = [];
      g.sim.on((e) => { if (e.type === 'sfx') sfx.push(e.name); });
      const took = until(g, (s) => s.phase === 'BOSS_INVASION', 20) + until(g, (s) => s.phase === 'DEVASTATED', 60, (s) => {
        for (const t of R.trains) if (t.at === null) expect(s.cracks.some((c, i) => c > 0 && R.sectionOf('road', String(i)) === t.sec)).toBe(false);
      });
      expect(took).toBeLessThan(35);
      expect(g.sim.incidents.list).toHaveLength(36);
      expect(R.trains.every((t) => t.at !== null)).toBe(true); expect(W.k < 0.02 || W.k > 0.98).toBe(true);
      expect(R.field.open).toEqual([false, false]);
      const first = g.sim.doGoal()!; expect(first.kind).toBe('rescue');
      until(g, (s) => { const n = s.goal(); return n?.type === 'repair'; }, 40);
      expect(g.sim.goal()).toMatchObject({ kind: 'track' });
      sfx.length = 0;
      const id = g.sim.doGoal()!.id; expect(id.endsWith('track|0')).toBe(true);
      until(g, (s) => !s.incidents.all.has(id), 60);
      expect(until(g, () => R.trains.some((t) => t.at === null), 30)).toBeLessThan(12);
      expect(sfx).toContain('train'); expect(sfx).toContain('cheer');
    }
  });
  it('施設を建てなくても、すべて人の手で直せる', () => {
    const g = town(2);
    reach(g, 'DEVASTATED', 99, 60);
    until(g, (s) => !s.incidents.pending.length || s.incidents.pending.every((i) => Number(i.id.split('|')[1]) >= 36), 900, (s) => { for (const i of s.incidents.open) s.incidents.request(i.id, 'user'); });
  });
  it('パレードでは、記念列車と作業車が輪を進み、終わると、いつもの運行に戻る', () => {
    const g = town(1, 3); g.sim.debugPhase('VICTORY_PARADE');
    until(g, (s) => !!s.parade, 5);
    const R = rail(g); let hits = 0; const t0 = R.trains[0]!.s;
    until(g, (s) => s.phase === 'PEACEFUL', 70, (s) => { if (!s.parade) return; const all = bodies(s); for (const a of all) for (const b of all) if (a.id < b.id && hit(a, b)) hits++; for (const v of s.parade.vehicles) for (const b of all) if (Math.hypot(v.x - b.x, v.z - b.z) < 1.8) hits++; });
    expect(hits).toBe(0); expect(Math.abs(R.trains[0]!.s - t0)).toBeGreaterThan(1);
    expect(R.cars).toHaveLength(3); expect(R.festive).toBe(false);
    step(g, 30); expect(R.trains.some((t) => t.speed > 1)).toBe(true);
  });
  it('おてつだい3つは、どれも専門の施設が向かって終わる。人だけでもできる', () => {
    for (const level of [0, 3]) ([ 'welcome', 'loading', 'plant' ] as IncidentKind[]).forEach((kind, n) => {
      const g = peace(1, level), i = g.sim.raise(kind, String(n))!;
      g.sim.ask(i.id); const t = until(g, (s) => !s.incidents.all.has(i.id), 120);
      if (level) expect(i.unit, kind).toBeTruthy(); else expect(i.unit).toBe(null);
      expect(t, kind).toBeLessThan(level ? 45 : 90);
    });
  });
});
