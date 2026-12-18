import { useEffect, useState } from 'react';
import { audio } from '../audio/engine';
import { facilityDef } from '../game/maps';
import { useGame } from '../game/state/store';
import { mapOf } from '../persistence/save';
import { Arrow, Close, Coin, House, Star } from './icons';
import { facilityThumbs } from './thumbs';

/** 施設を建てる・強くする。左がいま、右がつぎ。新しく来る車も見せる */
export default function FacilityPanel({ onBuy }: { onBuy: (id: string) => boolean }) {
  const id = useGame((s) => s.facility)!, coins = useGame((s) => s.save.coins), level = useGame((s) => mapOf(s.save).facilities[id] ?? 0);
  const def = facilityDef(id), next = def.levels[level];
  const [pic, setPic] = useState<ReturnType<typeof facilityThumbs> | null>(null);
  const [nope, setNope] = useState(0);
  useEffect(() => { const t = setTimeout(() => setPic(facilityThumbs(id, level)), 30); return () => clearTimeout(t); }, [id, level]);
  if (!next) return null;
  const enough = coins >= next.price;
  const buy = () => { if (!enough || !onBuy(id)) { audio.play('tap', 0.7); setNope((n) => n + 1); } };
  return (
    <section className="panel facility" role="dialog" aria-label={def.name} data-testid="facility">
      <button className="btn round close" aria-label="とじる" data-testid="close-facility" onClick={() => { audio.play('tap'); useGame.getState().setPanel('none'); }}><Close /></button>
      <div className="compare" aria-hidden>
        <figure className="now">{pic?.now && <img src={pic.now} alt="" draggable={false} />}<Stars n={level} /></figure>
        <span className="arrow"><Arrow /></span>
        <figure className="next">{pic?.next && <img src={pic.next} alt="" draggable={false} />}<Stars n={level + 1} /></figure>
      </div>
      <div className="deal">
        <div className="unit"><span className="pic">{pic?.unit && <img src={pic.unit} alt="" draggable={false} />}<i>+</i></span><h2>{next.name}</h2><small>{next.arrival}</small></div>
        <button key={nope} className={`btn buy ${enough ? '' : 'short'} ${nope ? 'nope' : ''}`} data-testid="buy" aria-disabled={!enough} onClick={buy}>
          <span className="buy-ico"><House /></span><span className="price"><Coin /><b>{next.price}</b></span><span>{enough ? (level ? 'つよくする' : 'たてる') : `あと ${next.price - coins}`}</span>
        </button>
      </div>
    </section>
  );
}
const Stars = ({ n }: { n: number }) => <span className="stars">{[1, 2, 3].map((i) => <Star key={i} on={i <= n} />)}</span>;
