import { beforeEach, expect, it } from 'vitest';
import { BALANCE } from '../game/config/balance';
import { clock } from '../game/core/clock';
import { MAP } from '../game/maps';
import { withMap } from '../game/systems/economy/economy';
import { kid, newGame, step, until } from './play';

const full = Object.fromEntries(MAP.facilities.map((f) => [f.id, 3]));
beforeEach(() => clock.reset());

it('施設を建てなくても、人の手だけで全部直せる', () => {
  const g = newGame(5);
  until(g, (s) => s.phase === 'RECOVERY' && !s.incidents.list.some((i) => i.id.startsWith('1|') && Number(i.id.split('|')[1]) < MAP.wreck.length), 900, kid(g, 6, { build: false }));
  expect(g.sim.facilities.levels).toBe(0);
  expect(g.coins).toBeGreaterThanOrEqual(100 + MAP.wreck.length * 10);
});

it('何も触らなくても、壊れた物は少しずつ直っていく', () => {
  const g = newGame(6);
  step(g, 900);
  expect(g.sim.incidents.list.filter((i) => Number(i.id.split('|')[1]) < MAP.wreck.length).length).toBeLessThan(8);
});

it('施設が育っているほど、次の復興が早い', () => {
  const recover = (facilities: Record<string, number>) => {
    clock.reset();
    const g = newGame(3);
    g.store.getState().mutate((s) => withMap(s, { facilities, phase: 'PEACEFUL', stats: { rescued: 9, repaired: 9, built: 9 } }));
    clock.shift(BALANCE.session.play + 1000); g.store.getState().endSession(); clock.shift(BALANCE.session.rest); g.reload();
    const n = g.sim.incidents.list.length;
    return until(g, (s) => s.incidents.list.filter((i) => Number(i.id.split('|')[1]) < n).length === 0, 900, kid(g, 6, { build: false }));
  };
  const hand = recover({}), max = recover(full);
  console.log(JSON.stringify({ recoverByHand: Math.round(hand), recoverMax: Math.round(max) }));
  expect(max).toBeLessThan(hand * 0.75);
});

it('30分＋休憩を3回くり返しても、育てたものは減らず、毎回また追い返せる', () => {
  const g = newGame(4);
  let coins = 0, wins = 0;
  for (let n = 1; n <= 3; n++) {
    until(g, (s) => s.ended, 1900, kid(g, 5));
    expect(g.sim.facilities.list.every((f) => f.level === 3)).toBe(true);
    expect(g.coins).toBeGreaterThanOrEqual(coins); coins = g.coins;
    expect(g.map.bossWins).toBe(wins + 1); wins++;
    expect(g.map.open.length).toBeLessThan(40);
    clock.shift(BALANCE.session.rest);
    g.reload();
    expect(g.sim.phase).toBe('DEVASTATED');
  }
  expect(g.sim.traffic.vehicles.filter((v) => v.role === 'service')).toHaveLength(10);
  expect(g.sim.people.list).toHaveLength(13 + 12);
});

it('平和な街を28分流しても、車も人も行方不明にならず、事件がたまらない', () => {
  const g = newGame(8);
  g.store.getState().mutate((s) => withMap(s, { facilities: full, phase: 'PEACEFUL' }));
  g.reload();
  let most = 0;
  step(g, 28 * 60, (s) => {
    most = Math.max(most, s.incidents.list.length);
    for (const v of s.traffic.vehicles) if (!Number.isFinite(v.x) || Math.abs(v.x) > 18 || Math.abs(v.z) > 18) throw new Error(`車が道の外: ${v.kind} ${v.x} ${v.z}`);
    for (const p of s.people.list) if (Math.abs(p.x) > 22 || Math.abs(p.z) > 19 || !Number.isFinite(p.x)) throw new Error(`人が街の外: ${p.id}`);
  });
  expect(most).toBeLessThan(8);
  expect(g.sim.facilities.units.every((u) => u.state !== 'go' || u.t < 60)).toBe(true);
});
