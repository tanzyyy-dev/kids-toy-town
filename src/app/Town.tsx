import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { audio, voice } from '../audio/engine';
import { TownVoice } from '../audio/townVoice';
import { buyFacility, endSessionIfDue, isStale } from '../game/core/bind';
import { facilityDef, MAP } from '../game/maps';
import type { ToyTownSim } from '../game/sim';
import { useGame } from '../game/state/store';
import { GameCanvas } from '../game/world/GameCanvas';
import { Hud } from '../ui/Hud';
import { Boss, Star } from '../ui/icons';
import { Settings } from '../ui/Settings';
import { sayWarning } from '../ui/Top';

const FacilityPanel = lazy(() => import('../ui/FacilityPanel'));
const closePanels = () => { if (useGame.getState().panel !== 'none') useGame.getState().setPanel('none'); };
const look = (x: number, z: number, sec: number, zoom: number) => useGame.getState().setFocus({ x, z, zoom, until: performance.now() / 1000 + sec });

/** 遊んでいるあいだの画面。休憩に入ると、3Dごと片づけられる */
export default function Town({ sim, covered, onEnd, onStale, onMap, onBuild, onReady: ready1 }: { sim: ToyTownSim; covered: boolean; onEnd: () => void; onStale: () => void; onMap: () => void; onBuild: (workId: string) => void; onReady: () => void }) {
  const panel = useGame((s) => s.panel);
  const [ready, setReady] = useState(false);
  const [wipe, setWipe] = useState(0);
  const [notice, setNotice] = useState(false);
  const [unlockedToast, setUnlockedToast] = useState(false);

  useEffect(() => {
    audio.enter(MAP.sfx, MAP.id);
    audio.setTrack(MAP.bgm[sim.mood]);
    const guide = new TownVoice(sim, MAP.voice, (id, o) => voice.say(id, o), () => voice.forget());
    guide.opened();
    const id = setInterval(() => { if (!document.hidden) guide.look(useGame.getState().panel !== 'none'); }, 500);
    const off = sim.on((e) => {
      guide.event(e);
      if (e.type === 'sfx') audio.play(e.name, e.rate, e.volume);
      else if (e.type === 'mood') audio.setTrack(MAP.bgm[e.mood]);
      else if (e.type === 'wipe') setWipe((n) => n + 1);
      else if (e.type === 'facility') useGame.getState().openFacility(e.id);
      else if (e.type === 'phase') {
        if (e.phase === 'SESSION_END_INVASION' || e.phase === 'BOSS_BATTLE' || e.phase === 'VICTORY_PARADE') closePanels();
        // 最初に助ける人のところへ、すこし寄る
        if (e.phase === 'DEVASTATED') { const g = sim.goal(); if (g) look(g.x, g.z, 3.2, 1.7); }
      }
    });
    return () => { clearInterval(id); off(); };
  }, [sim]);

  // 途中の作業は、ページが隠れるときにも保存しておく
  useEffect(() => {
    const keep = () => { if (document.hidden) sim.suspend(); }, quit = () => sim.suspend();
    document.addEventListener('visibilitychange', keep); window.addEventListener('pagehide', quit);
    return () => { document.removeEventListener('visibilitychange', keep); window.removeEventListener('pagehide', quit); };
  }, [sim]);

  // 残り時間は絶対時刻で決まる。ここでは、過ぎたかどうかを見るだけ
  useEffect(() => {
    let timer = 0;
    const check = () => {
      if (document.hidden) return;
      const g = useGame.getState();
      if (sim.ended) { onEnd(); return; }
      if (isStale(useGame, sim)) { onStale(); return; }
      if (endSessionIfDue(useGame, sim)) { closePanels(); g.setFocus(null); setNotice(false); return; }
      g.checkDaily();
      if (g.syncUnlock()) {
        g.markUnlockCelebrated();
        audio.play('fanfare', 1, 0.55);
        voice.say('common/build-unlock1');
        voice.say('common/build-unlock2');
        setUnlockedToast(true);
        window.setTimeout(() => setUnlockedToast(false), 7500);
      }
      const st = g.session();
      if (st.kind === 'play' && st.warning && !g.save.session?.warned) { g.markWarned(); sayWarning(st.left); setNotice(true); timer = window.setTimeout(() => setNotice(false), 6000); }
    };
    check();
    const id = setInterval(check, 500);
    return () => { clearInterval(id); clearTimeout(timer); };
  }, [sim, onEnd, onStale]);

  const onReady = useCallback(() => {
    setReady(true);
    performance.mark('town-ready');
    ready1();
  }, [ready1]);
  /** 買ったら画面を閉じて、その場所に寄ってお披露目する */
  const onBuy = useCallback((id: string) => {
    if (!buyFacility(useGame, sim, id)) return false;
    closePanels();
    const f = facilityDef(id);
    look(f.x, f.z, 4.6, 1.75);
    return true;
  }, [sim]);

  return (
    <main className="app" data-ready={ready && !covered} data-map={MAP.id}>
      <GameCanvas sim={sim} onTouch={closePanels} onReady={onReady} />
      <Hud sim={sim} onMap={onMap} onBuild={onBuild} />
      {panel === 'facility' && <Suspense fallback={null}><FacilityPanel onBuy={onBuy} /></Suspense>}
      {panel === 'settings' && <Settings />}
      {notice && <div className="notice" role="status" data-testid="notice"><span><Boss /></span><b>もうすこししたら<br />おやすみの じかん</b></div>}
      {unlockedToast && (
        <div className="notice bunlock-toast" role="status" data-testid="build-unlocked-toast">
          <span><Star on /></span><b>みんなの まちが へいわになったね！<br />こんどは なにか つくってみよう！</b>
        </div>
      )}
      {wipe > 0 && <div key={wipe} className="wipe" aria-hidden><i /></div>}
    </main>
  );
}
