import { BUILD_WORKS } from '../game/build';
import { isBuildUnlocked, stageProgress, workSaveOf } from '../game/build/logic';
import type { BuildSiteSim } from '../game/build/sim';
import type { CameraMode } from '../game/world/Stage';
import { debugAddBlocks, debugCompleteStage, debugOwnWork, debugResetWork, debugSetStagePct, debugUnlockBuild } from '../game/state/debug';
import { useGame } from '../game/state/store';
import { B, Box } from './debugParts';

/** デバッグパネル内の建築システム操作（同一ワールド統合対応。本番ビルドには入らない） */
export function DebugBuild({
  inTown,
  onGoMap,
}: {
  inTown: boolean;
  onGoMap: (mapId: string) => void;
}) {
  const save = useGame((s) => s.save);
  const unlocked = isBuildUnlocked(save);
  const works = Object.values(BUILD_WORKS);
  const wGlobal = typeof window !== 'undefined' ? (window as unknown as { __buildSim?: BuildSiteSim; __setCam?: (m: CameraMode) => void }) : null;
  const sim = wGlobal?.__buildSim ?? null;
  const setCam = wGlobal?.__setCam ?? null;

  return (
    <Box name="ブロック建築" open={inTown && unlocked}>
      <B id="build-unlock" on={() => debugUnlockBuild(useGame)}>建築解放 ({unlocked ? '済' : '未'})</B>
      {setCam && (
        <>
          <B id="build-cam-town" on={() => setCam('town')}>視点:まち</B>
          <B id="build-cam-build" on={() => setCam('build')}>視点:けんちく</B>
          <B id="build-cam-all" on={() => setCam('all')}>視点:ぜんたい</B>
        </>
      )}
      {works.map((w) => {
        const ws = workSaveOf(save, w.id);
        const prog = stageProgress(w, ws);
        return (
          <div key={w.id} style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
            <B id={`build-enter-${w.id}`} on={() => { if (!inTown || save.mapId !== w.mapId) onGoMap(w.mapId); else setCam?.('build'); }}>→建築エリア {w.id}</B>
            <B id={`build-own-${w.id}`} on={() => debugOwnWork(useGame, w.id)}>用地購入済</B>
            <B id={`build-add1-${w.id}`} on={() => debugAddBlocks(useGame, w.id, 1)}>+1個</B>
            <B id={`build-add5-${w.id}`} on={() => debugAddBlocks(useGame, w.id, 5)}>+5個</B>
            <B id={`build-add10-${w.id}`} on={() => debugAddBlocks(useGame, w.id, 10)}>+10個</B>
            <B id={`build-pct50-${w.id}`} on={() => debugSetStagePct(useGame, w.id, 50)}>現段階50%</B>
            <B id={`build-pct98-${w.id}`} on={() => debugSetStagePct(useGame, w.id, 98)}>現段階98%</B>
            <B id={`build-s1-${w.id}`} on={() => debugCompleteStage(useGame, w.id, 0)}>1段階完成</B>
            <B id={`build-s2-${w.id}`} on={() => debugCompleteStage(useGame, w.id, 1)}>2段階完成</B>
            <B id={`build-s3-${w.id}`} on={() => debugCompleteStage(useGame, w.id, 2)}>3段階完成</B>
            {inTown && sim && (
              <>
                {[1, 2, 4, 8].map((sp) => (
                  <B key={sp} id={`build-spd-${sp}`} on={() => { sim.speed = sp; }}>x{sp}</B>
                ))}
                <B id="build-replay" on={() => sim.replayCelebration(prog.stage)}>演出再生</B>
              </>
            )}
            <B id={`build-reset-${w.id}`} on={() => { if (confirm(`${w.id} の進捗のみリセットします。よろしいですか？`)) debugResetWork(useGame, w.id); }}>作品リセット</B>
            <pre style={{ width: '100%', margin: '2px 0' }}>
              {`${w.id}: ${ws.owned ? '所有' : '未購入'} 第${prog.stage + 1}段階 ${prog.pct}% (${prog.placed}/${prog.total}) 待ち${prog.queued} 累計${prog.overallPlaced}/${prog.overallTotal}`}
            </pre>
          </div>
        );
      })}
    </Box>
  );
}
