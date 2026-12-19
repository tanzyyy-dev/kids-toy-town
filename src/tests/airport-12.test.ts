import { expect, it } from 'vitest';
import { playThrough } from './play';

// そらタウンのはじめてのプレイ。ことことタウンの play-12 と同じ条件・同じ合格ラインで比べる
it.each([1, 2, 3, 4])('そらタウン 12秒に1回（種 %i）：ソラポッポを見送って、平和な空港になる', (seed) => {
  const { victory } = playThrough(seed, 12, 'sora');
  expect(victory).toBeGreaterThan(600);
  expect(victory).toBeLessThan(900);
});
