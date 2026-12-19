import { afterEach, describe, expect, it } from 'vitest';
import { clock } from '../game/core/clock';
import type { IncidentKind } from '../game/maps/types';
import { MAPS } from '../game/maps';
import type { Aircraft, AirState } from '../game/systems/air/aircraft';
import type { AirNews } from '../game/systems/air/air';
import type { ToyTownSim } from '../game/sim';
import { kid, memoryStorage, newGame, reach, step, until } from './play';

const airport = (seed = 1, level = 0) => {
  const g = newGame(seed, memoryStorage(), 'sora');
  if (level) for (const f of g.sim.facilities.list) g.sim.debugLevel(f.def.id, level);
  return g;
};
const peace = (seed = 1, level = 0) => { const g = airport(seed, level); g.sim.debugPhase('PEACEFUL'); step(g, 0.5); return g; };
afterEach(() => clock.reset());

/** 機体の形を、胴と翼の点で表して、重なりを調べる */
const body = (a: Aircraft) => {
  const s = Math.sin(a.heading), c = Math.cos(a.heading), p: [number, number][] = [];
  for (const l of [-0.42, -0.2, 0, 0.2, 0.42]) p.push([a.x + s * l * a.spec.length, a.z + c * l * a.spec.length]);
  for (const w of [-0.4, 0.4]) p.push([a.x + c * w * a.spec.span, a.z - s * w * a.spec.span]);
  return p;
};
const overlap = (a: Aircraft, b: Aircraft) => Math.abs(a.y - b.y) < 0.9 && body(a).some(([x, z]) => body(b).some(([u, v]) => Math.hypot(x - u, z - v) < 0.75));
const RUNWAY: AirState[] = ['LINEUP', 'TAKEOFF', 'LANDING'];

/** 滑走路には1機だけ、駐機場も1か所に1機だけ */
function rules(s: ToyTownSim) {
  const air = s.air!, [x0, z0, x1, z1] = air.def.runway;
  const on = air.civil.filter((a) => !a.hidden && a.y < 0.3 && RUNWAY.includes(a.state) && a.x > x0 && a.x < x1 && a.z > z0 + 0.3 && a.z < z1);
  expect(on.length, on.map((a) => `${a.id}:${a.state}`).join()).toBeLessThanOrEqual(1);
  for (const a of on) expect(air.runway).toBe(a.id);
  const stands = air.civil.flatMap((a) => (a.stand === null ? [] : [a.stand]));
  expect(new Set(stands).size).toBe(stands.length);
  for (const a of air.civil) if (a.stand !== null && air.def.stands[a.stand]!.size === 'S') expect(a.spec.size).toBe('S');
}

