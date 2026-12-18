import { useEffect, useState } from 'react';
import { clock } from '../game/core/clock';
import { BALANCE } from '../game/config/balance';
import { MAP } from '../game/maps';
import type { IncidentKind } from '../game/maps/types';
import type { ToyTownSim } from '../game/sim';
import { useGame } from '../game/state/store';
import { withMap } from '../game/systems/economy/economy';
import { view } from '../game/world/Stage';
import { mapOf, SAVE_KEY } from '../persistence/save';

const MIN = 60_000;
/** 開発・E2E専用。本番ビルドには入らない。画面には ?debug のときだけ出す。 */
export default function DebugPanel({ sim }: { sim: ToyTownSim }) {
  const [, tick] = useState(0);
  const show = new URLSearchParams(location.search).has('debug');
  const level = (id: string, n: number) => { useGame.getState().mutate((s) => withMap(s, { facilities: { ...mapOf(s).facilities, [id]: n } })); sim.debugLevel(id, n); };
  const maxAll = () => MAP.facilities.forEach((f) => level(f.id, f.levels.length));
  /** セッション開始から m 分たったことにする */
  const at = (m: number) => { const s = useGame.getState().save.session; if (s) clock.shift(s.startedAt + m * MIN - clock.now()); };
  useEffect(() => {
    Object.assign(window, { __town: sim, __view: view, __debug: { level, maxAll, at } });
    if (!show) return;
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim]);
  if (!show) return null;
  const s = sim.snapshot(), B = (n: string, f: () => void) => <button key={n} onClick={f}>{n}</button>;
  return (
    <aside className="debug" data-testid="debug">
      {(['INTRO', 'BOSS_INVASION', 'DEVASTATED'] as const).map((p) => B(p, () => sim.debugPhase(p)))}
      {(['BOSS_READY', 'BOSS_BATTLE', 'VICTORY_PARADE', 'PEACEFUL'] as const).map((p) => B(p, () => { maxAll(); sim.debugPhase(p); }))}
      {(Object.keys(MAP.incidents) as IncidentKind[]).filter((k) => k !== 'facility' && k !== 'rooftop').map((k) => B(k, () => sim.raise(k)))}
      {(['tree', 'building', 'road', 'fire', 'rescue'] as const).map((k) => B(`いたずら:${k}`, () => sim.stage(k)))}
      {MAP.facilities.map((f) => B(`${f.id} Lv${s.levels[f.id]}+`, () => level(f.id, Math.min(3, (s.levels[f.id] ?? 0) + 1))))}
      {B('max', maxAll)}{B('+100', () => useGame.getState().mutate((d) => ({ ...d, coins: d.coins + 100 })))}
      {B('15min', () => at(BALANCE.session.warnAt / MIN))}{B('30min', () => at(BALANCE.session.play / MIN))}{B('rest', () => { at(BALANCE.session.play / MIN); useGame.getState().endSession(); location.reload(); })}{B('90min', () => at((BALANCE.session.play + BALANCE.session.rest) / MIN))}
      {[1, 2, 4, 8].map((n) => B(`x${n}`, () => { sim.speed = n; }))}
      {[null, 0.66, 0.8].map((d) => B(`day:${d}`, () => { view.fixedDay = d; }))}
      {B('reset save', () => { localStorage.removeItem(SAVE_KEY); location.reload(); })}
      <pre>{`${s.phase} boss:${JSON.stringify(s.boss)}\nqueue:${s.queue.length} goal:${s.goal?.type ?? '-'}\n${s.incidents.slice(0, 10).map((i) => `${i.id} ${i.state} ${i.progress.toFixed(1)} ${i.unit ?? i.people}`).join('\n')}`}</pre>
    </aside>
  );
}
