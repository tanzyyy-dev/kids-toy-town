import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { audio, voice } from '../audio/engine';
import { getBuildWork } from '../game/build';
import { clock } from '../game/core/clock';
import type { ToyTownSim } from '../game/sim';
import { useGame } from '../game/state/store';
import { SAVE_KEY } from '../persistence/save';
import { OtherTab } from '../ui/Rest';
import { Cover, goodNight, Top } from '../ui/Top';
import { useOnlyTab } from './onlyTab';

/** 3Dの部分は、最初のマップを選ぶまで読まない。TOPをすぐに出すため */
const town = () => import('./Town');
const Town = lazy(town);
const BuildView = lazy(() => import('../ui/BuildView'));
/** 街の中ではなく、ここに置く。街がしまわれる休憩やTOPでも使えるように */
const DebugPanel = __DEBUG_TOOLS__ ? lazy(() => import('../ui/DebugPanel')) : null;
const param = (n: string) => (__DEBUG_TOOLS__ ? new URLSearchParams(location.search).get(n) : null);
const COVER_IN = 380, COVER_MIN = 900, COVER_OUT = 420;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * TOP画面とマップの行き来。動いている街は、いつも1つだけ。
 * 出るときは「保存 → 音を止める → 3Dを片づける」、入るときは「必要なものを読む → 街を作る → 幕を開ける」の順。
 */
function Game() {
  const [sim, setSim] = useState<ToyTownSim | null>(null);
  const [buildId, setBuildId] = useState<string | null>(null);
  const [cover, setCover] = useState<{ to: string | null; out: boolean } | null>(null);
  const now = useRef<ToyTownSim | null>(null), busy = useRef(false), since = useRef(0), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const leave = useCallback((save: boolean) => {
    setBuildId(null);
    if (!now.current) {
      voice.enter(null); audio.leave();
      const g = useGame.getState(); g.setPanel('none'); g.setFocus(null);
      return;
    }
    if (save) now.current.suspend();
    now.current = null;
    voice.enter(null); audio.leave();
    const g = useGame.getState(); g.setPanel('none'); g.setFocus(null);
    setSim(null);
  }, []);
  const go = useCallback(async (id: string) => {
    if (busy.current) return;
    const g = useGame.getState();
    g.endSession();
    if (g.session().kind === 'rest') return;
    busy.current = true; since.current = performance.now();
    audio.play('engine', 1.1, 0.6); audio.setTrack(null);
    voice.enter('town'); voice.say('common/go');
    setCover({ to: id, out: false });
    try {
      const [{ open }] = await Promise.all([town().then(() => import('./enter')), wait(COVER_IN)]);
      // 乱数の種は、デバッグ時だけURLで固定できる（?seed=1）
      // 読んでいるあいだにほかのタブへ譲っていたら、選んだマップを保存しない
      const s = await open(id, () => alive.current, Number(param('seed')) || undefined);
      if (!s) { busy.current = false; setCover(null); voice.enter('top'); return; }
      now.current = s; setSim(s);
    } catch { busy.current = false; setCover(null); audio.setTrack('top'); voice.enter('top'); }
  }, []);
  const onReady = useCallback(async () => {
    await wait(Math.max(0, COVER_MIN - (performance.now() - since.current)));
    setCover((c) => c && { ...c, out: true });
    await wait(COVER_OUT);
    setCover(null); busy.current = false;
  }, []);
  const onEnterBuild = useCallback(async (workId: string) => {
    if (busy.current || !getBuildWork(workId)) return;
    const g = useGame.getState();
    g.endSession();
    if (g.session().kind === 'rest') return;
    busy.current = true; since.current = performance.now();
    audio.play('engine', 1.1, 0.55); audio.setTrack(null);
    setCover({ to: null, out: false });
    await wait(COVER_IN);
    if (now.current) { now.current.suspend(); now.current = null; }
    setSim(null);
    setBuildId(workId);
  }, []);
  const onBackFromBuild = useCallback(async () => {
    const def = buildId ? getBuildWork(buildId) : undefined;
    if (busy.current) return;
    setBuildId(null);
    await go(def?.mapId ?? 'kotokoto');
  }, [buildId, go]);
  const onMap = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setCover({ to: null, out: false });
    await wait(COVER_IN);
    leave(true);
    await wait(60);
    setCover({ to: null, out: true });
    await wait(COVER_OUT);
    setCover(null); busy.current = false;
  }, [leave]);
  const onEnd = useCallback(() => { leave(false); audio.play('rest'); goodNight(); }, [leave]);

  // 幕が動いているあいだは待つ。次の確認（0.5秒後）で、もう一度呼ばれる
  const onStale = useCallback(() => { if (!busy.current) leave(false); }, [leave]);

  // デバッグ用：?map=minato で、TOPを通らずに始める
  useEffect(() => { const id = param('map'); if (id) void go(id); }, [go]);
  const jump = useCallback(async (id: string | null) => { if (now.current || buildId) await onMap(); if (id) await go(id); }, [buildId, go, onMap]);
  useEffect(() => { if (__DEBUG_TOOLS__) Object.assign(window, { __go: (id: string | null) => void jump(id), __build: (id: string) => void onEnterBuild(id) }); }, [jump, onEnterBuild]);
  const buildDef = buildId ? getBuildWork(buildId) : undefined;
  return (
    <>
      {buildDef ? (
        <Suspense fallback={null}>
          <BuildView key={buildDef.id} def={buildDef} covered={!!cover} onBackTown={onBackFromBuild} onTop={onMap} onEnd={onEnd} onReady={onReady} />
        </Suspense>
      ) : sim ? (
        <Suspense fallback={null}>
          <Town key={sim.uid} sim={sim} covered={!!cover} onEnd={onEnd} onStale={onStale} onMap={onMap} onBuild={onEnterBuild} onReady={onReady} />
        </Suspense>
      ) : (
        <Top onPick={go} busy={!!cover} />
      )}
      {DebugPanel && <Suspense fallback={null}><DebugPanel sim={sim} activeWorkId={buildId} tools={{ busy: !!cover, go: jump, leave, enterBuild: onEnterBuild }} /></Suspense>}
      {cover && <Cover to={cover.to} out={cover.out} />}
    </>
  );
}

export function App() {
  const sound = useGame((s) => s.save.sound);
  const tab = useOnlyTab();
  useEffect(() => { audio.apply(sound); if (sound.muted || !sound.voice) voice.clear(); }, [sound]);
  useEffect(() => {
    if (__DEBUG_TOOLS__) Object.assign(window, { __game: useGame, __clock: clock });
    const visible = () => { if (document.hidden) voice.clear(); audio.setHidden(document.hidden); }, unlock = () => { audio.unlock(); voice.touched(); };
    const changed = (e: StorageEvent) => { if (e.key === SAVE_KEY || e.key === null) useGame.getState().refresh(); };
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock); window.addEventListener('storage', changed);
    return () => {
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); window.removeEventListener('storage', changed);
    };
  }, []);
  useEffect(() => { if (tab.state === 'other') { voice.enter(null); audio.setTrack(null); document.getElementById('boot')?.classList.add('done'); } }, [tab.state]);
  if (tab.state === 'wait') return null;
  return tab.state === 'other' ? <OtherTab onTake={() => { useGame.getState().refresh(); tab.take(); }} /> : <Game />;
}