describe('飛行機の行き来', () => {
  // 列の後ろで順番を待つ機や、西のはしで止まった機が重なっていた種も入れる
  it.each([[1, 0], [2, 3], [3, 3], [12, 3], [19, 3], [23, 0], [27, 0], [41, 3], [69, 0]])('おてつだいをしながら15分間、重ならず、滑走路と駐機場を取り合わず、止まったままにならない（種 %i・レベル %i）', (seed, level) => {
    const g = peace(seed, level), play = kid(g, 6); let jobs = 0; g.sim.on((e) => { if (e.type === 'reward' && e.amount >= 30) jobs++; });
    const air = g.sim.air!, seen = new Set<string>(), flights = new Map<number, number>(), still = new Map<number, number>();
    const pairs = new Map<string, number>(); let touch = 0, longest = 0, hold = 0;
    const news = air.onNews; air.onNews = (n, a) => { news(n, a); if (n === 'takeoff') flights.set(a.id, (flights.get(a.id) ?? 0) + 1); };
    step(g, 900, (s) => {
      play(); rules(s);
      for (const a of air.planes) {
        seen.add(a.state);
        const t = !a.parked && !a.hidden && a.state !== 'HOLD' && a.speed < 0.05 && air.field.taxi ? (still.get(a.id) ?? 0) + 1 : 0; still.set(a.id, t); longest = Math.max(longest, t);
        if (a.state === 'HOLD') hold = Math.max(hold, a.t);
        for (const b of air.planes) if (b.id > a.id && !a.hidden && !b.hidden && overlap(a, b)) { touch++; const k = [a, b].map((p) => `${p.kind}:${p.state}`).sort().join(' '); pairs.set(k, (pairs.get(k) ?? 0) + 1); }
      }
    });
    console.log(JSON.stringify({ seed, level, touch: touch / 15, longest: longest / 15, hold, flights: [...flights], pairs: [...pairs] }));
    for (const s of ['SERVICING', 'PUSHBACK', 'TAXI_OUT', 'HOLD', 'LINEUP', 'TAKEOFF', 'CLIMB', 'CRUISE', 'APPROACH', 'LANDING', 'TAXI_IN']) expect(seen, s).toContain(s);
    expect(touch, JSON.stringify([...pairs])).toBe(0); expect(jobs).toBeGreaterThan(3); expect(longest / 15).toBeLessThan(20); expect(hold).toBeLessThan(90);
    for (const a of air.civil) expect(flights.get(a.id) ?? 0, `${a.id}`).toBeGreaterThan(2);
  });
  it('誘導路がこわれて、滑走路の出口に機が止まっても、重ならない。直ると、また動きはじめる', () => {
    const g = peace(1), air = g.sim.air!; let hit = 0;
    // 西のはしへ押し出されたところで、誘導路がこわれる
    until(g, () => air.civil.some((a) => a.state === 'TAXI_OUT' && a.x < -13) && air.civil.some((a) => a.flying && a.state !== 'TAKEOFF'), 900);
    const out = air.civil.find((a) => a.state === 'TAXI_OUT' && a.x < -13)!, look = () => { for (const a of air.planes) for (const b of air.planes) if (b.id > a.id && !a.hidden && !b.hidden && overlap(a, b)) hit++; };
    let shut = 0;
    for (let n = 0; n < 5; n++) { g.sim.raise('taxiway', '3'); step(g, 12, () => { look(); if (!air.field.taxi) shut++; }); }
    expect(shut).toBeGreaterThan(60);
    until(g, () => out.flying, 180, look); step(g, 60, look);
    expect(hit).toBe(0);
  });
  it('滑走路がこわれると、離着陸が止まる。直すと、また順番に飛びはじめる', () => {
    const g = peace(1, 2), air = g.sim.air!, news: AirNews[] = [];
    step(g, 30); const i = until(g, (s) => !!s.incidents.list.some((x) => x.kind === 'runway') || !!s.raise('runway'), 90) >= 0 && g.sim.incidents.list.find((x) => x.kind === 'runway')!;
    expect(i).toBeTruthy(); step(g, 12);
    const on = air.onNews; air.onNews = (n, a) => { on(n, a); news.push(n); };
    // 直さないあいだは、だれも滑走路を使わない。空の飛行機は、まわって待つ
    g.sim.incidents.all.get((i as { id: string }).id)!.state === 'open' && step(g, 40, (s) => { if (s.incidents.all.has((i as { id: string }).id)) expect(s.air!.civil.some((a) => a.state === 'TAKEOFF')).toBe(false); });
    expect(news.filter((n) => n === 'takeoff' || n === 'touch')).toHaveLength(0);
    g.sim.ask((i as { id: string }).id);
    until(g, () => news.includes('takeoff') || news.includes('touch'), 90);
  });
  it('誘導路がこわれても、直せば動きだす', () => {
    const g = peace(2, 2); let n = 0;
    until(g, (s) => !!s.raise('taxiway'), 90); const i = g.sim.incidents.list.find((x) => x.kind === 'taxiway')!;
    step(g, 20, rules); g.sim.ask(i.id);
    const on = g.sim.air!.onNews; g.sim.air!.onNews = (k, a) => { on(k, a); if (k === 'push') n++; };
    until(g, () => n > 0, 120, rules);
  });
  it('こわれた飛行機は飛ばない。直すと、また飛ぶ', () => {
    const g = peace(3, 1); until(g, (s) => !!s.raise('plane'), 60);
    const a = g.sim.air!.civil.find((x) => x.broken)!; expect(a.parked).toBe(true);
    step(g, 20, () => expect(a.parked).toBe(true));
    g.sim.ask(g.sim.incidents.list.find((x) => x.kind === 'plane')!.id);
    until(g, () => !a.broken, 90); until(g, () => a.state === 'TAKEOFF', 150);
  });
});

describe('そらタウンの事件', () => {
  const kinds = (Object.keys(MAPS.sora!.incidents) as IncidentKind[]).filter((k) => k !== 'facility');
  it.each(kinds)('施設がなくても、人の手で解決できる：%s', (kind) => {
    const g = peace(3);
    until(g, (s) => !!s.raise(kind), 90);
    const id = g.sim.incidents.list.find((i) => i.kind === kind)!.id; g.sim.ask(id);
    until(g, (s) => !s.incidents.all.has(id) || s.incidents.all.get(id)!.state === 'done', 120);
  });
  it('全部の施設が最大なら、どの事件にも車かヘリが向かい、帰ってくる', () => {
    for (const kind of kinds) {
      const g = peace(2, 3); until(g, (s) => !!s.raise(kind), 90);
      const id = g.sim.incidents.list.find((i) => i.kind === kind)!.id; g.sim.ask(id);
      until(g, (s) => !s.incidents.all.has(id) || s.incidents.all.get(id)!.state === 'done', 60);
    }
  });
});

