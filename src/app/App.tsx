import { useCallback, useEffect, useState } from 'react';
import { audio } from '../audio/engine';
import { createTown } from '../game/core/bind';
import { clock } from '../game/core/clock';
import type { ToyTownSim } from '../game/sim';
import { useGame } from '../game/state/store';
import { SAVE_KEY } from '../persistence/save';
import { OtherTab, Rest, useSession } from '../ui/Rest';
import { Town } from './Town';
import { useOnlyTab } from './onlyTab';

type Screen = ToyTownSim | 'rest' | null;
// 乱数の種は、デバッグ時だけURLで固定できる（?seed=1）
const open = () => createTown(useGame, __DEBUG_TOOLS__ ? Number(new URLSearchParams(location.search).get('seed')) || undefined : undefined);
/** 開いたとき：時間が過ぎていれば終わりを反映し、初めてなら遊び始める */
function enter(): Screen {
  const g = useGame.getState();
  g.endSession();
  const st = useGame.getState().session();
  // 休憩が明けても、自分から「あそぶ」を押すまで始めない
  if (st.kind === 'rest' || st.kind === 'over') return 'rest';
  return g.startSession() ? open() : 'rest';
}

function Game() {
  const [screen, setScreen] = useState<Screen>(null);
  useEffect(() => { setScreen(enter()); }, []);
  const status = useSession();
  const onEnd = useCallback(() => { audio.play('rest'); audio.setMood(null); setScreen('rest'); }, []);
  useEffect(() => { if (screen === 'rest') { audio.setMood(null); document.getElementById('boot')?.classList.add('done'); } }, [screen]);
  if (screen === 'rest') return <Rest status={status} onStart={() => { if (useGame.getState().startSession()) { audio.unlock(); setScreen(open()); } }} />;
  return screen && <Town sim={screen} onEnd={onEnd} />;
}

export function App() {
  const sound = useGame((s) => s.save.sound);
  const tab = useOnlyTab();
  useEffect(() => { audio.apply(sound); }, [sound]);
  useEffect(() => {
    if (__DEBUG_TOOLS__) Object.assign(window, { __game: useGame, __clock: clock });
    const visible = () => audio.setHidden(document.hidden), unlock = () => audio.unlock();
    const changed = (e: StorageEvent) => { if (e.key === SAVE_KEY || e.key === null) useGame.getState().refresh(); };
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock); window.addEventListener('storage', changed);
    return () => {
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); window.removeEventListener('storage', changed);
    };
  }, []);
  useEffect(() => { if (tab.state === 'other') { audio.setMood(null); document.getElementById('boot')?.classList.add('done'); } }, [tab.state]);
  if (tab.state === 'wait') return null;
  return tab.state === 'other' ? <OtherTab onTake={() => { useGame.getState().refresh(); tab.take(); }} /> : <Game />;
}
