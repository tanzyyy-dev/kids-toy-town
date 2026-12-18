import { beforeEach, expect, it } from 'vitest';
import { BALANCE } from '../game/config/balance';
import { clock } from '../game/core/clock';
import { MAPS } from '../game/maps';
import { withMap } from '../game/systems/economy/economy';
import { kid, memoryStorage, newGame, until } from './play';

const PORT = MAPS.minato!, full = Object.fromEntries(PORT.facilities.map((f) => [f.id, 3]));
beforeEach(() => clock.reset());

it('みなとタウン：施設が育っているほど、次の復興が早い', () => {
  const recover = (facilities: Record<string, number>) => {
    clock.reset();
    const g = newGame(3, memoryStorage(), 'minato');
    g.store.getState().mutate((s) => withMap(s, { facilities, phase: 'PEACEFUL', stats: { rescued: 9, repaired: 9, built: 9 } }));
    clock.shift(BALANCE.session.play + 1000); g.store.getState().endSession(); clock.shift(BALANCE.session.rest); g.reload();
    const n = g.sim.incidents.list.length;
    return until(g, (s) => s.incidents.list.filter((i) => Number(i.id.split('|')[1]) < n).length === 0, 900, kid(g, 6, { build: false }));
  };
  const hand = recover({}), max = recover(full);
  console.log(JSON.stringify({ map: 'minato', recoverByHand: Math.round(hand), recoverMax: Math.round(max) }));
  expect(max).toBeLessThan(hand * 0.8);
});

it('みなとタウン：30分＋休憩を3回くり返しても、育てたものは減らず、毎回また追い返せる', () => {
  const g = newGame(4, memoryStorage(), 'minato');
  let coins = 0;
  for (let n = 1; n <= 3; n++) {
    until(g, (s) => s.ended, 1900, kid(g, 5));
    expect(g.sim.facilities.list.every((f) => f.level === 3)).toBe(true);
    expect(g.coins).toBeGreaterThanOrEqual(coins); coins = g.coins;
    expect(g.map.bossWins).toBe(n);
    clock.shift(BALANCE.session.rest); g.reload();
    expect(g.sim.phase).toBe('DEVASTATED');
  }
  expect(g.sim.sea!.ships.filter((s) => s.role === 'service')).toHaveLength(PORT.facilities.flatMap((f) => f.levels.flatMap((l) => l.ships ?? [])).length);
});
