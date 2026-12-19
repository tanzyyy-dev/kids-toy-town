import { createTown } from '../game/core/bind';
import type { ToyTownSim } from '../game/sim';
import { useGame } from '../game/state/store';
import { loadView, showView } from '../game/world/mapView';
import { releaseModels } from '../game/models/kit';
import { releaseMaterials } from '../game/models/materials';

/** マップに入る。見た目を読み、前のマップの形を手放してから、セーブの続きの街を作る。休憩中か、待つあいだに画面がなくなっていたら null */
export async function open(id: string, wanted: () => boolean, seed?: number): Promise<ToyTownSim | null> {
  const view = await loadView(id);
  if (!wanted() || !useGame.getState().enterMap(id)) return null;
  releaseModels(); releaseMaterials();
  showView(view);
  const sim = createTown(useGame, seed);
  useGame.getState().checkDaily();
  return sim;
}
