import { describe, expect, it } from 'vitest';
import { nodeDef, NODES, POIS } from '../game/config/layout';
import { curve, Path } from '../game/systems/traffic/path';
import { findRoute, getLane, LANES, neighbors, POI_MAP, turnPath, type LaneId } from '../game/systems/traffic/roadGraph';
import { SignalController } from '../game/systems/traffic/signals';
import { TrafficSystem } from '../game/systems/traffic/traffic';
import { Rng } from '../utils/math';

describe('経路', () => {
  it('弧長どおりに進み、進行方向を向く', () => {
    const p = new Path([{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 3, z: 4 }]);
    expect(p.length).toBe(7);
    expect(p.sample(1.5)).toMatchObject({ x: 1.5, z: 0, heading: Math.PI / 2 });
    expect(p.sample(5)).toMatchObject({ x: 3, z: 2, heading: 0 });
    expect(p.slice(1, 6).length).toBeCloseTo(5);
  });
  it('曲線は始点と終点の向きに沿う', () => {
    const c = curve({ x: 0, z: 0, heading: 0 }, { x: 2, z: 2, heading: Math.PI / 2 }, 40);
    expect(c.sample(0.01).heading).toBeCloseTo(0, 1);
    expect(c.sample(c.length - 0.01).heading).toBeCloseTo(Math.PI / 2, 1);
  });
  it('左側通行になっている', () => {
    // 東へ向かう車線は、中心線より北（-z）側
    expect(getLane('w', 'c').path.sample(1).z).toBeLessThan(0);
    expect(getLane('c', 'w').path.sample(1).z).toBeGreaterThan(0);
  });
  it('曲がる経路は、前後の車線と切れ目なくつながる', () => {
    for (const l of LANES.values()) for (const n of neighbors(l.to, true)) {
      if (n === l.from) continue;
      const t = turnPath(l.from, l.to, n), end = l.path.sample(l.path.length), out = getLane(l.to, n).path.sample(0);
      expect(Math.hypot(t.sample(0).x - end.x, t.sample(0).z - end.z)).toBeLessThan(1e-6);
      expect(Math.hypot(t.sample(t.length).x - out.x, t.sample(t.length).z - out.z)).toBeLessThan(1e-6);
    }
  });
  it('どの車線からどの車線へも、Uターンせずに行ける', () => {
    const inner = [...LANES.values()].filter((l) => !nodeDef(l.from).outside && !nodeDef(l.to).outside);
    for (const a of inner) for (const b of inner) {
      const r = findRoute(a.id, b.id);
      expect(r, `${a.id} → ${b.id}`).not.toBeNull();
      for (let i = 2; i < r!.length; i++) expect(r![i]).not.toBe(r![i - 2]);
    }
  });
  it('立ち寄り先の出入り口は、車線の上にある', () => {
    for (const def of POIS) {
      const p = POI_MAP.get(def.id)!, lane = LANES.get(p.laneId)!.path;
      expect(def.leaveAt).toBeGreaterThanOrEqual(0);
      expect(def.rejoinAt).toBeLessThanOrEqual(lane.length);
    }
  });
});

describe('信号', () => {
  it('南北と東西が同時に青や黄にならない', () => {
    const s = new SignalController('c');
    const froms = neighbors('c');
    for (let i = 0; i < 4000; i++) {
      s.update(0.02);
      if (i % 170 === 0) s.press();
      const open = froms.filter((f) => s.lampFor(f) !== 'red');
      const axes = new Set(open.map((f) => (nodeDef(f).x === nodeDef('c').x ? 'ns' : 'ew')));
      expect(axes.size).toBeLessThanOrEqual(1);
    }
  });
  it('タップすると切り替わる', () => {
    const s = new SignalController('c');
    expect(s.lampFor('n')).toBe('green');
    s.press(); s.update(0.01);
    expect(s.lampFor('n')).toBe('yellow');
  });
});

describe('車の走行', () => {
  const run = (t: TrafficSystem, sec: number, each: () => void = () => {}) => { for (let i = 0; i < sec * 60; i++) { t.update(1 / 60); each(); } };
  it('道から外れず、瞬間移動もしない', () => {
    const t = new TrafficSystem(new Rng(7));
    const cars = (['mini', 'sedan', 'van', 'taxi', 'dump'] as const).map((k) => t.spawnCivil(k, '#fff'));
    const last = new Map(cars.map((c) => [c.id, { x: c.x, z: c.z }]));
    let traveled = 0;
    run(t, 120, () => {
      for (const c of cars) {
        const p = last.get(c.id)!, d = Math.hypot(c.x - p.x, c.z - p.z);
        expect(d).toBeLessThan(0.15);
        traveled += d;
        last.set(c.id, { x: c.x, z: c.z });
        expect(Math.abs(c.x)).toBeLessThan(16.5);
        expect(Math.abs(c.z)).toBeLessThan(16.5);
      }
    });
    expect(traveled / cars.length).toBeGreaterThan(90);
  });
  it('赤信号では停止線の手前で止まり、青になると進む', () => {
    const t = new TrafficSystem(new Rng(1));
    const car = t.create('sedan', 'civil');
    const lane = getLane('w', 'c');
    car.legs = [{ path: lane.path, kind: 'lane', from: 'w', to: 'c', laneId: lane.id, endsAtNode: true }];
    car.s = 1;
    run(t, 6);
    expect(t.signals.get('c')!.lampFor('w')).toBe('red');
    expect(car.speed).toBeLessThan(0.05);
    expect(car.x).toBeLessThan(NODES.c.x - 2.7);
    run(t, 14);
    expect(car.legs[0]!.from === 'w' && car.legs[0]!.kind === 'lane').toBe(false);
  });
  it('道をふさぐ動物の手前で止まる', () => {
    const t = new TrafficSystem(new Rng(1));
    const car = t.create('mini', 'civil');
    const lane = getLane('nw', 'n');
    car.legs = [{ path: lane.path, kind: 'lane', from: 'nw', to: 'n', laneId: lane.id, endsAtNode: true }];
    t.obstacles = [{ x: -5, z: -11, radius: 2.3, ignoreId: null }];
    run(t, 8);
    expect(car.speed).toBeLessThan(0.05);
    expect(car.x).toBeLessThan(-7.3);
  });
  it('フレームレートが違っても、ほぼ同じだけ進む', () => {
    const go = (fps: number) => {
      const t = new TrafficSystem(new Rng(3));
      const c = t.create('mini', 'service');
      t.travel(c, 'w>nw' as LaneId, 1, 'nw>n' as LaneId, 8, () => {});
      for (let i = 0; i < fps * 2; i++) t.update(1 / fps);
      return c.x + c.z;
    };
    expect(Math.abs(go(30) - go(120))).toBeLessThan(0.4);
  });
});