describe('ソラポッポと空港', () => {
  it('空から来て、滑走路におりる。最後に立っているのは1人。コインは減らず、毎回同じ壊れ方', () => {
    const run = (seed: number) => {
      const g = airport(seed); until(g, (s) => !!s.encounter, 20); let high = 0, low = 99;
      const t = until(g, (s) => s.phase === 'DEVASTATED', 60, (s) => { const b = s.encounter?.boss; if (!b) return; high = Math.max(high, b.y); if (b.y < low) { low = b.y; if (b.y < 0.1) expect(Math.abs(b.z - 15.7)).toBeLessThan(2.5); } });
      expect(high).toBeGreaterThan(9); expect(low).toBeLessThan(0.1); expect(t).toBeLessThan(20);
      expect(g.sim.people.list.filter((p) => p.state !== 'down')).toHaveLength(1); expect(g.coins).toBe(100);
      expect(g.sim.air!.planes.every((a) => a.parked || a.state === 'AWAY')).toBe(true);
      return g.map.open.map((o) => o.split('|').slice(2).join('|')).sort();
    };
    expect(run(1)).toEqual(run(5));
  });
  it('1人だけでも、施設を建てずに全部直せる。滑走路が直ると、飛行機が飛ぶ', () => {
    const g = airport(1); reach(g, 'DEVASTATED', 99, 60);
    until(g, (s) => s.incidents.list.length === 0, 900, kid(g, 5, { build: false }));
    expect(g.coins).toBeGreaterThan(250);
    const up = new Set<number>(); step(g, 120, (s) => { for (const a of s.air!.civil) if (a.flying) up.add(a.id); });
    expect(up.size).toBe(5);
  });
  it('いたずら小鳥は、空から来て、ちょんとつついて帰る。タップすると、何もしないで帰る', () => {
    const bags = (s: ToyTownSim) => s.incidents.list.filter((i) => i.kind === 'plane').map((i) => i.id).join();
    const visit = () => { const g = peace(); until(g, (s) => s.stage('plane') && !!s.squirt, 200); return { g, before: bags(g.sim) }; };
    const { g, before } = visit();
    until(g, (s) => bags(s) !== before, 20); until(g, (s) => !s.squirt, 20);
    const { g: h, before: same } = visit();
    h.sim.tap('squirt'); until(h, (s) => !s.squirt, 20);
    expect(bags(h.sim)).toBe(same);
  });
});

describe('航空ショー', () => {
  it.each([0, 3])('地上の行進と空のショーがいっしょに進み、終わると、ふだんの空港へ戻る（レベル %i）', (level) => {
    const g = airport(1, level); g.sim.debugPhase('VICTORY_PARADE'); step(g, 1);
    const air = g.sim.air!; expect(g.sim.parade).toBeTruthy(); expect(air.show).toBeTruthy();
    const pairs = new Map<string, number>(); let most = 0, smoke = 0, touch = 0; const up = new Set<number>();
    const t = until(g, (s) => s.phase === 'PEACEFUL', 70, () => {
      const fly = air.planes.filter((a) => a.flying && !a.hidden); most = Math.max(most, fly.length); smoke = Math.max(smoke, fly.filter((a) => a.smoke).length);
      for (const a of fly) { if (a.role === 'civil') up.add(a.id); for (const b of fly) if (b.id > a.id && overlap(a, b)) { touch++; const k = `${a.id}${a.kind} ${b.id}${b.kind}`; pairs.set(k, (pairs.get(k) ?? 0) + 1); } }
    }); console.log(JSON.stringify([...pairs]));
    expect(t).toBeGreaterThan(28); expect(t).toBeLessThan(45); expect(most).toBeGreaterThanOrEqual(8); expect(smoke).toBeGreaterThanOrEqual(5); expect(up.size).toBe(5); expect(touch / 15).toBeLessThan(1);
    expect(air.show).toBeNull(); expect(air.planes).toHaveLength(5); step(g, 60, rules);
    expect(air.civil.every((a) => a.state !== 'SHOW')).toBe(true);
  });
  it('ショーの途中で30分たっても、飛行機は片づき、復興から始められる', () => {
    const g = airport(1, 1); g.sim.debugPhase('VICTORY_PARADE'); step(g, 10); g.sim.suspend();
    const h = newGame(2, g.storage, 'sora'); expect(h.sim.air!.planes).toHaveLength(5); step(h, 5, rules);
  });
});
