import { useEffect, useState } from 'react';
import { audio, voice } from '../audio/engine';
import { worksForMap } from '../game/build';
import { hasClearedBaseTowns, isBuildUnlocked, stageProgress, workSaveOf } from '../game/build/logic';
import { BALANCE } from '../game/config/balance';
import { MAPS } from '../game/maps';
import { useGame } from '../game/state/store';
import type { MapSave, SaveData } from '../persistence/save';
import { Gift, SessionClock, SettingsButton, SoundButton, useCounting } from './Hud';
import { Blocks, Boss, Coin, Help, House, Siren, Star, Wrench } from './icons';
import { mapArt } from './mapArt';
import { Rest, useSession } from './Rest';
import { Settings } from './Settings';
import { WorldNews } from './WorldNews';

/** ゲーム全体の名前。最初のマップ「ことことタウン」とは別 */
const TITLE = [...'ことことワールド'], TILES = ['#f2685a', '#ffb52e', '#4fbf7a', '#4aa8dc', '#b18ae8', '#ff8fb0', '#ff9441', '#2fb5ac'];

type Stage = 'new' | 'repair' | 'grow' | 'won' | 'peace' | 'alarm' | 'fixing' | 'duel';
/** カードに出す、いまの進み具合。world は、全マップをクリアしたあと */
export function stageOf(m: MapSave, world = false): Stage {
  if (!m.played) return 'new';
  // ボスが来て、助けを待っている。着いてから暴れはじめるので、街はまだ壊れていない
  if (m.raid) return 'alarm';
  if (m.phase === 'PEACEFUL' || m.phase === 'VICTORY_PARADE') return 'peace';
  if (world) return m.phase === 'RECOVERY' ? 'fixing' : m.phase === 'BOSS_READY' || m.phase === 'BOSS_BATTLE' ? 'duel' : 'alarm';
  if (m.bossWins) return 'won';
  return Object.keys(m.facilities).length ? 'grow' : 'repair';
}
function Badge({ map, m, world }: { map: string; m: MapSave; world: boolean }) {
  const s = stageOf(m, world);
  const [icon, text] = { new: [<Star key="i" on />, 'はじめて'], repair: [<Wrench key="i" />, 'なおしている とちゅう'], grow: [<House key="i" />, 'しせつが そだっている'], won: [<Boss key="i" map={map} sleepy />, 'おいかえした'], peace: [<Help key="i" />, 'へいわ'],
    alarm: [<Siren key="i" />, 'たいへん！'], fixing: [<Wrench key="i" />, 'ふっこうちゅう'], duel: [<Boss key="i" map={map} />, 'たいけつ！'] }[s] as [React.ReactElement, string];
  return <span className="badge" data-stage={s} data-metal={m.raid === 'metal'}><i>{icon}{(s === 'alarm' || s === 'fixing' || s === 'duel') && <em><Star on /></em>}</i><span>{text}</span></span>;
}
/** 建築エリアの状態バッジ（完成前に作品の正体や名前は出さない） */
function BuildBadge({ mapId, save }: { mapId: string; save: SaveData }) {
  if (!isBuildUnlocked(save)) return null;
  const works = worksForMap(mapId);
  if (works.length === 0) return null;
  const w = works[0]!;
  const ws = workSaveOf(save, w.id);
  const p = stageProgress(w, ws);
  const label = !ws.owned ? 'あたらしい' : p.isFinalComplete ? '★かんせい' : p.isStageComplete ? `${p.stage + 1}だんかい` : `${p.pct}%`;
  return (
    <span className="bbadge" data-testid={`map-build-${mapId}`} data-state={!ws.owned ? 'unowned' : p.isFinalComplete ? 'done' : 'building'}>
      <i><Blocks /></i>
      <span>{label}</span>
    </span>
  );
}

/** 街の模型の絵。手が空いたときに、街とまったく同じ模型から1枚だけ描く */
function useDioramas(busy: boolean) {
  const [pics, set] = useState<Record<string, string>>({});
  useEffect(() => {
    if (busy) return;
    let alive = true;
    const go = () => void import('./diorama').then((m) => m.dioramas(Object.keys(MAPS), (id, url) => { if (alive) set((p) => ({ ...p, [id]: url })); }, () => alive)).catch(() => { /* 絵ができなくても、下絵のままで遊べる */ });
    const id = window.setTimeout(go, 500);
    return () => { alive = false; clearTimeout(id); };
  }, [busy]);
  return pics;
}

