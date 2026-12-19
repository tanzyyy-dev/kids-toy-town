import { useRef, useState } from 'react';
import { audio, voice } from '../audio/engine';
import { quoteBlocks, stageProgress, workSaveOf } from '../game/build/logic';
import type { BuildWorkDef } from '../game/build/types';
import { useGame } from '../game/state/store';
import { Blocks, Close, Coin, Star } from './icons';

const BUY_UNITS = [1, 5, 10] as const;

/**
 * 既存タウンの上に重ねて開く、コンパクトな建築パネル。
 * パネルを閉じても、同じワールド内の建築シミュレーションは進み続ける。
 */
export function BuildPanel({
  def,
  onClose,
  onLotBought,
}: {
  def: BuildWorkDef;
  onClose: () => void;
  onLotBought: () => void;
}) {
  const coins = useGame((s) => s.save.coins);
  const ws = useGame((s) => s.save.builds.works[def.id]) ?? workSaveOf(useGame.getState().save, def.id);
  const [confirmLot, setConfirmLot] = useState(false);
  const [shake, setShake] = useState<string | null>(null);
  const buyingRef = useRef(false);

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
    voice.say('common/build-open');
    setConfirmLot(false);
    onLotBought();
  };

  const handleBuyBlocks = (requested: number) => {
    if (buyingRef.current) return;
    buyingRef.current = true;
    const r = useGame.getState().buyBuildBlocks(def.id, requested);
    buyingRef.current = false;
    if (!r.ok) { bump(`b${requested}`); audio.play('tap', 0.7, 0.5); return; }
    audio.play('blockbuy', 1, 0.75);
  };

  const handleAdvance = () => {
    if (useGame.getState().advanceBuildStage(def.id)) {
      audio.play('powerup', 1.1, 0.7);
      voice.say('common/build-buy');
    }
  };

  const prog = stageProgress(def, ws);
  const stageDef = def.stages[prog.stage]!;

  if (!ws.owned) {
    return (
      <section className="panel blot-card" data-testid="build-lot-panel">
        <button className="btn round close" aria-label="とじる" onClick={() => { audio.play('tap'); onClose(); }}><Close /></button>
        <div className="blot-ico"><Blocks /></div>
        {!confirmLot ? (
          <>
            <h2>となりに とちを つなげよう！</h2>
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
    );
  }

  return (
    <div className="bpanel-wrap" data-testid="build-panel">
      {/* 上部：進行バー（完成前は作品の正体を明かさない） */}
      <div className="hud bprogress" data-testid="build-progress" data-stage={prog.stage + 1} data-pct={prog.pct}>
        <button className="btn round bpanel-close" aria-label="とじる" data-testid="build-panel-close" onClick={() => { audio.play('tap'); onClose(); }}><Close /></button>
        <div className="bprogress-head">
          <span className="bstage-pill">{prog.stage + 1}だんかいめ</span>
          <b>{prog.isStageComplete ? stageDef.revealName : 'なにが できるかな？'}</b>
          <strong data-testid="build-pct">{prog.pct}%</strong>
        </div>
        <div className="bbar" role="progressbar" aria-valuenow={prog.pct} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${prog.pct}%` }} />
        </div>
        {prog.queued > 0 && !prog.isStageComplete && (
          <span className="bqueue" data-testid="build-queue">これから つむ ブロック {prog.queued}こ</span>
        )}
      </div>

      {/* 下部：購入ボタン または 完成操作 */}
      {!prog.isStageComplete ? (
        <div className="hud bbuy-bar bpanel-buy" data-testid="build-buy-bar">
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
      ) : (
        <div className="hud bdone-bar bpanel-done" data-testid="build-done-bar">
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
    </div>
  );
}
