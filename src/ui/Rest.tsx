import { useEffect, useState } from 'react';
import type { SessionStatus } from '../game/core/session';
import { useGame } from '../game/state/store';
import { Boss } from './icons';

const Frame = ({ children, label, id }: { children: React.ReactNode; label: string; id: string }) => <section className="rest" aria-label={label} data-testid={id}>{children}</section>;
/** 眠っている街。ずっと見ていたくならないように、動かさない */
function Night({ morning }: { morning: boolean }) {
  const people = ['#ffcf33', '#ff7d7d', '#5fb4ff', '#8ce09a'];
  return (
    <svg className="night" viewBox="0 0 400 220" preserveAspectRatio="xMidYMax slice" aria-hidden>
      {morning ? <circle cx="256" cy="56" r="28" fill="#ffd75e" /> : <>{[[60, 40], [110, 70], [180, 34], [240, 80], [350, 100], [30, 96]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.4" fill="#fff6cf" />)}</>}
      <path d="M0 150Q100 104 210 142T400 132V220H0z" fill={morning ? '#9adf8a' : '#5f8f8a'} /><path d="M0 176Q130 146 260 172T400 168V220H0z" fill={morning ? '#7fce74' : '#4c7a78'} />
      {[[46, '#f2856d'], [108, '#7fb6ea'], [330, '#f5c65a']].map(([x, c]) => <g key={x} transform={`translate(${x} 128)`}><rect x="-19" y="0" width="38" height="32" rx="5" fill="#fff4e0" /><path d="M-25 3L0-20 25 3z" fill={c as string} stroke={c as string} strokeWidth="5" strokeLinejoin="round" /><rect x="-7" y="10" width="14" height="13" rx="3" fill={morning ? '#bfe5f4' : '#ffd98a'} /></g>)}
      {/* おふとんで眠る、街のみんなとモコドン */}
      {people.map((c, i) => <g key={c} transform={`translate(${134 + i * 25} ${178 + (i % 2) * 6})`}><circle r="9" cy="-6" fill="#ffd9b8" /><path d="M-9-8a9 9 0 0 1 18 0z" fill="#7a4b32" />{morning ? <><circle cx="-3.4" cy="-4.5" r="1.5" fill="#43363a" /><circle cx="3.4" cy="-4.5" r="1.5" fill="#43363a" /><path d="M-2.6-1q2.6 2.4 5.2 0" stroke="#a0554a" strokeWidth="1.3" fill="none" strokeLinecap="round" /></> : <path d="M-5-4q2 2 4 0m2 0q2 2 4 0" stroke="#43363a" strokeWidth="1.5" fill="none" strokeLinecap="round" />}<rect x="-12" y="1" width="24" height="18" rx="7" fill={c} /></g>)}
      <svg x="230" y="136" width="62" height="62" viewBox="0 0 64 64"><Boss sleepy={!morning} /></svg>
    </svg>
  );
}
/** 休憩中の画面。3Dも音楽も動かさない。時間が来ても、押すまで始まらない */
export function Rest({ status, onStart }: { status: SessionStatus; onStart: () => void }) {
  const over = status.kind !== 'rest', left = status.kind === 'rest' ? status.left / status.total : 0, min = status.kind === 'rest' ? Math.ceil(status.left / 60_000) : 0;
  const len = 2 * Math.PI * 44;
  return (
    <Frame label="おやすみ" id="rest">
      <div className={`sky ${over ? 'morning' : ''}`}><Night morning={over} /></div>
      <div className="rest-card" data-state={status.kind}>
        {over
          ? <><h1>おはよう！</h1><button className="btn play" data-testid="restart" onClick={onStart}><svg viewBox="0 0 40 40" className="ico" aria-hidden><path d="M12 8q0-4 4-2l17 11q3 3 0 6L16 34q-4 2-4-2z" fill="#fff" /></svg><span>あそぶ</span></button></>
          : <>
            <svg viewBox="0 0 100 100" className="dial" role="img" aria-label={`あと ${min}ふん`}><circle cx="50" cy="50" r="44" fill="#fffdf6" stroke="#dfe5ee" strokeWidth="9" /><circle cx="50" cy="50" r="44" fill="none" stroke="#8fa6ff" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${len * (1 - left)} ${len}`} transform="rotate(-90 50 50)" /><path d="M56 30a20 20 0 1 0 12 30 17 17 0 0 1-12-30z" fill="#ffd75e" /></svg>
            <h1>まちの みんなは<br />おやすみちゅう</h1><p>また あとで あそぼうね</p>
            <strong data-testid="rest-left">あと {min}ふん</strong>
          </>}
        <small>{over ? '休憩が終わりました。コインと施設は、そのまま残っています。' : '30分遊んだので、1時間の休憩中です。画面を閉じて大丈夫です。コインと施設は、そのまま残っています。'}</small>
      </div>
    </Frame>
  );
}
/** ほかのタブで遊んでいるとき */
export function OtherTab({ onTake }: { onTake: () => void }) {
  return <Frame label="べつの がめん" id="other-tab"><div className="sky morning"><Night morning /></div><div className="rest-card"><h1>べつの がめんで<br />あそんでいるよ</h1><button className="btn play" data-testid="take" onClick={onTake}><span>ここで あそぶ</span></button></div></Frame>;
}
/** 1秒ごとに、いまの状態を見る */
export function useSession(): SessionStatus {
  const session = useGame((s) => s.session);
  const save = useGame((s) => s.save.session);
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(id); }, []);
  void save;
  return session();
}
