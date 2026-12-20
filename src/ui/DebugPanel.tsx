import { lazy, Suspense, useEffect, useState } from 'react';
import { BALANCE } from '../game/config/balance';
import { clock } from '../game/core/clock';
import { MAPS } from '../game/maps';
import type { ToyTownSim } from '../game/sim';
import { addCoins, clearMaps, clearSession, finishRest, nextVisitNow, oweCoins, parseCoins, replanVisits, resetMap, sessionAt, setCoins, setExtended, standby, tryAlert, visitNow, wipeSave } from '../game/state/debug';
import { useGame } from '../game/state/store';
import { browserStorage } from '../persistence/save';
import { B, Box } from './debugParts';
import { DebugBuild } from './DebugBuild';
import DebugVoice from './DebugVoice';
import './debug.css';

const DebugTown = lazy(() => import('./DebugTown'));
/** 開いているか。はじめは閉じて、TOPのカードをかくさない。同じタブなら、開き直しても続く */
const OPEN = 'kotokoto-town:debug-open';
const MIN = 60_000, T = BALANCE.session;
const clockText = (ms: number) => `${Math.floor(ms / MIN)}:${String(Math.floor((ms % MIN) / 1000)).padStart(2, '0')}`;
export interface DebugTools {
  /** 幕が動いているあいだ */
  busy: boolean;
  /** マップへ移る。null はTOP */
  go: (id: string | null) => Promise<void>;
  /** 街をすぐにしまって、TOPに戻る。save が false なら、街のいまの状態は書かない */
  leave: (save: boolean) => void;
}

/**
 * 開発・E2E専用。本番ビルドには入らない。画面には ?debug のときだけ出す。
 * TOP・街・休憩のどこでも同じものが出る。動いている街がいる操作は DebugTown に分ける。
 */
