import { it } from 'vitest';
import { playThrough } from './play';

// 4秒に1回だけ触る子の、はじめてのプレイ。ファイルを分けて並行に走らせる
it.each([1, 2, 3, 4])('4秒に1回（種 %i）：ボスを追い返して、平和な街になる', (seed) => { playThrough(seed, 4); });
