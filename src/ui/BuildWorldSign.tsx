import { useEffect, useRef } from 'react';
import { blocksUpToStage, stageProgress, workSaveOf } from '../game/build/logic';
import type { BuildWorkDef } from '../game/build/types';
import { useGame } from '../game/state/store';
import { toUi } from '../app/viewport';
import { projectPoint } from '../game/world/Stage';
import { Blocks, Star } from './icons';

/**
 * 建築現場に紐づいたワールド内の進捗サイン（＋ / 39% / 100% / ★）と、
 * 建築現場が画面外にあるときだけ端にそっと出る方向案内。
 * 毎フレームの座標更新は DOM 直接操作で行い、React の再描画を起こさない。
 */
export function BuildWorldSign({
  def,
  hidden,
  onTapSign,
  onTapEdge,
}: {
  def: BuildWorkDef;
  hidden: boolean;
  onTapSign: () => void;
  onTapEdge: () => void;
}) {
  const ws = useGame((s) => s.save.builds.works[def.id]) ?? workSaveOf(useGame.getState().save, def.id);
  const prog = stageProgress(def, ws);
  const signRef = useRef<HTMLButtonElement>(null);
  const edgeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let raf = 0;
    const [ox, oz] = def.site.offset;
    // サインは、いまの段階でできあがる作品のてっぺんより上に出す。作品をかくさない
    const anchorY = !ws.owned ? 1.8 : 1 + Math.max(...blocksUpToStage(def, ws.stage).map((b) => b.pos[1] + b.scale[1]));

    let lastKey = '';
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const sign = signRef.current;
      const edge = edgeRef.current;
      if (!sign || !edge) return;
      if (hidden) {
        if (lastKey !== 'hidden') {
          sign.style.opacity = '0';
          sign.style.pointerEvents = 'none';
          edge.style.opacity = '0';
          edge.style.pointerEvents = 'none';
          lastKey = 'hidden';
        }
        return;
      }
      // 見えているかどうかは土地のまんなかで決める。背の高い作品でも、現場が見えているのに「あっち」と出さない
      const a = projectPoint(ox, 1, oz), b = projectPoint(ox, anchorY, oz);
      if (!a || !b) return;
      const p = toUi(a), top = toUi(b);

      const onScreen = p.x >= 56 && p.x <= p.w - 56 && p.y >= 76 && p.y <= p.h - 90;
      if (onScreen) {
        const rx = Math.round(top.x), ry = Math.round(Math.max(132, top.y));
        const key = `s:${rx}:${ry}`;
        if (key !== lastKey) {
          sign.style.transform = `translate(${rx}px, ${ry}px) translate(-50%, -100%)`;
          sign.style.opacity = '1';
          sign.style.pointerEvents = 'auto';
          edge.style.opacity = '0';
          edge.style.pointerEvents = 'none';
          lastKey = key;
        }
      } else {
        const ey = Math.round(Math.max(108, Math.min(p.h - 118, p.y)));
        // 右のまんなかには、カメラのボタンがある
        const ex = Math.round(Math.max(46, Math.min(p.w - (Math.abs(ey - p.h / 2) < 118 ? 116 : 46), p.x)));
        // 画面のまんなかから見た向き
        const dx = p.x / p.w - 0.5;
        const dy = p.y / p.h - 0.5;
        const arrow = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? '→' : '←') : (dy > 0 ? '↓' : '↑');
        const key = `e:${ex}:${ey}:${arrow}`;
        if (key !== lastKey) {
          sign.style.opacity = '0';
          sign.style.pointerEvents = 'none';
          edge.dataset.dir = arrow;
          const arrowEl = edge.querySelector('.bedge-arrow');
          if (arrowEl) arrowEl.textContent = arrow;
          edge.style.left = `${ex}px`;
          edge.style.top = `${ey}px`;
          edge.style.opacity = '1';
          edge.style.pointerEvents = 'auto';
          lastKey = key;
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [def, ws.owned, ws.stage, hidden]);

  const label = !ws.owned ? '＋' : prog.isFinalComplete ? '' : prog.isStageComplete ? 'できたよ！' : `${prog.pct}%`;
  const state = !ws.owned ? 'unowned' : prog.isFinalComplete ? 'done' : prog.isStageComplete ? 'ready' : 'building';

  return (
    <>
      <button
        ref={signRef}
        type="button"
        className="bsign"
        data-testid="build-world-sign"
        data-state={state}
        aria-label={!ws.owned ? 'となりの とちを みる' : prog.isFinalComplete ? 'かんせい' : `けんちく ${prog.pct}%`}
        style={{ opacity: 0, pointerEvents: 'none' }}
        onClick={onTapSign}
      >
        <i>{prog.isFinalComplete ? <Star on /> : <Blocks />}</i>
        {label && <span>{label}</span>}
      </button>

      <button
        ref={edgeRef}
        type="button"
        className="bedge-hint"
        data-testid="build-edge-hint"
        aria-label="となりの けんちくへ いく"
        style={{ opacity: 0, pointerEvents: 'none' }}
        onClick={onTapEdge}
      >
        <i><Blocks /></i>
        <span>{!ws.owned ? '＋' : prog.isFinalComplete ? '★' : `${prog.pct}%`}</span>
        <b className="bedge-arrow" aria-hidden>→</b>
      </button>
    </>
  );
}
