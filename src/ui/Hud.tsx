import { useEffect, useRef, useState } from 'react';
import { audio } from '../audio/engine';
import { worksForMap } from '../game/build';
import { MAP } from '../game/maps';
import type { MarkerIcon } from '../game/maps/types';
import type { Goal, ToyTownSim } from '../game/sim';
import { useGame } from '../game/state/store';
import { toScreen, type CameraMode } from '../game/world/Stage';
import { Anchor, Bag, Blocks, Boss, Cheer, Coin, Drop, Gear, Gondola, Help, House, MapIcon, Parcel, Party, Paw, Plane, Plant, Rock, Signal, Speaker, Tower, Train, Wrench } from './icons';

/** コインの数字を、ぱらぱらとめくるように増減させる */
export function useCounting(value: number) {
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

export function Gift({ short }: { short?: boolean }) {
  const gift = useGame((s) => s.gift);
  useEffect(() => {
    if (!gift) return;
    audio.play('coin');
    const id = setTimeout(() => useGame.getState().clearGift(), 3600);
    return () => clearTimeout(id);
  }, [gift]);
  if (!gift) return null;
  return (
    <div className={`gift ${short ? 'beside' : ''}`} key={gift.n} role="status" data-testid="gift">
      {[0, 1, 2, 3, 4].map((i) => <span key={i} className="gift-coin" style={{ animationDelay: `${0.5 + i * 0.13}s`, left: `${18 + i * 15}%` }}><Coin /></span>)}
      <b>きょうの コイン</b><strong>+{gift.amount}</strong>
    </div>
  );
}

/** 直した場所から、残高へコインが飛んでいく */
function FlyingCoins({ sim, to }: { sim: ToyTownSim; to: React.RefObject<HTMLDivElement | null> }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => sim.on((e) => {
    if (e.type !== 'reward' || !box.current || !to.current) return;
    const a = toScreen(e.x, e.y, e.z), b = to.current.getBoundingClientRect(), proto = box.current.firstElementChild!;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (a && !calm) for (let i = 0; i < 4; i++) {
      const c = proto.cloneNode(true) as HTMLElement, x1 = b.left + 28, y1 = b.top + 28;
      c.hidden = false; box.current.append(c);
      const mx = a.x + (i - 1.5) * 34, my = a.y - 60 - i * 8;
      c.animate([
        { transform: `translate(${a.x}px, ${a.y}px) scale(.2)` }, { transform: `translate(${mx}px, ${my}px) scale(1.15)`, offset: 0.35, easing: 'cubic-bezier(.5,0,.8,.6)' },
        { transform: `translate(${x1}px, ${y1}px) scale(.7)` },
      ], { duration: 850, delay: i * 70, fill: 'both' }).onfinish = () => c.remove();
    }
    setTimeout(() => { audio.play('coin'); to.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 260 }); }, a && !calm ? 800 : 0);
  }), [sim, to]);
  return <div ref={box} className="flying" aria-hidden><span hidden><Coin /></span></div>;
}

const GOAL: Record<Goal['type'], string> = { rescue: 'たすける', repair: 'なおす', job: 'おてつだい', build: 'たてる', boss: 'おいかえす', cheer: 'おうえん' };
const KIND: Partial<Record<MarkerIcon, () => React.ReactElement>> = { water: Drop, paw: Paw, traffic: Signal, anchor: Anchor, plane: Plane, tower: Tower, bag: Bag, plant: Plant, party: Party, box: Parcel, train: Train, gondola: Gondola, rock: Rock };
function GoalIcon({ g }: { g: Goal }) {
  if (g.type === 'rescue') return <Help />;
  if (g.type === 'build') return <House />;
  if (g.type === 'boss') return <Boss />;
  if (g.type === 'cheer') return <Cheer />;
  const K = KIND[MAP.incidents[g.kind!]?.icon ?? 'wrench'] ?? Wrench;
  return <K />;
}

interface View { busy: boolean; goal: Goal | null; power: number | null; left: number; warning: boolean; upgrade: boolean; hint: boolean }
const look = (sim: ToyTownSim): View => {
  const st = useGame.getState().session(), goal = sim.goal();
  return {
    busy: sim.phase === 'SESSION_END_INVASION' || sim.phase === 'COOLDOWN', goal, hint: sim.hint, upgrade: goal?.type === 'build' && sim.facilities.get(goal.id).level > 0,
    power: sim.phase === 'BOSS_BATTLE' ? Math.round((sim.encounter?.power ?? 1) * 40) / 40 : null,
    left: st.kind === 'play' ? Math.round((st.left / st.total) * 120) / 120 : 0, warning: st.kind === 'play' && st.warning,
  };
};

