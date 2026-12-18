import { useEffect, useRef, useState } from 'react';
import { audio } from '../audio/engine';
import { useGame } from '../game/state/store';
import { Close, Horn, Music } from './icons';

const HOLD_MS = 3000;
/** まちがえて消さないように、3秒間おし続けたときだけ実行する */
function HoldToReset() {
  const [holding, setHolding] = useState(false);
  const timer = useRef(0);
  const stop = () => { clearTimeout(timer.current); setHolding(false); };
  const start = () => {
    stop();
    setHolding(true);
    timer.current = window.setTimeout(() => { useGame.getState().reset(); location.reload(); }, HOLD_MS);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button className={`hold ${holding ? 'on' : ''}`} data-testid="reset" onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) start(); }} onKeyUp={stop} onBlur={stop}>
      <i /><span>さいしょから（3びょう ながおし）</span>
    </button>
  );
}

export function Settings() {
  const sound = useGame((s) => s.save.sound);
  const { setSound, setPanel } = useGame.getState();
  return (
    <section className="panel settings" role="dialog" aria-label="せってい" data-testid="settings-panel">
      <button className="btn round close" aria-label="とじる" onClick={() => { audio.play('tap'); setPanel('none'); }}><Close /></button>
      <label className="slider"><Music /><span>おんがく</span><input type="range" min="0" max="1" step="0.1" value={sound.bgm} data-testid="bgm" onChange={(e) => setSound({ bgm: Number(e.target.value), muted: false })} /></label>
      <label className="slider"><Horn /><span>おと</span><input type="range" min="0" max="1" step="0.1" value={sound.se} data-testid="se" onChange={(e) => setSound({ se: Number(e.target.value), muted: false })} onPointerUp={() => audio.play('horn')} /></label>
      <details>
        <summary>おうちの かたへ</summary>
        <p>広告・課金・通信によるデータ収集はありません。記録はこの端末の中だけに保存されます。コインは1日1回、自動でもらえます。</p>
        <p>音楽は ACE Music v1 Flash、効果音は Stable Audio 3 で生成しました。</p>
        <HoldToReset />
      </details>
    </section>
  );
}
