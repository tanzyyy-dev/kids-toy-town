import { it } from 'vitest';
import { playThrough } from './play';

// みなとタウンのはじめてのプレイ。ことことタウンの play-4 と同じ条件で比べる
it.each([1, 2, 3, 4])('みなとタウン 8秒に1回（種 %i）：タコポンを追い返して、平和な港になる', (seed) => { playThrough(seed, 8, 'minato'); });
