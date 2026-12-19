import type { BuildWorkDef } from './types';
import { kotokotoCastle } from './works/kotokotoCastle';
import { minatoShip } from './works/minatoShip';
import { soraRocket } from './works/soraRocket';
import { yamaDino } from './works/yamaDino';

/**
 * 登録されている建築作品の一覧。
 * 未完成の作品はここに入れない。
 * 将来は同じタウンに複数の作品を追加できる。
 */
export const BUILD_WORKS: Record<string, BuildWorkDef> = {
  [kotokotoCastle.id]: kotokotoCastle,
  [minatoShip.id]: minatoShip,
  [soraRocket.id]: soraRocket,
  [yamaDino.id]: yamaDino,
};

export const getBuildWork = (id: string): BuildWorkDef | undefined => BUILD_WORKS[id];

/** 指定タウンに属する建築作品の一覧 */
export const worksForMap = (mapId: string): BuildWorkDef[] =>
  Object.values(BUILD_WORKS).filter((w) => w.mapId === mapId);

/** 作品内の全ブロックをIDで引く */
export function findBlock(def: BuildWorkDef, blockId: string) {
  for (const s of def.stages) {
    const b = s.blocks.find((x) => x.id === blockId);
    if (b) return b;
  }
  return undefined;
}
