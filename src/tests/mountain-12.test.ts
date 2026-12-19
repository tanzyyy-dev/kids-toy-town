import { expect, it } from 'vitest';
import { playThrough } from './play';

// やまタウンのはじめてのプレイ。ことことタウンの play-12 と同じ条件・同じ合格ラインで比べる
it.each([1, 2, 3, 4])('やまタウン 12秒に1回（種 %i）：ヤマゴロンを見送って、平和な山になる', (seed) => {
  const { victory } = playThrough(seed, 12, 'yama');
  expect(victory).toBeGreaterThan(600);
  expect(victory).toBeLessThan(900);
});