export default function DebugPanel({ sim, tools }: { sim: ToyTownSim | null; tools: DebugTools }) {
  const show = new URLSearchParams(location.search).has('debug');
  const [open, setOpen] = useState(() => sessionStorage.getItem(OPEN) === '1'), [text, setText] = useState(''), [, tick] = useState(0);
  const save = useGame((s) => s.save), st = useGame.getState().session(), { busy } = tools;
  useEffect(() => { if (!show) return; const id = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(id); }, [show]);
  const toggle = () => { sessionStorage.setItem(OPEN, open ? '0' : '1'); setOpen(!open); };
  const town = sim && <Suspense fallback={null}><DebugTown key={sim.uid} sim={sim} show={show && open} /></Suspense>;
  if (!show) return town;

  const here = MAPS[save.mapId]!, resting = st.kind === 'rest', amount = parseCoins(text);
  /** セーブのマップを書きかえる。遊んでいる途中なら、街をしまってから書き、同じマップを開き直す */
  const rewrite = (ids: readonly string[], fn: () => void) => {
    const again = !!sim && ids.includes(here.id);
    if (again) tools.leave(false);
    fn();
    if (again) void tools.go(here.id);
  };
  const reset = (id: string) => { if (confirm(`${MAPS[id]!.name}の進み具合を消します。よろしいですか？`)) rewrite([id], () => resetMap(useGame, id)); };
  const at = (min: number) => { sessionAt(useGame, min); if (!sim) useGame.getState().endSession(); };
  const all = Object.keys(MAPS), left = 'left' in st ? ` のこり${Math.ceil(st.left / MIN)}分` : '', shifted = Math.round((clock.now() - Date.now()) / MIN);
  return (
    <aside className="debug" data-testid="debug">
      <button className="debug-toggle" data-testid="debug-toggle" aria-expanded={open} onClick={toggle}>{open ? '▼' : '▲'} デバッグ</button>
      {open && <div className="debug-body" data-testid="debug-body">
        <div data-testid="debug-state">{sim ? here.name : resting ? '休憩' : 'TOP'} / {st.kind}{left}{shifted ? ` / 時計${shifted > 0 ? '+' : ''}${shifted}分` : ''}</div>
        <Box name="マップ移動">
          <B id="top" off={busy || !sim} on={() => void tools.go(null)}>TOP</B>
          {all.map((id) => <B key={id} id={`go-${id}`} off={busy || resting} on={() => void tools.go(id)}>→{id}</B>)}
        </Box>
        <Box name="セッション・休憩" open>
          <B id="end-rest" off={busy || !resting} on={() => { tools.leave(false); finishRest(useGame); }}>休憩解除</B>
          <B id="reset-session" off={busy} on={() => { tools.leave(true); clearSession(useGame); }}>セッションリセット</B>
          <B id="15min" off={busy || st.kind !== 'play'} on={() => at(T.warnAt / MIN)}>15min</B>
          <B id="30min" off={busy || st.kind !== 'play'} on={() => at(T.play / MIN)}>30min</B>
          <B id="90min" off={busy || st.kind === 'none'} on={() => at((T.play + T.rest) / MIN)}>90min</B>
          <B id="rest" off={busy || st.kind !== 'play'} on={() => { tools.leave(true); at(T.play / MIN); useGame.getState().endSession(); }}>rest（演出なし）</B>
          <B id="extended-reset" off={!save.session?.extended} on={() => setExtended(useGame, false)}>延長：使ったことを取り消す</B>
          <pre data-testid="debug-extended">延長 {save.session?.extended ? '使った' : 'まだ'}</pre>
        </Box>
        <Box name={`コイン ${save.coins.toLocaleString('en-US')}`} id="coins" open>
          {[100, 1000, 10_000].map((n) => <B key={n} id={`coins-${n}`} on={() => addCoins(useGame, n)}>+{n.toLocaleString('en-US')}</B>)}
          <form onSubmit={(e) => { e.preventDefault(); if (amount !== null) setCoins(useGame, amount); }}>
            <input inputMode="numeric" size={10} value={text} placeholder="0以上の整数" aria-label="コイン残高" data-testid="debug-coins-input" onChange={(e) => setText(e.target.value)} />
            <button data-testid="debug-coins-set" disabled={amount === null}>設定</button>
          </form>
        </Box>
        <Box name="クリア">
          <B id="clear-map" off={busy} on={() => rewrite([here.id], () => clearMaps(useGame, [here.id]))}>{here.id} をクリア済みに</B>
          <B id="clear-all" off={busy} on={() => rewrite(all, () => clearMaps(useGame, all))}>{all.length}マップすべてクリア済みに</B>
        </Box>
        <Box name="ボスの再襲来（全マップクリア後）" id="visits">
          <B id="visit-next" off={busy || st.kind !== 'play'} on={() => nextVisitNow(useGame)}>次の襲来をいますぐ</B>
          <B id="visit-replan" off={busy || st.kind !== 'play'} on={() => replanVisits(useGame)}>予定を作り直す</B>
          {all.map((id) => <B key={id} id={`visit-${id}`} off={busy || st.kind !== 'play'} on={() => visitNow(useGame, id)}>襲来:{id}</B>)}
          {all.map((id) => <B key={id} id={`metal-${id}`} off={busy || st.kind !== 'play'} on={() => visitNow(useGame, id, true)}>メタル襲来:{id}</B>)}
          {all.map((id) => <B key={id} id={`standby-${id}`} off={busy} on={() => rewrite([id], () => standby(useGame, id, save.maps[id]!.raid === 'normal' ? 'metal' : save.maps[id]!.raid ? null : 'normal'))}>待機:{id}={save.maps[id]!.raid ?? 'なし'}</B>)}
          {all.map((id) => <B key={id} id={`alert-${id}`} off={busy || st.kind !== 'play'} on={() => tryAlert(useGame, id)}>ニュース:{id}</B>)}
          <pre data-testid="debug-visits">{save.session?.visits.map((v) => `${clockText(v.at)} ${v.map} ${{ wait: 'まだ', came: '来た', skip: '来ない' }[v.state]}${v.metal ? ' メタル' : ''}${v.told ? ' 知らせた' : ''}`).join('\n') || '予定なし'}{save.session ? `\nいま ${clockText(clock.now() - save.session.startedAt)}` : ''}</pre>
        </Box>
        <DebugBuild inTown={!!sim} onGoMap={(mapId) => void tools.go(mapId)} />
        <DebugVoice />
        {town}
        <Box name="セーブデータ">
          <B id="reset-map" off={busy} on={() => reset(here.id)}>いまのマップをリセット（{here.id}）</B>
          {all.map((id) => <B key={id} id={`reset-${id}`} off={busy} on={() => reset(id)}>reset {id}</B>)}
          <B id="reset-all" off={busy} on={() => { if (confirm('コイン・全マップ・時間・設定をすべて消します。よろしいですか？')) { tools.leave(false); wipeSave(useGame, browserStorage()); } }}>全セーブデータをリセット</B>
        </Box>
        <Box name="保存の状態">
          <B id="owe" off={busy} on={() => rewrite([here.id], () => oweCoins(useGame, here.id, 30))}>未受取のコイン30を作る（{here.id}）</B>
          <pre data-testid="debug-saved">{all.map((id) => { const m = save.maps[id]!; return `${id === save.mapId ? '*' : ' '}${id} ${m.phase} 施設${Object.values(m.facilities).reduce((a, n) => a + n, 0)} 勝${m.bossWins} 事件${m.open.length}${m.back ? ' 再襲来まち' : ''}${m.raid ? ` 待機:${m.raid}` : ''}${m.metal ? ' メタル' : ''}${m.left.length ? ` のこり${m.left.length}` : ''}${m.work.length ? ` 作業${m.work.length}` : ''}${m.due.length ? ` 未受取${m.due.reduce((a, [, n]) => a + n, 0)}` : ''}`; }).join('\n')}{`\n1日1回: ${save.lastGrant ?? '-'}`}</pre>
        </Box>
      </div>}
      {/* 閉じていても、window.__town などは用意する */}
      {!open && town}
    </aside>
  );
}
