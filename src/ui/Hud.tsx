import { useEffect, useRef, useState } from 'react';
import { audio } from '../audio/engine';
import { MAP } from '../game/maps';
import type { MarkerIcon } from '../game/maps/types';
import type { Goal, ToyTownSim } from '../game/sim';
import { callingElsewhere, useGame } from '../game/state/store';
import { toUi } from '../app/viewport';
import { isViewMoved, resetView, rotate, toScreen, TURN } from '../game/world/Stage';
import { Anchor, Bag, Boss, Coin, Drop, Gear, Gondola, Help, House, MapIcon, Parcel, Party, Paw, Plane, Plant, Rock, Home, Signal, Siren, Speaker, Tower, Train, Turn, Wrench, Zap, ZapBig } from './icons';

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
    const p = toScreen(e.x, e.y, e.z), a = p && toUi(p), b = to.current.getBoundingClientRect(), o = box.current.getBoundingClientRect(), z = box.current.offsetWidth / (o.width || 1), proto = box.current.firstElementChild!;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // ごほうびは、何枚もらえたかを数字でも見せる
    if (a && e.big) {
      const t = document.createElement('b');
      t.textContent = `+${e.amount}`; box.current.append(t);
      const x = Math.max(44, Math.min(box.current.offsetWidth - 70, a.x)), y = Math.max(150, Math.min(box.current.offsetHeight - 130, a.y));
      t.animate([{ transform: `translate(${x}px, ${y}px) translate(-50%, 0) scale(${calm ? 1 : 0.3})`, opacity: 0 }, { transform: `translate(${x}px, ${y - 34}px) translate(-50%, 0) scale(${calm ? 1 : 1.2})`, opacity: 1, offset: 0.2 }, { transform: `translate(${x}px, ${y - 44}px) translate(-50%, 0)`, opacity: 1, offset: 0.75 }, { transform: `translate(${x}px, ${y - 70}px) translate(-50%, 0)`, opacity: 0 }], { duration: 1500, fill: 'both' }).onfinish = () => t.remove();
    }
    if (a && !calm) for (let i = 0; i < (e.amount >= 100 ? 9 : 4); i++) {
      const c = proto.cloneNode(true) as HTMLElement, x1 = (b.left - o.left) * z + 28, y1 = (b.top - o.top) * z + 28;
      c.hidden = false; box.current.append(c);
      const mx = a.x + ((i % 5) - 1.5) * 34, my = a.y - 60 - i * 8;
      c.animate([
        { transform: `translate(${a.x}px, ${a.y}px) scale(.2)` }, { transform: `translate(${mx}px, ${my}px) scale(1.15)`, offset: 0.35, easing: 'cubic-bezier(.5,0,.8,.6)' },
        { transform: `translate(${x1}px, ${y1}px) scale(.7)` },
      ], { duration: 850, delay: i * 70, fill: 'both' }).onfinish = () => c.remove();
    }
    setTimeout(() => { audio.play('coin'); to.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 260 }); }, a && !calm ? 800 : 0);
  }), [sim, to]);
  return <div ref={box} className="flying" aria-hidden><span hidden><Coin /></span></div>;
}

const GOAL: Record<Goal['type'], string> = { rescue: 'たすける', repair: 'なおす', job: 'おてつだい', build: 'たてる', boss: 'おいかえす', attack: 'こうげき！', special: 'ひっさつわざ！' };
const KIND: Partial<Record<MarkerIcon, () => React.ReactElement>> = { water: Drop, paw: Paw, traffic: Signal, anchor: Anchor, plane: Plane, tower: Tower, bag: Bag, plant: Plant, party: Party, box: Parcel, train: Train, gondola: Gondola, rock: Rock };
function GoalIcon({ g }: { g: Goal }) {
  if (g.type === 'rescue') return <Help />;
  if (g.type === 'build') return <House />;
  if (g.type === 'boss') return <Boss />;
  if (g.type === 'attack') return <Zap />;
  if (g.type === 'special') return <ZapBig />;
  const K = KIND[MAP.incidents[g.kind!]?.icon ?? 'wrench'] ?? Wrench;
  return <K />;
}

