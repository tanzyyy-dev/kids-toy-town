import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audio } from '../audio/engine';
import { getUpgrade, type UpgradeId } from '../game/config/upgrades';
import { ToyTownSim } from '../game/sim';
import { useGame } from '../game/state/store';
import { GameCanvas } from '../game/world/GameCanvas';
import { Hud } from '../ui/Hud';
import { Settings } from '../ui/Settings';

const Shop = lazy(() => import('../ui/Shop'));
const DebugPanel = __DEBUG_TOOLS__ ? lazy(() => import('../ui/DebugPanel')) : null;

export function App() {
  const panel = useGame((s) => s.panel);
  const sound = useGame((s) => s.save.sound);
  // 乱数の種は、デバッグ時だけURLで固定できる（?seed=1）
  const sim = useMemo(() => {
    const seed = __DEBUG_TOOLS__ ? Number(new URLSearchParams(location.search).get('seed')) || undefined : undefined;
    return new ToyTownSim(seed, useGame.getState().save.upgrades);
  }, []);
  const timers = useRef<number[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => sim.on((e) => {
    if (e.type === 'sfx') audio.play(e.name, e.rate, e.volume);
    if (e.type === 'mood') audio.setMood(e.mood);
  }), [sim]);
  useEffect(() => { audio.apply(sound); }, [sound]);

  useEffect(() => {
    const check = () => {
      audio.setHidden(document.hidden);
      if (!document.hidden) useGame.getState().checkDaily();
    };
    check();
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    // つけっぱなしで日付が変わったとき用
    const id = window.setInterval(check, 30_000);
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    const list = timers.current;
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      clearInterval(id);
      list.forEach(clearTimeout);
    };
  }, []);

  const closePanels = useCallback(() => {
    if (useGame.getState().panel !== 'none') useGame.getState().setPanel('none');
  }, []);
  const onReady = useCallback(() => {
    setReady(true);
    document.getElementById('boot')?.classList.add('done');
    performance.mark('town-ready');
  }, []);

  /** 買ったら、お店を閉じて、その場所に寄ってお披露目する */
  const onBought = useCallback((id: UpgradeId) => {
    const u = getUpgrade(id), g = useGame.getState();
    g.setPanel('none');
    g.setFocus({ x: u.focus[0], z: u.focus[1], until: performance.now() / 1000 + 5 });
    audio.play('powerup');
    sim.applyUpgrade(id);
    timers.current.push(window.setTimeout(() => sim.celebrate(id), 1500), window.setTimeout(() => sim.showOff(id), 2600));
  }, [sim]);

  return (
    <main className="app" data-ready={ready}>
      <GameCanvas sim={sim} onTouch={closePanels} onReady={onReady} />
      <Hud />
      {panel === 'shop' && <Suspense fallback={null}><Shop onBought={onBought} /></Suspense>}
      {panel === 'settings' && <Settings />}
      {DebugPanel && <Suspense fallback={null}><DebugPanel sim={sim} /></Suspense>}
    </main>
  );
}
