import { it } from 'vitest';
import { playThrough } from './play';

// やまタウンのはじめてのプレイ。ことことタウンの play-4 と同じ条件で比べる
it.each([1, 2, 3, 4])('やまタウン 4秒に1回（種 %i）：ヤマゴロンを見送って、平和な山になる', (seed) => { playThrough(seed, 4, 'yama'); });
