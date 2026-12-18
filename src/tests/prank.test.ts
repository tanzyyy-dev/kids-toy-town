import { describe, expect, it } from 'vitest';
import type { IncidentKind } from '../game/maps/types';
import { newGame, step, until } from './play';

const calm = (seed = 1, police = 0) => { const g = newGame(seed); if (police) g.sim.debugLevel('police', police); g.sim.debugPhase('PEACEFUL'); step(g, 0.5); return g; };
const begin = (g: ReturnType<typeof calm>, kind: IncidentKind) => until(g, (s) => s.stage(kind), 30);
const has = (g: ReturnType<typeof calm>, kind: IncidentKind) => g.sim.incidents.list.some((i) => i.kind === kind);

describe('事件の前の寸劇', () => {
  it.each(['tree', 'building', 'road'] as const)('%s：猫か犬が駆けこんで倒し、すぐに逃げていく', (kind) => {
    for (const seed of [1, 2, 3, 4]) {
      const g = calm(seed); begin(g, kind);
      expect(g.sim.animal!.phase).toBe('dash');
      expect(has(g, kind)).toBe(false);
      const t = until(g, () => has(g, kind), 12);
      expect(t).toBeGreaterThan(1.5);
      expect(until(g, (s) => !s.animal || s.animal.phase === 'gone', 12)).toBeLessThan(10);
    }
  });
  it('火事：いたずら者がしのび寄って火をつけ、いなくなる。警察署がなければ、だれも追わない', () => {
    for (const seed of [1, 2, 3, 4]) {
      const g = calm(seed); begin(g, 'fire');
      let sneaked = false, chased = false;
      until(g, () => has(g, 'fire'), 25, (s) => { sneaked ||= s.rascal?.stage === 'sneak'; });
      expect(sneaked).toBe(true);
      until(g, (s) => !s.rascal, 20, (s) => { chased ||= !!s.rascal?.officer; });
      expect(chased).toBe(false);
      expect(g.sim.people.guests).toHaveLength(0);
    }
  });
  it('警官が近くにいれば追いかけるが、必ず逃げ切られ、そのあとは持ち場に戻る', () => {
    let chases = 0, cars = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const g = calm(seed, 2); begin(g, 'fire');
      let seen = false, car = false;
      until(g, () => has(g, 'fire'), 25);
      until(g, (s) => !s.rascal, 25, (s) => { seen ||= !!s.rascal?.officer; car ||= s.facilities.units.some((u) => u.facility === 'police' && u.state === 'patrol'); });
      if (seen) chases++;
      if (car) cars++;
      step(g, 4);
      expect(g.sim.people.list.some((p) => p.task === 'chase')).toBe(false);
    }
    expect(chases).toBeGreaterThan(0); expect(cars).toBeGreaterThan(0);
  });
  it('途中でタップすると、びっくりして何もせずに逃げる', () => {
    const g = calm(); begin(g, 'fire'); until(g, (s) => s.rascal!.stage === 'sneak', 20);
    g.sim.tap('rascal'); until(g, (s) => !s.rascal, 20);
    expect(has(g, 'fire')).toBe(false);
    const d = calm(); begin(d, 'building'); step(d, 1);
    d.sim.tap('animal'); until(d, (s) => !s.animal, 20);
    expect(has(d, 'building')).toBe(false);
  });
  it('寸劇の途中で場面が変わっても、事件や役者が残らない', () => {
    const g = calm(); begin(g, 'fire'); begin(g, 'tree');
    g.sim.debugPhase('BOSS_READY'); step(g, 20);
    expect(g.sim.rascal).toBeNull(); expect(g.sim.animal).toBeNull(); expect(g.sim.incidents.list).toHaveLength(0);
  });
});
