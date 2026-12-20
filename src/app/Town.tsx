import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audio, voice } from '../audio/engine';
import { BATTLE_SFX, METAL_SFX } from '../audio/names';
import { TownVoice } from '../audio/townVoice';
import { worksForMap } from '../game/build';
import { hasClearedBaseTowns, isBuildUnlocked, workSaveOf } from '../game/build/logic';
import { BuildSiteSim } from '../game/build/sim';
import { buyFacility, endSessionIfDue, isStale } from '../game/core/bind';
import { facilityDef, MAP } from '../game/maps';
import type { Goal, ToyTownSim } from '../game/sim';
import { useGame } from '../game/state/store';
import { GameCanvas, type GameCanvasBuild } from '../game/world/GameCanvas';
import { battleCamera, cameraDistTo, glideToTown, lookingAtTown, panToWorld, projectPoint, setCamMode } from '../game/world/Stage';
import { followViewport } from './viewport';
import { BuildPanel } from '../ui/BuildPanel';
import { BuildWorldSign } from '../ui/BuildWorldSign';
import { Hud } from '../ui/Hud';
import { Blocks, Boss, Star } from '../ui/icons';
import { Settings } from '../ui/Settings';
import { sayWarning } from '../ui/Top';
import { WorldNews } from '../ui/WorldNews';

const FacilityPanel = lazy(() => import('../ui/FacilityPanel'));
const closePanels = () => { if (useGame.getState().panel !== 'none') useGame.getState().setPanel('none'); };
const look = (x: number, z: number, sec: number, zoom: number) => useGame.getState().setFocus({ x, z, zoom, until: performance.now() / 1000 + sec });
const isBossPhase = (p: ToyTownSim['phase']) =>
  p === 'BOSS_INVASION' || p === 'DEVASTATED' || p === 'BOSS_READY' || p === 'BOSS_BATTLE' || p === 'VICTORY_PARADE' || p === 'SESSION_END_INVASION' || p === 'COOLDOWN';

/**
 * 遊んでいるあいだの画面。街も建築現場もひとつの遊び場として扱い、カメラモードを持たない。
 * - 建築パネルの開閉状態と、ゲーム進行状態（HUD/ボス/BGM）を完全に分離する。
 */
