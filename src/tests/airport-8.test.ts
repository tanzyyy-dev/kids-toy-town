import { it } from 'vitest';
import { playThrough } from './play';

// そらタウンのはじめてのプレイ。ことことタウンの play-4 と同じ条件で比べる
it.each([1, 2, 3, 4])('そらタウン 8秒に1回（種 %i）：ソラポッポを見送って、平和な空港になる', (seed) => { playThrough(seed, 8, 'sora'); });
