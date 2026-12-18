import { expect, it } from 'vitest';
import { playThrough } from './play';

// みなとタウンのはじめてのプレイ。ことことタウンの play-12 と同じ条件・同じ合格ラインで比べる
it.each([1, 2, 3, 4])('みなとタウン 12秒に1回（種 %i）：タコポンを追い返して、平和な港になる', (seed) => {
  const { victory } = playThrough(seed, 12, 'minato');
  expect(victory).toBeGreaterThan(600);
  expect(victory).toBeLessThan(900);
});
