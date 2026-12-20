import { useEffect, useRef, useState } from 'react';
import { audio, voice } from '../audio/engine';
import { useGame } from '../game/state/store';
import { Close, Horn, Music, Talk } from './icons';

const HOLD_MS = 3000;
/** まちがえて消さないように、3秒間おし続けたときだけ実行する */
function HoldToReset() {
  const [holding, setHolding] = useState(false);
  const timer = useRef(0);
  const stop = () => { clearTimeout(timer.current); setHolding(false); };
  const start = () => {
    stop();
    setHolding(true);
    timer.current = window.setTimeout(() => { useGame.getState().reset(); location.reload(); }, HOLD_MS);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button className={`hold ${holding ? 'on' : ''}`} data-testid="reset" onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) start(); }} onKeyUp={stop} onBlur={stop}>
      <i /><span>さいしょから（3びょう ながおし）</span>
    </button>
  );
}

export function Settings() {
  const sound = useGame((s) => s.save.sound);
  const { setSound, setPanel } = useGame.getState();
  return (
    <section className="panel settings" role="dialog" aria-label="せってい" data-testid="settings-panel">
      <button className="btn round close" aria-label="とじる" onClick={() => { audio.play('tap'); setPanel('none'); }}><Close /></button>
      <label className="slider"><Music /><span>おんがく</span><input type="range" min="0" max="1" step="0.1" value={sound.bgm} data-testid="bgm" onChange={(e) => setSound({ bgm: Number(e.target.value), muted: false })} /></label>
      <label className="slider"><Horn /><span>おと</span><input type="range" min="0" max="1" step="0.1" value={sound.se} data-testid="se" onChange={(e) => setSound({ se: Number(e.target.value), muted: false })} onPointerUp={() => audio.play('horn')} /></label>
      <label className="slider"><Talk /><span>こえ</span><input type="range" min="0" max="1" step="0.1" value={sound.voice} data-testid="voice" onChange={(e) => setSound({ voice: Number(e.target.value), muted: false })} onPointerUp={() => voice.say('common/yatta', { any: true })} /></label>
      <details>
        <summary>おうちの かたへ</summary>
        <p>こわれた街や港を、街の人と、働く車や船で直していく遊びです。「ことことタウン」「みなとタウン」「そらタウン」「やまタウン」は、どれから遊んでもかまいません。途中で移っても、それぞれの続きから遊べます。困っている人や、こわれた物を押すと、だれかが助けに行きます。連打や早押しは必要ありません。4つのマップすべてで怪獣を追い返すと、となりの土地にブロックで大きな作品を作れるようになります。</p>
        <p>1回に遊べるのは30分です。どのマップで遊んでも、時間は合わせて30分です。後半は時計がボスの顔に変わり、30分たつと、1時間のお休みに入ります。お休みの後も、コインと施設は残ります。もう少し遊ばせたいときは、お休みの画面のいちばん下にある、小さなボタンから、1回だけ30分のばせます。</p>
        <p>広告・課金・通信によるデータ収集はありません。記録はこの端末の中だけに保存されます。コインは1日1回、自動でもらえます。</p>
        <p>音楽は ACE Music v1 Flash、効果音は Stable Audio 3、声は Irodori-TTS v5 で生成しました。声は実在の人のものではありません。「こえ」を左のはしまで動かすと、声だけを止められます。</p>
        <HoldToReset />
      </details>
    </section>
  );
}
