import { kotokoto } from './kotokoto';
import { minato } from './minato';
import { sora } from './sora';
import { yama } from './yama';
import type { MapDef } from './types';

/** 遊べるマップの一覧。この順番で、マップ選択に並ぶ。足し方は docs/MAP_DEVELOPMENT.md */
export const MAPS: Record<string, MapDef> = { kotokoto, minato, sora, yama };
export const DEFAULT_MAP = 'kotokoto';

/**
 * いま動いているマップ。動くのは、いつも1つだけ。
 * 変えられるのは activateMap だけで、道路網などマップから作るデータも、そのとき一緒に作り直す。
 */
export let MAP: MapDef = MAPS[DEFAULT_MAP]!;
const builders: (() => void)[] = [];
/** マップから作るデータを登録する。すぐに1回作り、マップが変わるたびに、登録した順に作り直す */
export function perMap(build: () => void) { builders.push(build); build(); }
export function activateMap(id: string) {
  const next = MAPS[id];
  if (!next) throw new Error(`no map ${id}`);
  if (next === MAP) return;
  MAP = next;
  for (const b of builders) b();
}

export const facilityDef = (id: string, map: MapDef = MAP) => {
  const f = map.facilities.find((x) => x.id === id);
  if (!f) throw new Error(`no facility ${id}`);
  return f;
};
