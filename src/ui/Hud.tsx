import { useEffect, useRef, useState } from 'react';
import { audio } from '../audio/engine';
import { useGame } from '../game/state/store';
import { Coin, Gear, Speaker, Wand } from './icons';

/** コインの数字を、ぱらぱらとめくるように増減させる */
function useCounting(value: number) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const a = from.current, t0 = performance.now();
    let id = 0;
    const tick = () => {
      const u = Math.min(1, (performance.now() - t0) / 900);
      from.current = Math.round(a + (value - a) * u);
      setShown(from.current);
      if (u < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [value]);
  return shown;
}

function Gift() {
  const gift = useGame((s) => s.gift);
  useEffect(() => {
    if (!gift) return;
    audio.play('coin');
    const id = setTimeout(() => useGame.getState().clearGift(), 3600);
    return () => clearTimeout(id);
  }, [gift]);
  if (!gift) return null;
  return (
    <div className="gift" key={gift.n} role="status" data-testid="gift">
      {[0, 1, 2, 3, 4].map((i) => <span key={i} className="gift-coin" style={{ animationDelay: `${0.5 + i * 0.13}s`, left: `${18 + i * 15}%` }}><Coin /></span>)}
      <b>きょうの コイン</b><strong>+{gift.amount}</strong>
    </div>
  );
}

export function Hud() {
  const coins = useGame((s) => s.save.coins);
  const muted = useGame((s) => s.save.sound.muted);
  const panel = useGame((s) => s.panel);
  const { setPanel, setSound } = useGame.getState();
  const shown = useCounting(coins);
  const toggle = (p: 'shop' | 'settings') => { audio.play('tap'); setPanel(panel === p ? 'none' : p); };
  return (
    <>
      <div className="hud top-left">
        <div className="coins" data-testid="coins" data-value={coins} aria-label={`コイン ${coins}まい`}><Coin /><span>{shown}</span></div>
        <Gift />
      </div>
      <div className="hud top-right">
        <button className="btn round" aria-label={muted ? 'おとを だす' : 'おとを けす'} aria-pressed={muted} data-testid="sound" onClick={() => { setSound({ muted: !muted }); if (muted) setTimeout(() => audio.play('tap'), 60); }}><Speaker off={muted} /></button>
        <button className="btn round" aria-label="せってい" data-testid="settings" aria-expanded={panel === 'settings'} onClick={() => toggle('settings')}><Gear /></button>
      </div>
      {panel !== 'shop' && (
        <div className="hud bottom">
          <button className="btn big" aria-label="パワーアップ" data-testid="open-shop" onClick={() => toggle('shop')}><Wand /><span>パワーアップ</span></button>
        </div>
      )}
    </>
  );
}
