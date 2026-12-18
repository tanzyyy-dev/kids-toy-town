import { kotokoto } from './kotokoto';
import type { MapDef } from './types';

/** 遊べるマップの一覧。足し方は docs/MAP_DEVELOPMENT.md */
export const MAPS: Record<string, MapDef> = { kotokoto };
export const DEFAULT_MAP = 'kotokoto';
/** いまのマップ。複数になったら、起動時にセーブの mapId から選ぶ */
export const MAP: MapDef = MAPS[DEFAULT_MAP]!;

export const facilityDef = (id: string) => {
  const f = MAP.facilities.find((x) => x.id === id);
  if (!f) throw new Error(`no facility ${id}`);
  return f;
};
