import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { audio } from '../audio/engine';
import { buyFacility, endSessionIfDue } from '../game/core/bind';
import { facilityDef } from '../game/maps';
import type { ToyTownSim } from '../game/sim';
import { useGame } from '../game/state/store';
import { GameCanvas } from '../game/world/GameCanvas';
import { Hud } from '../ui/Hud';
import { Boss } from '../ui/icons';
import { Settings } from '../ui/Settings';

const FacilityPanel = lazy(() => import('../ui/FacilityPanel'));
const DebugPanel = __DEBUG_TOOLS__ ? lazy(() => import('../ui/DebugPanel')) : null;
const closePanels = () => { if (useGame.getState().panel !== 'none') useGame.getState().setPanel('none'); };
const look = (x: number, z: number, sec: number, zoom: number) => useGame.getState().setFocus({ x, z, zoom, until: performance.now() / 1000 + sec });

/** 遊んでいるあいだの画面。休憩に入ると、3Dごと片づけられる */
export function Town({ sim, onEnd }: { sim: ToyTownSim; onEnd: () => void }) {
  const panel = useGame((s) => s.panel);
  const [ready, setReady] = useState(false);
  const [wipe, setWipe] = useState(0);
  const [notice, setNotice] = useState(false);

  useEffect(() => {
    audio.setMood(sim.mood);
    return sim.on((e) => {
      if (e.type === 'sfx') audio.play(e.name, e.rate, e.volume);
      else if (e.type === 'mood') audio.setMood(e.mood);
      else if (e.type === 'wipe') setWipe((n) => n + 1);
      else if (e.type === 'facility') useGame.getState().openFacility(e.id);
      else if (e.type === 'phase') {
        if (e.phase === 'SESSION_END_INVASION' || e.phase === 'BOSS_BATTLE' || e.phase === 'VICTORY_PARADE') closePanels();
        // 最初に助ける人のところへ、すこし寄る
        if (e.phase === 'DEVASTATED') { const g = sim.goal(); if (g) look(g.x, g.z, 3.2, 1.7); }
      }
    });
  }, [sim]);

  // 残り時間は絶対時刻で決まる。ここでは、過ぎたかどうかを見るだけ
  useEffect(() => {
    let timer = 0;
    const check = () => {
      if (document.hidden) return;
      const g = useGame.getState();
      if (sim.ended) { onEnd(); return; }
      if (endSessionIfDue(useGame, sim)) { closePanels(); g.setFocus(null); setNotice(false); return; }
      g.checkDaily();
      const st = g.session();
      if (st.kind === 'play' && st.warning && !g.save.session?.warned) { g.markWarned(); setNotice(true); timer = window.setTimeout(() => setNotice(false), 6000); }
    };
    check();
    const id = setInterval(check, 500);
    return () => { clearInterval(id); clearTimeout(timer); };
  }, [sim, onEnd]);

  const onReady = useCallback(() => {
    setReady(true);
    document.getElementById('boot')?.classList.add('done');
    performance.mark('town-ready');
  }, []);
  /** 買ったら画面を閉じて、その場所に寄ってお披露目する */
  const onBuy = useCallback((id: string) => {
    if (!buyFacility(useGame, sim, id)) return false;
    closePanels();
    const f = facilityDef(id);
    look(f.x, f.z, 4.6, 1.75);
    return true;
  }, [sim]);

  return (
    <main className="app" data-ready={ready}>
      <GameCanvas sim={sim} onTouch={closePanels} onReady={onReady} />
      <Hud sim={sim} />
      {panel === 'facility' && <Suspense fallback={null}><FacilityPanel onBuy={onBuy} /></Suspense>}
      {panel === 'settings' && <Settings />}
      {notice && <div className="notice" role="status" data-testid="notice"><span><Boss /></span><b>もうすこししたら<br />おやすみの じかん</b></div>}
      {wipe > 0 && <div key={wipe} className="wipe" aria-hidden><i /></div>}
      {DebugPanel && <Suspense fallback={null}><DebugPanel sim={sim} /></Suspense>}
    </main>
  );
}