interface View { busy: boolean; lock: 'battle' | 'parade' | null; moved: boolean; metal: boolean; prize: number; got: boolean; goal: Goal | null; finale: boolean; power: number | null; left: number; warning: boolean; upgrade: boolean; hint: boolean }
const look = (sim: ToyTownSim): View => {
  const st = useGame.getState().session(), goal = sim.goal(), prize = sim.parade ? sim.prize : null;
  return {
    lock: !sim.locked ? null : sim.phase === 'BOSS_BATTLE' ? 'battle' : 'parade', moved: isViewMoved(), metal: sim.shiny, prize: prize?.amount ?? 0, got: !!prize?.got,
    busy: sim.phase === 'SESSION_END_INVASION' || sim.phase === 'COOLDOWN', goal, hint: sim.hint, upgrade: goal?.type === 'build' && sim.facilities.get(goal.id).level > 0,
    // ボスの、のこりの元気。攻撃が当たって減った本物の値だけを見せる
    power: sim.phase === 'BOSS_BATTLE' ? Math.ceil((1 - (sim.encounter?.power ?? 1)) * 100) / 100 : null, finale: !!sim.encounter?.finishing,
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

/** 街のまわりを、ぐるっと見るボタン。指2本のひねりや、マウスの右ボタンでもできる */
function CameraButtons({ moved }: { moved: boolean }) {
  const turn = (by: number) => { audio.play('tap', 1.2, 0.6); rotate(by); };
  return (
    <div className="hud cam" data-testid="camera">
      <button className="btn round" aria-label="ひだりに まわす" data-testid="turn-left" onClick={() => turn(-TURN)}><Turn left /></button>
      <button className="btn round" aria-label="みぎに まわす" data-testid="turn-right" onClick={() => turn(TURN)}><Turn /></button>
      {moved && <button className="btn round" aria-label="もとの ながめに もどす" data-testid="view-reset" onClick={() => { audio.play('tap'); resetView(); }}><Home /></button>}
    </div>
  );
}
const WAIT = { battle: ['かいじゅうを', 'おいかえしてからね'], parade: ['パレードを', 'みてからね'] } as const;
/** TOPへもどるボタン。見せ場のあいだは押せず、押すと、いつ押せるかを教える */
function MapButton({ lock, calling, onMap }: { lock: View['lock']; calling: boolean; onMap: () => void }) {
  const [why, setWhy] = useState(0);
  useEffect(() => { if (!why) return; const id = setTimeout(() => setWhy(0), 2600); return () => clearTimeout(id); }, [why]);
  return (
    <>
      <button className="btn round map-button" aria-label={lock ? `マップを えらぶ（${WAIT[lock].join('')}）` : 'マップを えらぶ'} aria-disabled={!!lock} data-testid="to-top" onClick={() => { if (lock) { audio.play('tap', 0.7, 0.6); setWhy((n) => n + 1); return; } audio.play('tap'); onMap(); }}><MapIcon />{calling && <i className="sos" data-testid="sos"><Siren /></i>}</button>
      {lock && why > 0 && <div key={why} className="wait-tip" role="status" data-testid="wait-tip">{WAIT[lock][0]}<br />{WAIT[lock][1]}</div>}
    </>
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

/**
 * HUD の表示条件はカメラ位置やモードではなく、ゲーム進行状態（sim / panel / session）だけで決める。
 * 右下の主要操作ボタンは、カメラがどこを向いていても常に表示する。
 */
export function Hud({
  sim,
  onMap,
  onGoalFocus,
}: {
  sim: ToyTownSim;
  onMap: () => void;
  onGoalFocus?: (g: Goal) => void;
}) {
  const coins = useGame((s) => s.save.coins);
  const panel = useGame((s) => s.panel);
  const calling = useGame((s) => callingElsewhere(s.save, MAP.id));
  const shown = useCounting(coins);
  const wallet = useRef<HTMLDivElement>(null);
  const [v, setV] = useState(() => look(sim));
  useEffect(() => {
    // 毎フレームではなく、0.2秒ごとに見て、変わったときだけ描き直す
    const id = setInterval(() => setV((o) => { const n = look(sim); return JSON.stringify(n) === JSON.stringify(o) ? o : n; }), 200);
    return () => clearInterval(id);
  }, [sim]);
  const press = (el: HTMLElement) => {
    const g = sim.doGoal();
    // 連打しても、押すたびに手ごたえを返す
    if (g?.type === 'attack' && !matchMedia('(prefers-reduced-motion: reduce)').matches) el.animate([{ transform: 'scale(.88)' }, { transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 240 });
    if (g) {
      onGoalFocus?.(g);
      setV(look(sim));
    }
  };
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
          <MapButton lock={v.lock} calling={calling} onMap={onMap} />
        </div>
      )}
      {!v.busy && panel === 'none' && <CameraButtons moved={v.moved} />}
      {v.prize > 0 && (
        <div key={String(v.got)} className={`prize ${v.got ? 'got' : ''}`} role="status" data-testid="prize" data-got={v.got}><Coin /><span>{v.got ? 'パレードボーナス！' : 'さいごまで みると'}</span><b>+{v.prize}</b></div>
      )}
      {v.power !== null && (
        <div className="power" role="img" aria-label="かいじゅうの げんき" data-testid="power" data-left={v.power} data-metal={v.metal} data-mood={v.power > 0.55 ? 'strong' : v.power > 0.25 ? 'tired' : 'weak'}><span key={v.power}><Boss sleepy={v.power <= 0} /></span><i><u style={{ width: `${v.power * 100}%` }} /><b style={{ width: `${v.power * 100}%` }} /></i></div>
      )}
      {v.metal && v.power === null && !v.goal && !v.busy && <div className="finale metal-come" aria-hidden data-testid="metal-banner"><b>メタルかいじゅう！</b></div>}
      {v.finale && <div className="finale" aria-hidden data-testid="finale"><b>ひっさつわざ！</b></div>}
      {!v.busy && g && panel === 'none' && (
        <div className="hud bottom">
          <button key={g.type} className={`btn big ${g.type} ${v.hint || g.type === 'boss' || g.type === 'attack' ? 'pulse' : ''}`} data-testid="goal" data-goal={g.type} onClick={(e) => press(e.currentTarget)}><GoalIcon g={g} /><span>{v.upgrade ? 'つよくする' : GOAL[g.type]}</span></button>
        </div>
      )}
      <FlyingCoins sim={sim} to={wallet} />
    </>
  );
}