export default function Town({ sim, covered, onEnd, onStale, onMap, onHelp, onReady: ready1 }: { sim: ToyTownSim; covered: boolean; onEnd: () => void; onStale: () => void; onMap: () => void; onHelp: (id: string) => void; onReady: () => void }) {
  const panel = useGame((s) => s.panel);
  // セーブ全体は見ない。0.5秒ごとの読み直しで描き直すと、ドラッグ中のタッチ操作まで作り直されてしまう
  const unlocked = useGame((s) => isBuildUnlocked(s.save));
  const world = useGame((s) => hasClearedBaseTowns(s.save));
  const [phase, setPhase] = useState(sim.phase);
  const [ready, setReady] = useState(false);
  const [wipe, setWipe] = useState(0);
  const [notice, setNotice] = useState(false);
  const [unlockedToast, setUnlockedToast] = useState(false);
  const [buildToast, setBuildToast] = useState<number | null>(null);
  const [showBuildPanel, setShowBuildPanel] = useState(false);
  const pendingToastRef = useRef<number | null>(null);
  const ui = useRef<HTMLDivElement>(null);
  useEffect(() => followViewport(ui.current!), []);

  const mapWorks = worksForMap(MAP.id);
  const buildDef = unlocked && mapWorks.length > 0 ? mapWorks[0]! : null;
  const owned = useGame((s) => !!buildDef && workSaveOf(s.save, buildDef.id).owned);

  const buildSim = useMemo(() => {
    if (!buildDef) return null;
    return new BuildSiteSim(buildDef, {
      get: () => workSaveOf(useGame.getState().save, buildDef.id),
      place: (blockId) => useGame.getState().placeBuildBlock(buildDef.id, blockId),
      markCelebrated: (stage) => useGame.getState().markBuildCelebrated(buildDef.id, stage),
    });
  }, [buildDef]);
  /** 街で遊んでいる途中に解放されることもあるので、下の効果からは、いつも今の現場を見る */
  const site = useRef(buildSim);
  site.current = buildSim;
  const stopBuild = () => { if (site.current) site.current.paused = true; };

  const showToast = useCallback((stage: number) => {
    setBuildToast(stage);
    window.setTimeout(() => setBuildToast((cur) => (cur === stage ? null : cur)), 9000);
  }, []);

  /** 建築現場へカメラを滑らかに寄せ、必要なら建築パネルを開く（ゲームモードは変えない） */
  const focusBuildSite = useCallback((openPanel: boolean) => {
    if (!buildDef) return;
    const [ox, oz] = buildDef.site.offset;
    panToWorld(ox, oz + 0.4, 1.0);
    if (openPanel && !isBossPhase(sim.phase)) setShowBuildPanel(true);
  }, [buildDef, sim]);

  /** 建築現場を直接タップしたとき：パネルを開く（ボス対応中は優先しない） */
  const onTapBuildSite = useCallback(() => {
    if (!buildDef) return;
    closePanels();
    if (!isBossPhase(sim.phase)) {
      audio.play('tap');
      setShowBuildPanel(true);
    }
  }, [buildDef, sim]);

  /** 目標ボタンを押したとき、対象が画面外ならそっと視界に入れる */
  const onGoalFocus = useCallback((g: Goal) => {
    // 攻撃のたびにカメラを動かさない。必殺技だけは、ボスが見えていなければ見せる
    if (g.type === 'attack' || g.type === 'boss') return;
    const p = projectPoint(g.x, 1, g.z);
    if (!p || !p.inView) panToWorld(g.x, g.z, 1.0);
  }, []);

  useEffect(() => {
    if (!buildSim || !buildDef) return;
    if (__DEBUG_TOOLS__) {
      Object.assign(window, {
        __buildSim: buildSim,
        __setCam: (mode: 'town' | 'build' | 'all') => setCamMode(mode),
        __openBuildPanel: (open: boolean) => setShowBuildPanel(open),
      });
    }
    // 建築エリアの効果音だけを遅延読み込み（BGMはゲーム状態のみに従う）
    audio.enter([...MAP.sfx, ...buildDef.sfx], MAP.id);
    const off = buildSim.on((e) => {
      if (e.type === 'sfx') {
        // カメラと建築現場の距離から自然に音量を調整する（モードには依存しない）
        const d = cameraDistTo(buildDef.site.offset[0], buildDef.site.offset[1]);
        const distScale = Math.max(0.38, Math.min(1, 1 - Math.max(0, d - 18) / 36));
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
        if (isBossPhase(sim.phase)) {
          pendingToastRef.current = e.stage;
        } else {
          showToast(e.stage);
        }
      }
    });
    return () => { off(); };
  }, [buildSim, buildDef, sim, showToast]);

  useEffect(() => {
    audio.enter(buildDef ? [...MAP.sfx, ...buildDef.sfx] : MAP.sfx, MAP.id);
    // 戦いの音は、再戦が近づいてから読む。はじめて入るときを重くしない
    const arm = (p: ToyTownSim['phase']) => { if (p === 'BOSS_READY' || p === 'BOSS_BATTLE') audio.more(BATTLE_SFX); if (sim.metal && p !== 'PEACEFUL' && p !== 'VICTORY_PARADE') audio.more(METAL_SFX); };
    const track = () => audio.setTrack(sim.shiny ? 'metal' : MAP.bgm[sim.mood]);
    arm(sim.phase);
    track();
    const guide = new TownVoice(sim, MAP.voice, (id, o) => voice.say(id, o), () => voice.forget());
    guide.opened();
    const id = setInterval(() => { if (!document.hidden) guide.look(useGame.getState().panel !== 'none'); }, 500);
    const off = sim.on((e) => {
      guide.event(e);
      if (e.type === 'sfx') audio.play(e.name, e.rate, e.volume);
      else if (e.type === 'news' && e.news.what === 'finale') battleCamera('finale');
      else if (e.type === 'mood') track();
      else if (e.type === 'wipe') setWipe((n) => n + 1);
      else if (e.type === 'facility') useGame.getState().openFacility(e.id);
      else if (e.type === 'phase') {
        setPhase(e.phase); arm(e.phase);
        if (isBossPhase(e.phase)) {
          closePanels();
          setShowBuildPanel(false);
        }
        // 建築エリアを見ていたら、1回だけ街へカメラを向ける。あとは自由に動かせる
        if (e.phase === 'BOSS_INVASION') glideToTown();
        if (e.phase === 'BOSS_BATTLE') battleCamera('start');
        if (e.phase === 'VICTORY_PARADE') battleCamera('end');
        if (e.phase === 'SESSION_END_INVASION') {
          stopBuild();
          setCamMode('town');
        }
        if (e.phase === 'PEACEFUL' && pendingToastRef.current !== null) {
          const st = pendingToastRef.current;
          pendingToastRef.current = null;
          showToast(st);
        }
        // 最初に助ける人のところへ、すこし寄る（建築エリアにもどって見ているなら、じゃまをしない）
        if (e.phase === 'DEVASTATED' && lookingAtTown()) { const g = sim.goal(); if (g) look(g.x, g.z, 3.2, 1.5); }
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
      if (sim.ended) { stopBuild(); onEnd(); return; }
      if (isStale(useGame, sim)) { stopBuild(); onStale(); return; }
      if (endSessionIfDue(useGame, sim)) {
        stopBuild();
        closePanels(); setShowBuildPanel(false); g.setFocus(null); setNotice(false); return;
      }
      g.checkDaily();
      // ほかの街には、記録の上だけでボスが来る。この街の番なら、落ちついてから、いつもの襲来を始める
      if (g.settleVisits(MAP.id)) sim.back = true;
      // お祝いは、街が落ちついているとき（パレード中も）に見せる
      if (g.syncUnlock() && (!isBossPhase(sim.phase) || sim.phase === 'VICTORY_PARADE')) {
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
    if (!buildDef || !buildSim) return null;
    return {
      sim: buildSim,
      def: buildDef,
      owned,
      getSave: getBuildSave,
      onTapSite: onTapBuildSite,
    };
  }, [buildDef, buildSim, owned, getBuildSave, onTapBuildSite]);

  return (
    <main className="app" data-ready={ready && !covered} data-map={MAP.id}>
      <GameCanvas sim={sim} build={canvasBuild} onTouch={closePanels} onReady={onReady} />
      {/* 3Dの街と、上に重ねる画面を分ける。こちらだけを、見えている範囲に合わせる */}
      <div className="ui" ref={ui}>
        <Hud sim={sim} onMap={onMap} onGoalFocus={onGoalFocus} />
        {buildDef && (
          <BuildWorldSign
            def={buildDef}
            hidden={panel !== 'none' || showBuildPanel || isBossPhase(phase)}
            onTapSign={onTapBuildSite}
            onTapEdge={() => focusBuildSite(true)}
          />
        )}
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
        {buildToast !== null && !isBossPhase(phase) && (
          <button
            className="notice bdone-toast"
            role="status"
            data-testid="build-complete-toast"
            onClick={() => { setBuildToast(null); focusBuildSite(true); }}
          >
            <span><Blocks /></span><b>できたよ！ みにいこう！</b>
          </button>
        )}
        {unlockedToast && (!isBossPhase(phase) || phase === 'VICTORY_PARADE') && (
          <div className="notice bunlock-toast" role="status" data-testid="build-unlocked-toast">
            <span><Star on /></span><b>みんなの まちが へいわになったね！<br />こんどは なにか つくってみよう！</b>
          </div>
        )}
        {world && (
          <WorldNews
            live={MAP.id} slim={phase === 'DEVASTATED' || phase === 'RECOVERY'} calm={3500} onGo={onHelp}
            off={phase !== 'PEACEFUL' && phase !== 'DEVASTATED' && phase !== 'RECOVERY'}
            hold={covered || panel !== 'none' || notice || buildToast !== null || unlockedToast}
          />
        )}
      </div>
      {wipe > 0 && <div key={wipe} className="wipe" aria-hidden><i /></div>}
    </main>
  );
}