/** 休憩に入ったとき、1回だけ言うあいさつ */
export function goodNight() { voice.enter('rest'); voice.say('common/rest'); voice.say('common/later'); }
/** 15分が過ぎた合図。気づくのが遅れて、残りが「15分」と言えなくなっていたら、言わない */
export const sayWarning = (left: number) => { if (left > 13.5 * 60_000) voice.say('common/warn'); };

/** はじめの画面。おもちゃ屋さんの棚から、今日の箱を選ぶ。30分の時計は、最初の箱を選ぶまで始まらない */
export function Top({ onPick, busy }: { onPick: (id: string, help?: boolean) => void; busy: boolean }) {
  const status = useSession(), save = useGame((s) => s.save), coins = save.coins, maps = save.maps, panel = useGame((s) => s.panel), shown = useCounting(coins), pics = useDioramas(busy);
  useEffect(() => {
    // TOPにいるあいだに30分が過ぎたときも、最後に遊んだマップだけに終わりを反映する
    const check = () => { if (document.hidden) return; const g = useGame.getState(), s = g.session(); if (g.endSession() && g.session().kind === 'rest') goodNight(); if (s.kind === 'play' && s.warning && !g.save.session?.warned) { g.markWarned(); sayWarning(s.left); } if (s.kind !== 'rest') g.checkDaily(); g.syncUnlock(); g.settleVisits(null); };
    check();
    const id = setInterval(check, 1000);
    document.getElementById('boot')?.classList.add('done');
    performance.mark('top-ready');
    return () => clearInterval(id);
  }, []);
  const rest = status.kind === 'rest';
  const over = status.kind === 'over';
  const world = hasClearedBaseTowns(save);
  useEffect(() => { audio.setTrack(rest ? null : 'top'); }, [rest]);
  useEffect(() => {
    // カードを押して、もう出発している
    if (voice.scene === 'town') return;
    voice.enter(rest ? 'rest' : 'top');
    if (rest) return;
    // 街から戻ってきたときは、すぐに聞く。開いたばかりと休憩明けは、画面に触るまで黙っている
    if (over || (!voice.say('common/ask') && !voice.now)) voice.greet(over ? ['common/welcome', 'common/ask'] : ['common/ask']);
  }, [rest, over]);
  if (rest) return <Rest status={status} />;
  return (
    <main className="top" data-testid="top">
      <div className="hud top-left"><div className="coins" data-testid="coins" data-value={coins} aria-label={`コイン ${coins}まい`}><Coin /><span>{shown}</span></div><Gift short /></div>
      <div className="hud top-right">{status.kind === 'play' && <SessionClock left={status.left / BALANCE.session.play} warning={status.warning} />}<SoundButton /><SettingsButton /></div>
      <h1 className="logo" aria-label="ことことワールド">{TITLE.map((c, i) => <span key={i} aria-hidden style={{ background: TILES[i], rotate: `${[-4, 3, -2, 4, -3, 2, -4, 3][i]}deg` }}>{c}</span>)}</h1>
      <p className="ask">{status.kind === 'over' ? 'おはよう！ ' : ''}きょうは どこで あそぶ？</p>
      <div className={`shelf ${Object.keys(MAPS).length > 4 ? 'shelf-many' : ''}`} style={{ '--n': Math.min(Object.keys(MAPS).length, 4) } as React.CSSProperties}>
        {Object.values(MAPS).map((d) => {
          const a = mapArt(d.id);
          return (
            <button key={d.id} className="toybox" data-testid={`map-${d.id}`} style={{ '--c': a.color, '--d': a.dark, '--sky': a.sky } as React.CSSProperties} aria-label={d.name} onClick={() => onPick(d.id)}>
              <span className="window">{pics[d.id] ? <img src={pics[d.id]} alt="" draggable={false} /> : <a.Scene />}<Badge map={d.id} m={maps[d.id]!} world={world} /><BuildBadge mapId={d.id} save={save} /></span>
              <span className="label"><a.Ride /><b>{d.name}</b></span>
            </button>
          );
        })}
      </div>
      {world && <WorldNews live={null} off={busy} hold={panel !== 'none'} slim={false} calm={1500} onGo={(id) => onPick(id, true)} />}
      {panel === 'settings' && <Settings />}
    </main>
  );
}

/** マップへ向かうあいだの幕。乗り物が、とことこ通る */
export function Cover({ to, out }: { to: string | null; out: boolean }) {
  const a = to ? mapArt(to) : null;
  return (
    <div className={`cover ${out ? 'out' : ''}`} style={{ '--c': a?.color ?? '#ffd95e' } as React.CSSProperties} role="status" data-testid="cover" data-to={to ?? 'top'}>
      {a && <><span className="trip"><a.Ride /></span><b>{MAPS[to!]!.name}へ しゅっぱつ！</b></>}
    </div>
  );
}
