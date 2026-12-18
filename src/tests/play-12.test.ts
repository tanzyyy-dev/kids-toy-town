import { expect, it } from 'vitest';
import { playThrough } from './play';

// 12秒に1回だけ触る子の、はじめてのプレイ。ファイルを分けて並行に走らせる
it.each([1, 2, 3, 4])('12秒に1回（種 %i）：ボスを追い返して、平和な街になる', (seed) => {
  const { victory } = playThrough(seed, 12);
  // 目標の10〜15分に入る
  expect(victory).toBeGreaterThan(600);
  expect(victory).toBeLessThan(900);
});
