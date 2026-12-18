import { useEffect, useState } from 'react';
import type { EventKind } from '../game/config/balance';
import { UPGRADE_IDS } from '../game/config/upgrades';
import type { ToyTownSim } from '../game/sim';
import { useGame } from '../game/state/store';
import { view } from '../game/world/Stage';

/** 開発・E2E専用。本番ビルドには入らない。画面には ?debug のときだけ出す。 */
export default function DebugPanel({ sim }: { sim: ToyTownSim }) {
  const [, tick] = useState(0);
  const show = new URLSearchParams(location.search).has('debug');
  useEffect(() => {
    Object.assign(window, { __town: sim, __game: useGame, __view: view });
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, [sim]);
  if (!show) return null;
  const s = sim.snapshot();
  return (
    <aside className="debug" data-testid="debug">
      {(['cat', 'dog', 'parade', 'fire', 'construction'] as EventKind[]).map((k) => <button key={k} onClick={() => sim.trigger(k)}>{k}</button>)}
      <button onClick={() => { const p = [...sim.props.props.values()].filter((x) => x.state === 'standing'); sim.topple(p[Math.floor(Math.random() * p.length)]!.id); }}>topple</button>
      <button onClick={() => { sim.director.auto = !sim.director.auto; }}>auto:{String(sim.director.auto)}</button>
      <button onClick={() => useGame.setState((g) => ({ save: { ...g.save, coins: g.save.coins + 500 } }))}>+500</button>
      <button onClick={() => UPGRADE_IDS.forEach((u) => sim.applyUpgrade(u))}>all</button>
      {[null, 0.2, 0.66, 0.8].map((d) => <button key={String(d)} onClick={() => { view.fixedDay = d; }}>day:{String(d)}</button>)}
      <pre>{JSON.stringify({ major: s.major, minor: s.minor, animal: s.animal?.phase, mission: s.mission })}</pre>
    </aside>
  );
}
