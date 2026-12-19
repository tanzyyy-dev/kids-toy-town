import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audio, voice } from '../audio/engine';
import { TownVoice } from '../audio/townVoice';
import { worksForMap } from '../game/build';
import { isBuildUnlocked, stageProgress, workSaveOf } from '../game/build/logic';
import { BuildSiteSim } from '../game/build/sim';
import { buyFacility, endSessionIfDue, isStale } from '../game/core/bind';
import { facilityDef, MAP } from '../game/maps';
import type { ToyTownSim } from '../game/sim';
import { useGame } from '../game/state/store';
import { GameCanvas, type GameCanvasBuild } from '../game/world/GameCanvas';
import { setCamMode, view, type CameraMode } from '../game/world/Stage';
import { BuildPanel } from '../ui/BuildPanel';
import { Hud } from '../ui/Hud';
import { Blocks, Boss, Star } from '../ui/icons';
import { Settings } from '../ui/Settings';
import { sayWarning } from '../ui/Top';

const FacilityPanel = lazy(() => import('../ui/FacilityPanel'));
const closePanels = () => { if (useGame.getState().panel !== 'none') useGame.getState().setPanel('none'); };
const look = (x: number, z: number, sec: number, zoom: number) => useGame.getState().setFocus({ x, z, zoom, until: performance.now() / 1000 + sec });

