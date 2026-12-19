import { expect, it } from 'vitest';
import { kid, memoryStorage, newGame, noon, step } from './play';

it('落石で一般車の列ができても、呼ばれた車は通りぬける。落石が片づくと、一般車もまた走る', () => {
  noon();
  const g = newGame(1, memoryStorage(), 'yama'), play = kid(g, 12);
  let service = 0, waited = 0;
  while (g.sim.phase !== 'BOSS_READY') {
    expect(g.sim.time).toBeLessThan(1000);
    step(g, 1 / 15, play);
    for (const v of g.sim.traffic.vehicles) if (!v.frozen && !v.parked && !v.scripted) { if (v.role === 'civil') waited = Math.max(waited, v.stuck); else service = Math.max(service, v.stuck); }
  }
  expect(waited).toBeGreaterThan(14); expect(service).toBeLessThan(15);
  step(g, 20); expect(Math.max(...g.sim.traffic.vehicles.filter((v) => v.role === 'civil' && !v.parked && !v.frozen).map((v) => v.stuck))).toBeLessThan(15);
});
