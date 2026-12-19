import { useEffect, useState } from 'react';
import { clock } from '../game/core/clock';
import { BALANCE } from '../game/config/balance';
import { audio } from '../audio/engine';
import { MAP, MAPS } from '../game/maps';
import type { IncidentKind } from '../game/maps/types';
import type { ToyTownSim } from '../game/sim';
import { useGame } from '../game/state/store';
import { withMap } from '../game/systems/economy/economy';
import { view } from '../game/world/Stage';
import { defaultMapSave, mapOf, SAVE_KEY } from '../persistence/save';

const MIN = 60_000;
const resources = () => { const w = window as unknown as { __gl?: { calls: number; triangles: number }; __mem?: { geometries: number; textures: number } }, a = audio.status; return `draw ${w.__gl?.calls} tri ${w.__gl?.triangles} geo ${w.__mem?.geometries} tex ${w.__mem?.textures} bgm ${a.playing} 音 ${a.loaded.length}`; };
/** 開発・E2E専用。本番ビルドには入らない。画面には ?debug のときだけ出す。 */
export default function DebugPanel({ sim, onMap }: { sim: ToyTownSim; onMap: () => void }) {
  const [, tick] = useState(0);
  const show = new URLSearchParams(location.search).has('debug');
  const level = (id: string, n: number) => { useGame.getState().mutate((s) => withMap(s, { facilities: { ...mapOf(s).facilities, [id]: n } })); sim.debugLevel(id, n); };
  const maxAll = () => MAP.facilities.forEach((f) => level(f.id, f.levels.length));
  /** セッション開始から m 分たったことにする */
  const at = (m: number) => { const s = useGame.getState().save.session; if (s) clock.shift(s.startedAt + m * MIN - clock.now()); };
  useEffect(() => {
    Object.assign(window, { __town: sim, __view: view, __audio: audio, __debug: { level, maxAll, at } });
    if (!show) return;
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim]);
  if (!show) return null;
  const s = sim.snapshot(), B = (n: string, f: () => void) => <button key={n} onClick={f}>{n}</button>;
  return (
    <aside className="debug" data-testid="debug">
      {B('TOP', onMap)}{Object.values(MAPS).map((m) => B(`→${m.id}`, () => (window as unknown as { __go(id: string): void }).__go(m.id)))}
      {Object.values(MAPS).map((m) => B(`reset ${m.id}`, () => { useGame.getState().mutate((s) => ({ ...s, maps: { ...s.maps, [m.id]: defaultMapSave() } })); if (m.id === MAP.id) location.reload(); }))}
      {sim.air && B(`空路:${view.routes ? 'on' : 'off'}`, () => { view.routes = !view.routes; })}{sim.air && B('航空ショー', () => { maxAll(); sim.debugPhase('VICTORY_PARADE'); })}{sim.air && B('避難', () => sim.air!.evacuate())}{sim.air && B('避難おわり', () => sim.air!.calmDown())}
      {sim.railway && B('線路をこわす', () => sim.raise('track'))}{sim.railway && B('列車を避難', () => sim.railway!.evacuate())}{sim.railway && B('運行再開', () => sim.railway!.calmDown())}{sim.ropeway && B('ロープウェイ故障', () => sim.raise('ropeway'))}{sim.railway && B('鉄道パレード', () => { maxAll(); sim.debugPhase('VICTORY_PARADE'); })}
      {sim.sea && B(`航路:${view.routes ? 'on' : 'off'}`, () => { view.routes = !view.routes; })}
      {(['INTRO', 'BOSS_INVASION', 'DEVASTATED'] as const).map((p) => B(p, () => sim.debugPhase(p)))}
      {(['BOSS_READY', 'BOSS_BATTLE', 'VICTORY_PARADE', 'PEACEFUL'] as const).map((p) => B(p, () => { maxAll(); sim.debugPhase(p); }))}
      {(Object.keys(MAP.incidents) as IncidentKind[]).filter((k) => !['facility', 'roof'].includes(MAP.incidents[k]!.on)).map((k) => B(k, () => sim.raise(k)))}
      {(Object.keys(MAP.incidents) as IncidentKind[]).filter((k) => MAP.incidents[k]!.prank).map((k) => B(`いたずら:${k}`, () => sim.stage(k)))}
      {B('休憩明けの再襲来', () => { maxAll(); sim.debugPhase('PEACEFUL'); useGame.getState().patchMap({ back: true }); sim.back = true; })}
      {MAP.facilities.map((f) => B(`${f.id} Lv${s.levels[f.id]}+`, () => level(f.id, Math.min(3, (s.levels[f.id] ?? 0) + 1))))}
      {B('max', maxAll)}{B('+100', () => useGame.getState().mutate((d) => ({ ...d, coins: d.coins + 100 })))}
      {B('15min', () => at(BALANCE.session.warnAt / MIN))}{B('30min', () => at(BALANCE.session.play / MIN))}{B('rest', () => { at(BALANCE.session.play / MIN); useGame.getState().endSession(); location.reload(); })}{B('90min', () => at((BALANCE.session.play + BALANCE.session.rest) / MIN))}
      {[1, 2, 4, 8].map((n) => B(`x${n}`, () => { sim.speed = n; }))}
      {[null, 0.66, 0.8].map((d) => B(`day:${d}`, () => { view.fixedDay = d; }))}
      {B('reset save', () => { localStorage.removeItem(SAVE_KEY); location.reload(); })}
      <pre>{`${MAP.id} 続き:${Object.entries(useGame.getState().save.maps).map(([k, m]) => `${k}=${m.phase}/${Object.values(m.facilities).reduce((a, n) => a + n, 0)}`).join(' ')}\n${resources()}\n${s.phase} boss:${JSON.stringify(s.boss)}\nqueue:${s.queue.length} goal:${s.goal?.type ?? '-'}\n${s.incidents.slice(0, 10).map((i) => `${i.id} ${i.state} ${i.progress.toFixed(1)} ${i.unit ?? i.people}`).join('\n')}\n${(sim.sea?.ships ?? []).map((v) => `${v.kind} ${v.state}${v.priority ? '!' : ''} ${v.speed.toFixed(1)}`).join(' / ')}${sim.air ? `滑走路:${sim.air.runway ?? (sim.air.field.runway ? 'あき' : 'とじ')} 着陸:${sim.air.lander ?? '-'}\n${sim.air.planes.map((a) => `${a.id}${a.kind} ${a.state} 駐${a.stand ?? '-'} ${a.y.toFixed(1)}m${a.broken ? ' 故障' : ''}`).join('\n')}` : ''}${sim.railway ? `区間:${sim.railway.field.open.map((o, i) => `${o ? 'あき' : 'とじ'}${sim.railway!.busy(i as 0 | 1) ? '(使用中)' : ''}`).join(' ')} 踏切:${sim.railway.gates.map((g) => g.toFixed(1)).join(' ')}\n${sim.railway.trains.map((t) => `列車${t.id} ${t.at === null ? `走行${t.sec}${t.dir > 0 ? '' : '逆'}` : `停車${t.at}`} ${t.speed.toFixed(1)}`).join(' / ')}\n${sim.railway.cars.map((c) => `${c.kind} ${c.state} 区間${c.sec}`).join(' / ')}` : ''}${sim.ropeway ? `\nロープウェイ:${sim.ropeway.open ? (sim.ropeway.moving ? '運転' : '停車') : '故障'} ${sim.ropeway.k.toFixed(2)}` : ''}`}</pre>
    </aside>
  );
}
