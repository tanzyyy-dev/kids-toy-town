import { useState } from 'react';
import { audio, voice } from '../audio/engine';
import { canExtend } from '../game/core/session';
import { clock } from '../game/core/clock';
import { useGame } from '../game/state/store';
import { Rng } from '../utils/math';

const rng = new Rng();
/** 子どもが偶然通りぬけないための、かけ算。答えは、かならず2けたになる */
const ask = () => ({ a: rng.pick([6, 7, 8, 9]), b: rng.pick([3, 4, 6, 7, 8, 9]) });

/**
 * 休憩の画面のすみに置く、おとな用の入り口。1回の休憩につき1回だけ、遊びを30分のばせる。
 * 使ったあとの休憩では、何も出さない。子どもに「のばせるかも」と期待させないため。
 */
export function Extend() {
  const session = useGame((s) => s.save.session);
  const [step, setStep] = useState<'closed' | 'menu' | 'quiz'>('closed'), [q, setQ] = useState(ask), [typed, setTyped] = useState(''), [miss, setMiss] = useState(0);
  if (!canExtend(session, clock.now())) return null;
  const close = () => { setStep('closed'); setTyped(''); };
  const press = (n: string) => {
    const now = typed + n;
    if (now.length < 2) { setTyped(now); return; }
    if (Number(now) !== q.a * q.b) { setTyped(''); setQ(ask()); setMiss((m) => m + 1); return; }
    close();
    voice.clear();
    if (useGame.getState().extend()) audio.play('powerup', 1, 0.6);
  };
  if (step === 'closed') return <button className="adult" data-testid="adult" onClick={() => setStep('menu')}>おうちの かたへ</button>;
  return (
    <section className="adult-card" role="dialog" aria-label="おうちの かたへ" data-testid="adult-card">
      {step === 'menu' ? (
        <>
          <p>今回だけ、あと30分続けて遊べます。<br />そのあとは、また1時間の休憩です。</p>
          <div className="adult-row"><button className="btn adult-no" onClick={close}>とじる</button><button className="btn adult-yes" data-testid="extend" onClick={() => { setQ(ask()); setStep('quiz'); }}>あと30分あそぶ</button></div>
        </>
      ) : (
        <>
          <p key={miss} className={miss ? 'nope' : ''} data-testid="quiz" data-a={q.a} data-b={q.b}><b>{q.a} × {q.b} =</b> <output>{typed || '　'}</output></p>
          <div className="keys">{[...'1234567890'].map((n) => <button key={n} className="btn" data-testid={`key-${n}`} onClick={() => press(n)}>{n}</button>)}</div>
          <button className="adult-back" onClick={close}>やめる</button>
        </>
      )}
    </section>
  );
}