/** 残り時間。時計がだんだん減り、後半はボスの顔になる。数字は出さず、せかさない */
export function SessionClock({ left, warning }: { left: number; warning: boolean }) {
  const r = 24, len = 2 * Math.PI * r;
  return (
    <div className={`clock ${warning ? 'warn' : ''}`} role="img" aria-label={`あそべる じかん あと ${Math.ceil(left * 30)}ふん`} data-testid="clock" data-warning={warning}>
      <svg viewBox="0 0 58 58" aria-hidden><circle cx="29" cy="29" r={r} fill="none" stroke="#e3eaf2" strokeWidth="6" /><circle cx="29" cy="29" r={r} fill="none" stroke={warning ? '#38c3ab' : '#ffc531'} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${len * left} ${len}`} transform="rotate(-90 29 29)" />
        {!warning && <g stroke="#3a4a63" strokeWidth="4" strokeLinecap="round"><path d="M29 29V17" transform={`rotate(${(1 - left) * 360} 29 29)`} /><path d="M29 29h8" /></g>}
      </svg>
      {warning && <span><Boss /></span>}
    </div>
  );
}

/** 遊んでいるあいだの音のボタン。TOP画面でも使う */
export function SoundButton() {
  const muted = useGame((s) => s.save.sound.muted), { setSound } = useGame.getState();
  return <button className="btn round" aria-label={muted ? 'おとを だす' : 'おとを けす'} aria-pressed={muted} data-testid="sound" onClick={() => { setSound({ muted: !muted }); if (muted) setTimeout(() => audio.play('tap'), 60); }}><Speaker off={muted} /></button>;
}
export function SettingsButton() {
  const panel = useGame((s) => s.panel), { setPanel } = useGame.getState();
  return <button className="btn round" aria-label="せってい" data-testid="settings" aria-expanded={panel === 'settings'} onClick={() => { audio.play('tap'); setPanel(panel === 'settings' ? 'none' : 'settings'); }}><Gear /></button>;
}

export interface HudBuildInfo { owned: boolean; pct: number; done: boolean; stage: number }

export function Hud({
  sim,
  onMap,
  camMode = 'town',
  buildInfo = null,
  onCam,
  showGoal = true,
}: {
  sim: ToyTownSim;
  onMap: () => void;
  camMode?: CameraMode;
  buildInfo?: HudBuildInfo | null;
  onCam?: (mode: CameraMode) => void;
  showGoal?: boolean;
}) {
  const coins = useGame((s) => s.save.coins);
  const panel = useGame((s) => s.panel);
  const shown = useCounting(coins);
  const wallet = useRef<HTMLDivElement>(null);
  const [v, setV] = useState(() => look(sim));
  const hasBuild = !!buildInfo && !!onCam && worksForMap(MAP.id).length > 0;
  useEffect(() => {
    // 毎フレームではなく、0.2秒ごとに見て、変わったときだけ描き直す
    const id = setInterval(() => setV((o) => { const n = look(sim); return JSON.stringify(n) === JSON.stringify(o) ? o : n; }), 200);
    return () => clearInterval(id);
  }, [sim]);
  const press = () => { const g = sim.doGoal(); if (g) setV(look(sim)); };
  const g = v.goal;
  return (
    <>
      <div className="hud top-left">
        <div ref={wallet} className="coins" data-testid="coins" data-value={coins} aria-label={`コイン ${coins}まい`}><Coin /><span>{shown}</span></div>
        <Gift />
      </div>
      <div className="hud top-right">
        <SessionClock left={v.left} warning={v.warning} />
        <SoundButton /><SettingsButton />
      </div>
      {!v.busy && panel !== 'facility' && (
        <div className="hud bottom-left">
          <button className="btn round map-button" aria-label="マップを えらぶ" data-testid="to-top" onClick={() => { audio.play('tap'); onMap(); }}><MapIcon /></button>
        </div>
      )}
      {!v.busy && panel === 'none' && hasBuild && (
        <nav className="hud cam-bar" aria-label="みる ばしょ" data-testid="cam-bar">
          <button
            className={`btn cam-btn ${camMode === 'town' ? 'on' : ''}`}
            data-testid="cam-town"
            aria-pressed={camMode === 'town'}
            onClick={() => { audio.play('tap'); onCam!('town'); }}
          >
            <House /><span>まち</span>
          </button>
          <button
            className={`btn cam-btn ${camMode === 'build' ? 'on' : ''}`}
            data-testid="cam-build"
            aria-pressed={camMode === 'build'}
            onClick={() => { audio.play('tap'); onCam!('build'); }}
          >
            <Blocks /><span>けんちく</span>
            {buildInfo!.owned && (
              <i className="cam-pct" data-testid="cam-build-pct">{buildInfo!.done ? '★' : `${buildInfo!.pct}%`}</i>
            )}
          </button>
          <button
            className={`btn cam-btn ${camMode === 'all' ? 'on' : ''}`}
            data-testid="cam-all"
            aria-pressed={camMode === 'all'}
            onClick={() => { audio.play('tap'); onCam!('all'); }}
          >
            <MapIcon /><span>ぜんたい</span>
          </button>
        </nav>
      )}
      {v.power !== null && (
        <div className="power" role="img" aria-label="みんなの ちから" data-testid="power"><i><b style={{ width: `${v.power * 100}%` }} /></i><span><Boss sleepy={v.power >= 1} /></span></div>
      )}
      {showGoal && g && panel === 'none' && (
        <div className="hud bottom">
          <button key={g.type} className={`btn big ${g.type} ${v.hint || g.type === 'boss' || g.type === 'cheer' ? 'pulse' : ''}`} data-testid="goal" data-goal={g.type} onClick={press}><GoalIcon g={g} /><span>{v.upgrade ? 'つよくする' : GOAL[g.type]}</span></button>
        </div>
      )}
      <FlyingCoins sim={sim} to={wallet} />
    </>
  );
}
