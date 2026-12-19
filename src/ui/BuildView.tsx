import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audio, voice } from '../audio/engine';
import { quoteBlocks, stageProgress, workSaveOf } from '../game/build/logic';
import { BuildSiteSim } from '../game/build/sim';
import type { BuildWorkDef } from '../game/build/types';
import { BuildCanvas } from '../game/build/world/BuildCanvas';
import { releaseModels } from '../game/models/kit';
import { releaseMaterials } from '../game/models/materials';
import { useGame } from '../game/state/store';
import { Gift, SessionClock, SettingsButton, SoundButton, useCounting } from './Hud';
import { Blocks, Boss, Coin, MapIcon, Star } from './icons';
import { Settings } from './Settings';
import { sayWarning } from './Top';

const BUY_UNITS = [1, 5, 10] as const;

export default function BuildView({
  def,
  covered,
  onBackTown,
  onTop,
  onEnd,
  onReady: onReadyOuter,
}: {
  def: BuildWorkDef;
  covered: boolean;
  onBackTown: () => void;
  onTop: () => void;
  onEnd: () => void;
  onReady: () => void;
}) {
  const coins = useGame((s) => s.save.coins);
  const ws = useGame((s) => s.save.builds.works[def.id]) ?? workSaveOf(useGame.getState().save, def.id);
  const panel = useGame((s) => s.panel);
  const shownCoins = useCounting(coins);
  const [ready, setReady] = useState(false);
  const [confirmLot, setConfirmLot] = useState(false);
  const [notice, setNotice] = useState(false);
  const [shake, setShake] = useState<string | null>(null);
  const [, tick] = useState(0);
  const buyingRef = useRef(false);

  const sim = useMemo(() => {
    releaseModels();
    releaseMaterials();
    return new BuildSiteSim(def, {
      get: () => workSaveOf(useGame.getState().save, def.id),
      place: (blockId) => useGame.getState().placeBuildBlock(def.id, blockId),
      markCelebrated: (stage) => useGame.getState().markBuildCelebrated(def.id, stage),
    });
  }, [def]);

  useEffect(() => {
    if (__DEBUG_TOOLS__) Object.assign(window, { __buildSim: sim });
    audio.enter(def.sfx, null);
    audio.setTrack(def.bgm);
    voice.enter('town');
    if (ws.owned) {
      const p = stageProgress(def, ws);
      if (!p.isStageComplete && p.placed === 0 && p.queued === 0) voice.say('common/build-buy');
      else if (!p.isStageComplete) voice.say('common/build-open');
    } else {
      voice.say('common/build-open');
    }
    const off = sim.on((e) => {
      if (e.type === 'sfx') audio.play(e.name, e.rate, e.volume);
      else if (e.type === 'arrived') voice.say('common/build-arrived');
      else if (e.type === 'progress') voice.say('common/build-progress');
      else if (e.type === 'almost') voice.say('common/build-almost');
      else if (e.type === 'stage_complete') {
        const st = def.stages[e.stage];
        if (st) for (const v of st.celebration.voices) voice.say(v);
        tick((n) => n + 1);
      }
    });
    return () => { off(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim, def]);

  // 共有セッション監視（15分予告・30分終了）。建築作品は破壊されない。
  useEffect(() => {
    let timer = 0;
    const check = () => {
      if (document.hidden) return;
      const g = useGame.getState();
      const st = g.session();
      if (st.kind === 'rest' || (st.kind === 'play' && st.left <= 0)) {
        sim.paused = true;
        g.endSession();
        onEnd();
        return;
      }
      if (g.endSession()) {
        sim.paused = true;
        onEnd();
        return;
      }
      g.checkDaily();
      if (st.kind === 'play' && st.warning && !g.save.session?.warned) {
        g.markWarned();
        sayWarning(st.left);
        setNotice(true);
        timer = window.setTimeout(() => setNotice(false), 6000);
      }
      tick((n) => n + 1);
    };
    check();
    const id = setInterval(check, 500);
    return () => { clearInterval(id); clearTimeout(timer); };
  }, [sim, onEnd]);

  const handleReady = useCallback(() => {
    setReady(true);
    performance.mark('build-ready');
    onReadyOuter();
  }, [onReadyOuter]);

  const bump = (key: string) => {
    setShake(key);
    window.setTimeout(() => setShake((cur) => (cur === key ? null : cur)), 380);
  };

  const handleBuyLot = () => {
    if (buyingRef.current) return;
    buyingRef.current = true;
    const r = useGame.getState().buyBuildLot(def.id);
    buyingRef.current = false;
    if (!r.ok) { bump('lot'); audio.play('tap', 0.7, 0.5); return; }
    audio.play('powerup', 1, 0.75);
    voice.say('common/build-arrived');
    setConfirmLot(false);
    tick((n) => n + 1);
  };

  const handleBuyBlocks = (requested: number) => {
    if (buyingRef.current) return;
    buyingRef.current = true;
    const r = useGame.getState().buyBuildBlocks(def.id, requested);
    buyingRef.current = false;
    if (!r.ok) { bump(`b${requested}`); audio.play('tap', 0.7, 0.5); return; }
    audio.play('blockbuy', 1, 0.75);
    tick((n) => n + 1);
  };

  const handleAdvance = () => {
    if (useGame.getState().advanceBuildStage(def.id)) {
      audio.play('powerup', 1.1, 0.7);
      voice.say('common/build-buy');
      tick((n) => n + 1);
    }
  };

  const st = useGame.getState().session();
  const left = st.kind === 'play' ? st.left / st.total : 0;
  const warning = st.kind === 'play' && st.warning;
  const prog = stageProgress(def, ws);
  const stageDef = def.stages[prog.stage]!;
  const getSave = useCallback(() => workSaveOf(useGame.getState().save, def.id), [def.id]);

  return (
    <main className="app buildsite" data-ready={ready && !covered} data-testid="build-site" data-work={def.id}>
      <BuildCanvas sim={sim} def={def} getSave={getSave} onReady={handleReady} />

      <div className="hud top-left">
        <div className="coins" data-testid="coins" data-value={coins} aria-label={`コイン ${coins}まい`}>
          <Coin /><span>{shownCoins}</span>
        </div>
        <Gift />
      </div>

      <div className="hud top-right">
        <SessionClock left={left} warning={warning} />
        <SoundButton />
        <SettingsButton />
      </div>

      {/* 上部：進行状況（完成前は絶対に正体を明かさない） */}
      {ws.owned && (
        <div className="hud bprogress" data-testid="build-progress" data-stage={prog.stage + 1} data-pct={prog.pct}>
          <div className="bprogress-head">
            <span className="bstage-pill">{prog.stage + 1}だんかいめ</span>
            <b>{prog.isStageComplete ? stageDef.revealName : 'なにが できるかな？'}</b>
            <strong data-testid="build-pct">{prog.pct}%</strong>
          </div>
          <div className="bbar" role="progressbar" aria-valuenow={prog.pct} aria-valuemin={0} aria-valuemax={100}>
            <i style={{ width: `${prog.pct}%` }} />
          </div>
          {prog.queued > 0 && !prog.isStageComplete && (
            <span className="bqueue" data-testid="build-queue">まち {prog.queued}こ</span>
          )}
        </div>
      )}

      {/* 左下：まちへ戻る・TOPへ戻る */}
      <div className="hud bottom-left bnav">
        <button className="btn round" aria-label="まちへ もどる" data-testid="back-to-town" onClick={() => { audio.play('tap'); onBackTown(); }}>
          <MapIcon />
        </button>
        <button className="btn bback-pill" data-testid="build-to-top" onClick={() => { audio.play('tap'); onTop(); }}>
          TOP
        </button>
      </div>

      {/* 用地未購入：わかりやすい確認UI */}
      {!ws.owned && panel === 'none' && (
        <section className="panel blot-card" data-testid="build-lot-panel">
          <div className="blot-ico"><Blocks /></div>
          {!confirmLot ? (
            <>
              <h2>あたらしい こうじば！</h2>
              <p>なにが できるか おたのしみ！<br />はじめの ブロック <b>{def.freeBlocks}こ</b> つき</p>
              <button
                className={`btn bbuy-lot ${coins < def.lotPrice ? 'short' : ''} ${shake === 'lot' ? 'nope' : ''}`}
                aria-disabled={coins < def.lotPrice}
                data-testid="buy-lot-open"
                onClick={() => {
                  if (coins < def.lotPrice) { bump('lot'); audio.play('tap', 0.7, 0.5); return; }
                  audio.play('tap');
                  setConfirmLot(true);
                }}
              >
                <Coin /><span>{def.lotPrice.toLocaleString('en-US')} で かう！</span>
              </button>
            </>
          ) : (
            <>
              <h2>ここを かう？</h2>
              <p><Coin /> {def.lotPrice.toLocaleString('en-US')}まい つかうよ</p>
              <div className="blot-actions">
                <button className="btn bbuy-lot" data-testid="buy-lot-confirm" onClick={handleBuyLot}>かう！</button>
                <button className="btn bcancel" data-testid="buy-lot-cancel" onClick={() => { audio.play('tap'); setConfirmLot(false); }}>やめる</button>
              </div>
            </>
          )}
        </section>
      )}

      {/* 用地購入済み：ブロック購入バー または 完成UI */}
      {ws.owned && panel === 'none' && !prog.isStageComplete && (
        <div className="hud bbuy-bar" data-testid="build-buy-bar">
          {BUY_UNITS.map((unit) => {
            const q = quoteBlocks(def, ws, unit);
            const cant = q.count === 0 || coins < q.cost;
            if (q.count === 0) return null;
            return (
              <button
                key={unit}
                className={`btn bbuy-btn ${cant ? 'short' : ''} ${shake === `b${unit}` ? 'nope' : ''}`}
                aria-disabled={cant}
                data-testid={`buy-block-${unit}`}
                data-count={q.count}
                data-cost={q.cost}
                onClick={() => handleBuyBlocks(unit)}
              >
                <b>+{q.count}こ</b>
                <span><Coin />{q.cost}</span>
              </button>
            );
          })}
        </div>
      )}

      {ws.owned && panel === 'none' && prog.isStageComplete && (
        <div className="hud bdone-bar" data-testid="build-done-bar">
          {prog.canAdvance ? (
            <button className="btn bgrow-btn pulse" data-testid="build-advance" onClick={handleAdvance}>
              <Star on /><span>もっと おおきく する！</span>
            </button>
          ) : (
            <div className="bcomplete-pill" data-testid="build-final-complete">
              <Star on /><span>だいかんせい！</span><Star on />
            </div>
          )}
        </div>
      )}

      {panel === 'settings' && <Settings />}
      {notice && (
        <div className="notice" role="status" data-testid="notice">
          <span><Boss /></span><b>もうすこししたら<br />おやすみの じかん</b>
        </div>
      )}
    </main>
  );
}
