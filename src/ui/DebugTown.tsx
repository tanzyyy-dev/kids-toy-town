import { useEffect, useState } from 'react';
import { audio } from '../audio/engine';
import { MAP } from '../game/maps';
import type { IncidentKind } from '../game/maps/types';
import type { ToyTownSim } from '../game/sim';
import { sessionAt } from '../game/state/debug';
import { useGame } from '../game/state/store';
import { withMap } from '../game/systems/economy/economy';
import { view } from '../game/world/Stage';
import { mapOf } from '../persistence/save';
import { B, Box } from './debugParts';

const resources = () => { const w = window as unknown as { __gl?: { calls: number; triangles: number }; __mem?: { geometries: number; textures: number } }, a = audio.status; return `draw ${w.__gl?.calls} tri ${w.__gl?.triangles} geo ${w.__mem?.geometries} tex ${w.__mem?.textures} bgm ${a.playing} 音 ${a.loaded.length}`; };

/** 動いている街がいる操作。E2E用の window.__town なども、ここで用意する */
export default function DebugTown({ sim, show }: { sim: ToyTownSim; show: boolean }) {
  const [, tick] = useState(0);
  const level = (id: string, n: number) => { useGame.getState().mutate((s) => withMap(s, { facilities: { ...mapOf(s).facilities, [id]: n } })); sim.debugLevel(id, n); };
  const maxAll = () => MAP.facilities.forEach((f) => level(f.id, f.levels.length));
  useEffect(() => {
    Object.assign(window, { __town: sim, __view: view, __audio: audio, __debug: { level, maxAll, at: (min: number) => sessionAt(useGame, min) } });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim]);
  useEffect(() => { if (!show) return; const id = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(id); }, [show]);
  if (!show) return null;
  const s = sim.snapshot(), kinds = Object.keys(MAP.incidents) as IncidentKind[], parade = () => { maxAll(); sim.debugPhase('VICTORY_PARADE'); };
  return (
    <>
      <Box name="施設">
        {MAP.facilities.map((f) => <B key={f.id} id={`level-${f.id}`} on={() => level(f.id, Math.min(f.levels.length, (s.levels[f.id] ?? 0) + 1))}>{f.id} Lv{s.levels[f.id]}+</B>)}
        <B id="max" on={maxAll}>max</B>
      </Box>
      <Box name="ボス・フェーズ">
        {(['INTRO', 'BOSS_INVASION', 'DEVASTATED'] as const).map((p) => <B key={p} id={p} on={() => sim.debugPhase(p)}>{p}</B>)}
        {(['BOSS_READY', 'BOSS_BATTLE', 'VICTORY_PARADE', 'PEACEFUL'] as const).map((p) => <B key={p} id={p} on={() => { maxAll(); sim.debugPhase(p); }}>{p}</B>)}
        {sim.battle && ([['attack', '攻撃'], ['counter', 'ボスの反撃'], ['ready', '必殺技の準備完了'], ['special', '必殺技']] as const).map(([k, n]) => <B key={k} id={`battle-${k}`} on={() => sim.debugBattle(k)}>{n}</B>)}
        <B id="metal" on={() => { sim.metal = !sim.metal; tick((n) => n + 1); }}>メタル:{sim.metal ? 'on' : 'off'}（再戦・パレードの前に）</B>
        {sim.prize && <B id="prize" on={() => tick((n) => n + 1)}>パレードのごほうび {sim.prize.amount}：{sim.prize.got ? '渡した' : 'まだ'}</B>}
        <B on={() => { maxAll(); sim.debugPhase('PEACEFUL'); useGame.getState().patchMap({ back: true }); sim.back = true; }}>休憩明けの再襲来</B>
      </Box>
      <Box name="事件・イベント">
        {([['cat', 'ねこ'], ['dog', 'いぬ'], ['rascal', 'どろぼう']] as const).map(([k, n]) => <B key={k} id={`call-${k}`} on={() => sim.debugCaller(k)}>{n}を呼ぶ</B>)}
        {kinds.filter((k) => !['facility', 'roof'].includes(MAP.incidents[k]!.on)).map((k) => <B key={k} on={() => sim.raise(k)}>{k}</B>)}
        {kinds.filter((k) => MAP.incidents[k]!.prank).map((k) => <B key={`p-${k}`} on={() => sim.stage(k)}>いたずら:{k}</B>)}
      </Box>
      {(sim.air || sim.railway || sim.sea || sim.ropeway) && <Box name="交通システム">
        {(sim.air || sim.sea) && <B on={() => { view.routes = !view.routes; }}>{sim.air ? '空路' : '航路'}:{view.routes ? 'on' : 'off'}</B>}
        {sim.air && <><B on={parade}>航空ショー</B><B on={() => sim.air!.evacuate()}>避難</B><B on={() => sim.air!.calmDown()}>避難おわり</B></>}
        {sim.railway && <><B on={() => sim.raise('track')}>線路をこわす</B><B on={() => sim.railway!.evacuate()}>列車を避難</B><B on={() => sim.railway!.calmDown()}>運行再開</B><B on={parade}>鉄道パレード</B></>}
        {sim.ropeway && <B on={() => sim.raise('ropeway')}>ロープウェイ故障</B>}
      </Box>}
      <Box name="シミュレーション速度・時刻">
        {[1, 2, 4, 8].map((n) => <B key={n} on={() => { sim.speed = n; }}>x{n}</B>)}
        {[null, 0.66, 0.8].map((d) => <B key={String(d)} on={() => { view.fixedDay = d; }}>day:{String(d)}</B>)}
      </Box>
      <Box name="街の状態・性能">
        <pre>{`${resources()}\n${s.phase} boss:${JSON.stringify(s.boss)}\nqueue:${s.queue.length} goal:${s.goal?.type ?? '-'}\n${s.incidents.slice(0, 10).map((i) => `${i.id} ${i.state} ${i.progress.toFixed(1)} ${i.unit ?? i.people}`).join('\n')}\n${(sim.sea?.ships ?? []).map((v) => `${v.kind} ${v.state}${v.priority ? '!' : ''} ${v.speed.toFixed(1)}`).join(' / ')}${sim.air ? `滑走路:${sim.air.runway ?? (sim.air.field.runway ? 'あき' : 'とじ')} 着陸:${sim.air.lander ?? '-'}\n${sim.air.planes.map((a) => `${a.id}${a.kind} ${a.state} 駐${a.stand ?? '-'} ${a.y.toFixed(1)}m${a.broken ? ' 故障' : ''}`).join('\n')}` : ''}${sim.railway ? `区間:${sim.railway.field.open.map((o, i) => `${o ? 'あき' : 'とじ'}${sim.railway!.busy(i as 0 | 1) ? '(使用中)' : ''}`).join(' ')} 踏切:${sim.railway.gates.map((g) => g.toFixed(1)).join(' ')}\n${sim.railway.trains.map((t) => `列車${t.id} ${t.at === null ? `走行${t.sec}${t.dir > 0 ? '' : '逆'}` : `停車${t.at}`} ${t.speed.toFixed(1)}`).join(' / ')}\n${sim.railway.cars.map((c) => `${c.kind} ${c.state} 区間${c.sec}`).join(' / ')}` : ''}${sim.ropeway ? `\nロープウェイ:${sim.ropeway.open ? (sim.ropeway.moving ? '運転' : '停車') : '故障'} ${sim.ropeway.k.toFixed(2)}` : ''}`}</pre>
      </Box>
    </>
  );
}
