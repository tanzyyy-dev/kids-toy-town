import { afterEach, describe, expect, it } from 'vitest';
import { clock } from '../game/core/clock';
import type { IncidentKind } from '../game/maps/types';
import { MAPS } from '../game/maps';
import type { Ship } from '../game/systems/sea/ship';
import { kid, memoryStorage, newGame, reach, step, until } from './play';

const port = (seed = 1, level = 0) => {
  const g = newGame(seed, memoryStorage(), 'minato');
  if (level) for (const f of g.sim.facilities.list) g.sim.debugLevel(f.def.id, level);
  return g;
};
const peace = (seed = 1, level = 0) => { const g = port(seed, level); g.sim.debugPhase('PEACEFUL'); step(g, 0.5); return g; };
afterEach(() => clock.reset());

/** 2つの船体が重なっているか（少しかすめるのは数えない） */
function overlap(a: Ship, b: Ship) {
  const sa = Math.sin(a.heading), ca = Math.cos(a.heading), sb = Math.sin(b.heading), cb = Math.cos(b.heading);
  for (const l of [-0.4, -0.2, 0, 0.2, 0.4]) for (const w of [-0.35, 0.35]) {
    const dx = a.x + sa * l * a.spec.length + ca * w * a.spec.width - b.x, dz = a.z + ca * l * a.spec.length - sa * w * a.spec.width - b.z;
    if (Math.abs(dx * sb + dz * cb) < b.spec.length * 0.4 && Math.abs(dx * cb - dz * sb) < b.spec.width * 0.35) return true;
  }
  return false;
}

describe('船の行き来', () => {
  it.each([1, 2])('10分間、陸に上がらず、重なり続けず、止まったままにならない（種 %i）', (seed) => {
    const g = peace(seed, 3), sea = g.sim.sea!, still = new Map<number, number>(), docked = new Set<number>(), touch = new Map<string, number>();
    let ashore = 0, longest = 0, joined = 0;
    step(g, 600, () => {
      for (const a of sea.ships) {
        // 船の中心は、いつも水の上
        expect(sea.inWater(a.x, a.z), `${a.kind} ${a.x.toFixed(1)},${a.z.toFixed(1)}`).toBe(true);
        if (!sea.inWater(a.x, a.z, a.spec.width * 0.35)) ashore++;
        if (a.state === 'dock') docked.add(a.id);
        const s = a.state === 'sail' && a.speed < 0.05 ? (still.get(a.id) ?? 0) + 1 : 0; still.set(a.id, s); longest = Math.max(longest, s);
        for (const b of sea.ships) if (b.id > a.id) { const k = `${a.id}x${b.id}`, t = overlap(a, b) ? (touch.get(k) ?? 0) + 1 : 0; touch.set(k, t); joined = Math.max(joined, t); }
      }
    });
    expect(ashore / 15).toBeLessThan(4); expect(longest / 15).toBeLessThan(15); expect(joined / 15).toBeLessThan(5);
    expect(sea.ships.filter((s) => s.berth && !docked.has(s.id))).toHaveLength(0);
  });
  it('海の事件には船が向かい、岸につけて解決し、自分の桟橋へ帰る', () => {
    for (const [kind, facility] of [['swim', 'rescue'], ['debris', 'guard'], ['boat', 'guard']] as const) {
      const g = peace(2, 3), i = g.sim.raise(kind)!;
      expect(i, kind).toBeTruthy(); g.sim.ask(i.id);
      let ship: Ship | undefined;
      until(g, (s) => !s.incidents.all.has(i.id) || s.incidents.all.get(i.id)!.state === 'done', 60, (s) => { const n = s.incidents.all.get(i.id)?.unit; ship ??= s.facilities.units.find((u) => u.id === n && u.facility === facility)?.ship ?? undefined; });
      expect(ship, kind).toBeTruthy();
      until(g, () => ship!.state === 'dock', 90);
    }
  });
});

describe('みなとタウンの事件', () => {
  const kinds = (Object.keys(MAPS.minato!.incidents) as IncidentKind[]).filter((k) => k !== 'facility');
  it('施設がなくても、どの事件も人の手で解決できる', () => {
    expect(kinds.length).toBeGreaterThanOrEqual(12);
    for (const kind of kinds) {
      const g = peace(3);
      const i = g.sim.raise(kind);
      if (!i) throw new Error(`起こせない: ${kind}`);
      const id = i.id; g.sim.ask(id);
      until(g, (s) => !s.incidents.all.has(id) || s.incidents.all.get(id)!.state === 'done', 120);
    }
  });
  it('いたずらこだこは、海から出て、ちょんとさわって、笑って帰る。タップすると、何もしないで帰る', () => {
    const g = peace(); until(g, (s) => s.stage('container') && !!s.squirt, 200);
    expect(g.sim.sea!.inWater(g.sim.squirt!.at.x, g.sim.squirt!.at.z)).toBe(true);
    expect(g.sim.incidents.list.some((i) => i.kind === 'container')).toBe(false);
    until(g, (s) => s.incidents.list.some((i) => i.kind === 'container'), 20);
    until(g, (s) => !s.squirt, 20);
    const h = peace(); until(h, (s) => s.stage('container') && !!s.squirt, 200);
    h.sim.tap('squirt'); until(h, (s) => !s.squirt, 20);
    expect(h.sim.incidents.list.some((i) => i.kind === 'container')).toBe(false);
  });
});

describe('タコポンと港', () => {
  it('海からだけ来て、最後に立っているのは1人。コインは減らず、毎回同じ壊れ方', () => {
    const run = (seed: number) => {
      const g = port(seed); until(g, (s) => !!s.encounter, 20);
      until(g, (s) => s.phase === 'DEVASTATED', 60, (s) => { const b = s.encounter?.boss; if (b?.onTray) expect(s.sea!.inWater(b.x, b.z)).toBe(true); });
      expect(g.sim.people.list.filter((p) => p.state !== 'down')).toHaveLength(1); expect(g.coins).toBe(100);
      return g.map.open.map((o) => o.split('|').slice(2).join('|')).sort();
    };
    expect(run(1)).toEqual(run(5));
  });
  it('1人だけでも、施設を建てずに全部直せる', () => {
    const g = port(1); reach(g, 'DEVASTATED', 99, 60);
    until(g, (s) => s.incidents.list.length === 0, 900, kid(g, 5, { build: false }));
    expect(g.coins).toBeGreaterThan(250);
  });
  it('パレードは海と陸の両方。終わると、船はふだんの位置へ戻る', () => {
    const g = port(1, 3); g.sim.debugPhase('VICTORY_PARADE'); step(g, 1);
    const line = [...g.sim.sea!.paradeLine], n = g.sim.sea!.ships.filter((s) => s.role !== 'parade').length;
    expect(line.length).toBeGreaterThanOrEqual(10); expect(g.sim.parade).toBeTruthy();
    const t = until(g, (s) => s.phase === 'PEACEFUL', 70, (s) => { for (const v of line) if (s.sea!.paradeLine.length) expect(s.sea!.inWater(v.x, v.z)).toBe(true); });
    expect(t).toBeGreaterThan(28); step(g, 1);
    expect(g.sim.sea!.ships).toHaveLength(n); expect(g.sim.sea!.ships.every((s) => !s.scripted && !s.hidden)).toBe(true);
  });
});