/** 遊んでいるあいだの画面。同じ3Dワールドに既存タウンと隣接建築エリアを共存させる */
export default function Town({ sim, covered, onEnd, onStale, onMap, onReady: ready1 }: { sim: ToyTownSim; covered: boolean; onEnd: () => void; onStale: () => void; onMap: () => void; onReady: () => void }) {
  const panel = useGame((s) => s.panel);
  const save = useGame((s) => s.save);
  const [ready, setReady] = useState(false);
  const [wipe, setWipe] = useState(0);
  const [notice, setNotice] = useState(false);
  const [unlockedToast, setUnlockedToast] = useState(false);
  const [buildToast, setBuildToast] = useState<number | null>(null);
  const [camMode, setCamModeState] = useState<CameraMode>('town');
  const [showBuildPanel, setShowBuildPanel] = useState(false);
  const camModeRef = useRef<CameraMode>('town');
  camModeRef.current = camMode;

  const mapWorks = worksForMap(MAP.id);
  const unlocked = isBuildUnlocked(save);
  const buildDef = unlocked && mapWorks.length > 0 ? mapWorks[0]! : null;
  const buildWs = buildDef ? (save.builds.works[buildDef.id] ?? workSaveOf(save, buildDef.id)) : null;

  const buildSim = useMemo(() => {
    if (!buildDef) return null;
    return new BuildSiteSim(buildDef, {
      get: () => workSaveOf(useGame.getState().save, buildDef.id),
      place: (blockId) => useGame.getState().placeBuildBlock(buildDef.id, blockId),
      markCelebrated: (stage) => useGame.getState().markBuildCelebrated(buildDef.id, stage),
    });
  }, [buildDef]);

  const changeCam = useCallback((mode: CameraMode, openPanel?: boolean) => {
    setCamModeState(mode);
    setCamMode(mode);
    if (openPanel !== undefined) setShowBuildPanel(openPanel);
    else setShowBuildPanel(mode === 'build');
  }, []);

  useEffect(() => {
    if (!buildSim || !buildDef) return;
    if (__DEBUG_TOOLS__) Object.assign(window, { __buildSim: buildSim, __setCam: changeCam });
    // 建築エリアの効果音だけを遅延読み込み（BGMは既存タウンのまま変えない）
    audio.enter([...MAP.sfx, ...buildDef.sfx], MAP.id);
    const off = buildSim.on((e) => {
      if (e.type === 'sfx') {
        // 街側を見ているあいだは、隣の工事音を少しやさしく鳴らす
        const distScale = camModeRef.current === 'town' ? 0.42 : camModeRef.current === 'all' ? 0.72 : 1;
        audio.play(e.name, e.rate, (e.volume ?? 1) * distScale);
      } else if (e.type === 'arrived') {
        voice.say('common/build-arrived');
      } else if (e.type === 'progress') {
        voice.say('common/build-progress');
      } else if (e.type === 'almost') {
        voice.say('common/build-almost');
      } else if (e.type === 'stage_complete') {
        const st = buildDef.stages[e.stage];
        if (st) for (const v of st.celebration.voices) voice.say(v);
        if (camModeRef.current === 'town') {
          setBuildToast(e.stage);
          window.setTimeout(() => setBuildToast((cur) => (cur === e.stage ? null : cur)), 9000);
        }
      }
    });
    return () => { off(); };
  }, [buildSim, buildDef, changeCam]);

  // 街の通常演出（施設・再戦・パレード）で建築中カメラを奪われない
  useEffect(() => {
    if (__DEBUG_TOOLS__) Object.assign(window, { __setCam: changeCam });
  }, [changeCam]);

  useEffect(() => {
    audio.enter(buildDef ? [...MAP.sfx, ...buildDef.sfx] : MAP.sfx, MAP.id);
    audio.setTrack(MAP.bgm[sim.mood]);
    const guide = new TownVoice(sim, MAP.voice, (id, o) => voice.say(id, o), () => voice.forget());
    guide.opened();
    const id = setInterval(() => { if (!document.hidden) guide.look(useGame.getState().panel !== 'none' || view.camMode === 'build'); }, 500);
    const off = sim.on((e) => {
      guide.event(e);
      if (e.type === 'sfx') audio.play(e.name, e.rate, e.volume);
      else if (e.type === 'mood') audio.setTrack(MAP.bgm[e.mood]);
      else if (e.type === 'wipe') setWipe((n) => n + 1);
      else if (e.type === 'facility') useGame.getState().openFacility(e.id);
      else if (e.type === 'phase') {
        if (e.phase === 'SESSION_END_INVASION' || e.phase === 'BOSS_BATTLE' || e.phase === 'VICTORY_PARADE') closePanels();
        // セッション終了の襲来だけは必須演出として街へ戻す。通常はプレイヤーの見ている場所を優先
        if (e.phase === 'SESSION_END_INVASION') {
          if (buildSim) buildSim.paused = true;
          changeCam('town', false);
        }
        // 最初に助ける人のところへ、すこし寄る
        if (e.phase === 'DEVASTATED' && camModeRef.current === 'town') { const g = sim.goal(); if (g) look(g.x, g.z, 3.2, 1.7); }
      }
    });
    return () => { clearInterval(id); off(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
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
      if (sim.ended) { if (buildSim) buildSim.paused = true; onEnd(); return; }
      if (isStale(useGame, sim)) { if (buildSim) buildSim.paused = true; onStale(); return; }
      if (endSessionIfDue(useGame, sim)) {
        if (buildSim) buildSim.paused = true;
        closePanels(); setShowBuildPanel(false); g.setFocus(null); setNotice(false); return;
      }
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

  const getBuildSave = useCallback(() => (buildDef ? workSaveOf(useGame.getState().save, buildDef.id) : workSaveOf(useGame.getState().save, '')), [buildDef]);
  const canvasBuild: GameCanvasBuild | null = useMemo(() => {
    if (!buildDef || !buildSim || !buildWs) return null;
    return {
      sim: buildSim,
      def: buildDef,
      owned: buildWs.owned,
      getSave: getBuildSave,
      onTapUnowned: () => changeCam('build', true),
    };
  }, [buildDef, buildSim, buildWs, getBuildSave, changeCam]);

  const buildProg = buildDef && buildWs ? stageProgress(buildDef, buildWs) : null;

  return (
    <main className="app" data-ready={ready && !covered} data-map={MAP.id} data-cam={camMode}>
      <GameCanvas sim={sim} build={canvasBuild} onTouch={closePanels} onReady={onReady} />
      <Hud
        sim={sim}
        onMap={onMap}
        camMode={camMode}
        buildInfo={buildDef && buildWs && buildProg ? { owned: buildWs.owned, pct: buildProg.pct, done: buildProg.isFinalComplete, stage: buildProg.stage } : null}
        onCam={changeCam}
        showGoal={camMode === 'town' && !showBuildPanel}
      />
      {buildDef && showBuildPanel && panel === 'none' && (
        <BuildPanel
          def={buildDef}
          onClose={() => setShowBuildPanel(false)}
          onLotBought={() => { audio.play('blocksnap', 0.9, 0.8); }}
        />
      )}
      {panel === 'facility' && <Suspense fallback={null}><FacilityPanel onBuy={onBuy} /></Suspense>}
      {panel === 'settings' && <Settings />}
      {notice && <div className="notice" role="status" data-testid="notice"><span><Boss /></span><b>もうすこししたら<br />おやすみの じかん</b></div>}
      {buildToast !== null && (
        <button
          className="notice bdone-toast"
          role="status"
          data-testid="build-complete-toast"
          onClick={() => { setBuildToast(null); changeCam('build', true); }}
        >
          <span><Blocks /></span><b>できたよ！ みにいこう！</b>
        </button>
      )}
      {unlockedToast && (
        <div className="notice bunlock-toast" role="status" data-testid="build-unlocked-toast">
          <span><Star on /></span><b>みんなの まちが へいわになったね！<br />こんどは なにか つくってみよう！</b>
        </div>
      )}
      {wipe > 0 && <div key={wipe} className="wipe" aria-hidden><i /></div>}
    </main>
  );
}
