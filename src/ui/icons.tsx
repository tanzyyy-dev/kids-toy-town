import { MAP } from '../game/maps';
/** すべてコードで描いたアイコン */
export const Coin = () => (
  <svg viewBox="0 0 40 40" className="ico" aria-hidden><circle cx="20" cy="21.5" r="17" fill="#d98e12" /><circle cx="20" cy="19" r="17" fill="#ffcf3a" /><circle cx="20" cy="19" r="12.5" fill="#ffe27a" /><path d="M20 10.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" fill="#f2a81d" /></svg>
);
export const Speaker = ({ off }: { off: boolean }) => (
  <svg viewBox="0 0 40 40" className="ico" aria-hidden><path d="M6 15.5q0-2 2-2h6l8-6.6q2-1.4 2 1v24.2q0 2.4-2 1L14 26.5H8q-2 0-2-2z" fill="currentColor" />
    {off ? <path d="M28.5 15.5l8 9m0-9l-8 9" stroke="#f2544f" strokeWidth="4" strokeLinecap="round" /> : <path d="M28.5 15q4 5 0 10M33 11q7.5 9 0 18" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" fill="none" />}
  </svg>
);
export const Gear = () => (
  <svg viewBox="0 0 40 40" className="ico" aria-hidden><g fill="currentColor">{[0, 45, 90, 135].map((a) => <rect key={a} x="16" y="4" width="8" height="32" rx="3" transform={`rotate(${a} 20 20)`} />)}<circle cx="20" cy="20" r="11.5" /></g><circle cx="20" cy="20" r="5" fill="#fff" /></svg>
);
const STAR = 'M20 4.5l4.6 9.6 10.5 1.4-7.7 7.2 1.9 10.4L20 28l-9.3 5.1 1.9-10.4-7.7-7.2 10.5-1.4z';
export const Star = ({ on }: { on: boolean }) => <svg viewBox="0 0 40 40" className="ico" aria-hidden><path d={STAR} fill={on ? '#ffc531' : '#dfe5ee'} stroke={on ? '#e09b17' : '#c9d2df'} strokeWidth="2" strokeLinejoin="round" /></svg>;
/** 街の中の目印と、同じ形・同じ色にそろえる */
export const Help = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#ff8fb0" /><path d="M32 48C10 33 17 18 25 18q5 0 7 6 2-6 7-6c8 0 15 15-7 30z" fill="#fff" /></svg>;
export const Wrench = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#ffcf3a" /><path d="M43 15a11 11 0 0 0-14 14L16 42a5 5 0 0 0 7 7l13-13a11 11 0 0 0 14-14l-7 7-6-2-1-6z" fill="#3a4a63" /></svg>;
export const Drop = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#3f9ee8" /><path d="M32 13c9 12 13 18 13 24a13 13 0 0 1-26 0c0-6 4-12 13-24z" fill="#fff" /></svg>;
export const Paw = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#ff9a3d" /><g fill="#fff"><ellipse cx="32" cy="40" rx="10" ry="8" /><circle cx="18" cy="31" r="4.5" /><circle cx="26" cy="23" r="5" /><circle cx="38" cy="23" r="5" /><circle cx="46" cy="31" r="4.5" /></g></svg>;
export const Signal = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#5b7fd0" /><rect x="23" y="13" width="18" height="38" rx="8" fill="#fff" /><circle cx="32" cy="21" r="4.5" fill="#f2544f" /><circle cx="32" cy="32" r="4.5" fill="#ffcf3a" /><circle cx="32" cy="43" r="4.5" fill="#43c46f" /></svg>;
export const Plant = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#4fbf7a" /><g fill="#fff"><rect x="29" y="36" width="6" height="14" rx="3" /><circle cx="32" cy="25" r="10" /><circle cx="23" cy="32" r="7" /><circle cx="41" cy="32" r="7" /></g></svg>;
export const Party = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#ff7a9c" /><path d={STAR} transform="translate(10 11) scale(1.1)" fill="#ffcf3a" /></svg>;
export const Parcel = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#4a8fe0" /><rect x="17" y="21" width="30" height="24" rx="3" fill="#fff" /><path d="M29 21h6v24h-6z" fill="#ffcf3a" /><path d="M17 29h30" stroke="#4a8fe0" strokeWidth="2" /></svg>;
export const House = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#43c46f" /><path d="M14 32L32 16l18 16h-5v14q0 2-2 2H21q-2 0-2-2V32z" fill="#fff" /><path d="M32 27l8 9h-5v8h-6v-8h-5z" fill="#43c46f" /></svg>;
export const Zap = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#ff7a3c" /><path d="M35 8L16 36h13l-5 20 24-30H34z" fill="#ffe14d" stroke="#fff" strokeWidth="3" strokeLinejoin="round" /></svg>;
export const ZapBig = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><path d="M32 0l7 11 12-6-1 13 14 1-8 11 8 11-14 1 1 13-12-6-7 11-7-11-12 6 1-13-14-1 8-11-8-11 14-1-1-13 12 6z" fill="#fff" /><circle cx="32" cy="30" r="20" fill="#f0489a" /><path d="M32 14l4.8 10.6 11.5 1.2-8.6 7.7 2.5 11.3L32 39l-10.2 5.8 2.5-11.3-8.6-7.7 11.5-1.2z" fill="#ffe14d" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" /></svg>;
type Face = (p: { sleepy?: boolean }) => React.ReactElement;
/** モコドンの顔。いつも、ちょっとにこにこしている */
const Mokodon: Face = ({ sleepy = false }) => (
  <svg viewBox="0 0 64 64" className="ico" aria-hidden><path d="M32 15q-2-8-9-9 1 7 9 9zm0 0q1-9 9-10-1 8-9 10z" fill="#6fca60" /><circle cx="13" cy="22" r="5" fill="#ff9d6b" /><circle cx="51" cy="22" r="5" fill="#ff9d6b" /><ellipse cx="32" cy="36" rx="25" ry="22" fill="#38c3ab" /><ellipse cx="32" cy="46" rx="17" ry="11" fill="#ffe9a8" /><ellipse cx="13" cy="41" rx="4" ry="3" fill="#ffab9a" /><ellipse cx="51" cy="41" rx="4" ry="3" fill="#ffab9a" />
    {sleepy ? <path d="M17 32q5 5 10 0m10 0q5 5 10 0" stroke="#2e3142" strokeWidth="2.8" strokeLinecap="round" fill="none" /> : <><ellipse cx="22" cy="31" rx="6.5" ry="7.5" fill="#fff" /><ellipse cx="42" cy="31" rx="6.5" ry="7.5" fill="#fff" /><circle cx="23" cy="32" r="4" fill="#2e3142" /><circle cx="41" cy="32" r="4" fill="#2e3142" /></>}
    <path d="M25 45q7 7 14 0" stroke="#8a4b3a" strokeWidth="2.8" strokeLinecap="round" fill="none" /></svg>
);
/** タコポンの顔。船長さんの帽子と、とがったおくち */
const Takopon: Face = ({ sleepy = false }) => (
  <svg viewBox="0 0 64 64" className="ico" aria-hidden><g fill="#ff7f8e"><circle cx="10" cy="54" r="7" /><circle cx="54" cy="54" r="7" /><circle cx="24" cy="57" r="7" /><circle cx="40" cy="57" r="7" /><ellipse cx="32" cy="35" rx="24" ry="22" /></g><ellipse cx="32" cy="48" rx="14" ry="8" fill="#ffd9cf" /><ellipse cx="12" cy="42" rx="4" ry="3" fill="#ffb0a8" /><ellipse cx="52" cy="42" rx="4" ry="3" fill="#ffb0a8" />
    <path d="M20 16q-2-12 14-12t16 10l-3 5H22z" fill="#fff" /><path d="M21 15q14-5 28 0l-1 6q-13-4-26 0z" fill="#3f6fc0" /><circle cx="35" cy="12" r="3" fill="#ffcf3a" />
    {sleepy ? <path d="M17 34q5 5 10 0m10 0q5 5 10 0" stroke="#2e3142" strokeWidth="2.8" strokeLinecap="round" fill="none" /> : <><ellipse cx="22" cy="33" rx="6.5" ry="7.5" fill="#fff" /><ellipse cx="42" cy="33" rx="6.5" ry="7.5" fill="#fff" /><circle cx="23" cy="34" r="4" fill="#2e3142" /><circle cx="41" cy="34" r="4" fill="#2e3142" /></>}
    <circle cx="32" cy="47" r="5" fill="#ffb0a8" /><circle cx="32" cy="47" r="2.4" fill="#b8485a" /></svg>
);
/** ソラポッポの顔。雲みたいな飾り羽と、額のゴーグル */
const Sorapoppo: Face = ({ sleepy = false }) => (
  <svg viewBox="0 0 64 64" className="ico" aria-hidden><g fill="#fff"><circle cx="32" cy="8" r="6.5" /><circle cx="24" cy="10" r="5" /><circle cx="40" cy="10" r="5" /></g><path d="M9 56q4-9 23-9t23 9z" fill="#f2544f" /><ellipse cx="32" cy="35" rx="25" ry="23" fill="#6cc6f2" /><ellipse cx="32" cy="44" rx="17" ry="13" fill="#fff6df" /><path d="M8 24q24-12 48 0" stroke="#a9714a" strokeWidth="4" fill="none" /><g fill="#bfeaff" stroke="#ffcc33" strokeWidth="3"><circle cx="24" cy="18" r="6" /><circle cx="40" cy="18" r="6" /></g><ellipse cx="13" cy="43" rx="4" ry="3" fill="#ffb3ac" /><ellipse cx="51" cy="43" rx="4" ry="3" fill="#ffb3ac" />
    {sleepy ? <path d="M16 35q5 5 10 0m12 0q5 5 10 0" stroke="#2e3142" strokeWidth="2.8" strokeLinecap="round" fill="none" /> : <><ellipse cx="21" cy="34" rx="6.5" ry="7.5" fill="#fff" /><ellipse cx="43" cy="34" rx="6.5" ry="7.5" fill="#fff" /><circle cx="22" cy="35" r="4" fill="#2e3142" /><circle cx="42" cy="35" r="4" fill="#2e3142" /></>}
    <path d="M25 43q7-5 14 0-2 8-7 8t-7-8z" fill="#ffb52e" /><path d="M26 44q6 3 12 0" stroke="#d9861a" strokeWidth="1.8" fill="none" strokeLinecap="round" /></svg>
);
/** ヤマゴロンの顔。羽かざりの付いた、山ぼうし */
const Yamagoron: Face = ({ sleepy = false }) => (
  <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="7" cy="38" r="6" fill="#8a76c9" /><circle cx="57" cy="38" r="6" fill="#8a76c9" /><circle cx="7" cy="38" r="3" fill="#ffdcb8" /><circle cx="57" cy="38" r="3" fill="#ffdcb8" /><ellipse cx="32" cy="37" rx="25" ry="22" fill="#8a76c9" /><ellipse cx="32" cy="40" rx="20" ry="17" fill="#ffdcb8" /><ellipse cx="32" cy="48" rx="14" ry="8" fill="#ffe8cf" /><ellipse cx="14" cy="45" rx="4" ry="3" fill="#ffab9a" /><ellipse cx="50" cy="45" rx="4" ry="3" fill="#ffab9a" />
    <path d="M45 12q2-9 8-11 0 8-5 14z" fill="#ffcf3a" /><path d="M20 20Q20 4 32 4t12 16z" fill="#4fbf7a" /><path d="M20 15q12 4 24 0v5H20z" fill="#f2544f" /><rect x="11" y="19" width="42" height="5" rx="2.500" fill="#3fa873" /><circle cx="43" cy="16" r="3" fill="#fff" /><path d="M16 28h32" stroke="#7562b3" strokeWidth="3.500" strokeLinecap="round" />
    {sleepy ? <path d="M17 35q5 5 10 0m10 0q5 5 10 0" stroke="#2e3142" strokeWidth="2.8" strokeLinecap="round" fill="none" /> : <><ellipse cx="22" cy="36" rx="6" ry="7" fill="#fff" /><ellipse cx="42" cy="36" rx="6" ry="7" fill="#fff" /><circle cx="23" cy="37" r="3.800" fill="#2e3142" /><circle cx="41" cy="37" r="3.800" fill="#2e3142" /></>}
    <g fill="#a5694a"><circle cx="30" cy="44" r="1.300" /><circle cx="34" cy="44" r="1.300" /></g><path d="M25 48q7 7 14 0" stroke="#8a4b3a" strokeWidth="2.8" strokeLinecap="round" fill="none" /></svg>
);
const FACES: Record<string, Face> = { kotokoto: Mokodon, minato: Takopon, sora: Sorapoppo, yama: Yamagoron };
/** ボスの顔。何も書かなければ、いま遊んでいるマップのボス */
export const Boss = ({ sleepy, map = MAP.id }: { sleepy?: boolean; map?: string }) => { const F = FACES[map]!; return <F sleepy={sleepy} />; };
/** まわす矢印と、もとの眺めへもどる矢印 */
export const Turn = ({ left }: { left?: boolean }) => <svg viewBox="0 0 40 40" className="ico" aria-hidden><g transform={left ? 'translate(40 0) scale(-1 1)' : undefined}><path d="M8 27a13.500 13.500 0 1 1 22.500 1" stroke="#3f8fe0" strokeWidth="5.500" strokeLinecap="round" fill="none" /><path d="M36.500 23.500L31 35l-10-7z" fill="#3f8fe0" stroke="#3f8fe0" strokeWidth="2" strokeLinejoin="round" /></g></svg>;
export const Home = () => <svg viewBox="0 0 40 40" className="ico" aria-hidden><g stroke="#37a860" strokeWidth="4.500" strokeLinecap="round" fill="none"><path d="M5 13V8q0-3 3-3h5M27 5h5q3 0 3 3v5M35 27v5q0 3-3 3h-5M13 35H8q-3 0-3-3v-5" /></g><path d="M11 20.500L20 12l9 8.500h-2.500V28h-13v-7.500z" fill="#37a860" /></svg>;
export const Arrow = () => <svg viewBox="0 0 40 40" className="ico" aria-hidden><path d="M5 15h14V6l17 14-17 14v-9H5z" fill="#43c46f" /></svg>;
export const Close = () => <svg viewBox="0 0 40 40" className="ico" aria-hidden><path d="M11 11l18 18m0-18L11 29" stroke="currentColor" strokeWidth="6" strokeLinecap="round" /></svg>;
export const Check = () => <svg viewBox="0 0 40 40" className="ico" aria-hidden><circle cx="20" cy="20" r="18" fill="#4fbf7a" /><path d="M11 20.5l6 6 12-13" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" /></svg>;
export const Music = () => <svg viewBox="0 0 40 40" className="ico" aria-hidden><g fill="currentColor"><ellipse cx="12" cy="30" rx="6.5" ry="5" /><ellipse cx="29" cy="26" rx="6.5" ry="5" /><path d="M14.5 30V10q0-2 2-2.5l16-3.5q3-.6 3 2v20h-4V13l-13 3v14z" /></g></svg>;
export const Talk = () => <svg viewBox="0 0 40 40" className="ico" aria-hidden><path d="M10 5h20q7 0 7 7v9q0 7-7 7H20l-8 7v-7h-2q-7 0-7-7v-9q0-7 7-7z" fill="#38c3ab" /><circle cx="14" cy="13.5" r="2.2" fill="#fff" /><circle cx="26" cy="13.5" r="2.2" fill="#fff" /><path d="M13 19h14q-1 5-7 5t-7-5z" fill="#fff" /></svg>;
export const Horn = () => <svg viewBox="0 0 40 40" className="ico" aria-hidden><circle cx="9" cy="20" r="6.5" fill="#f2544f" /><path d="M14 17.5h6L33 9q2-1 2 1v20q0 2-2 1l-13-8.5h-6z" fill="currentColor" /></svg>;
export const Anchor = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#3fa9c9" /><g stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none"><circle cx="32" cy="18" r="4.5" /><path d="M32 23v26M23 29h18M16 37q2 12 16 12t16-12" /></g></svg>;
export const Plane = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#4a8fe0" /><path d="M32 12q4 0 4 7v7l14 8v5l-14-4v8l5 4v3l-9-2-9 2v-3l5-4v-8l-14 4v-5l14-8v-7q0-7 4-7z" fill="#fff" transform="rotate(38 32 32)" /></svg>;
export const Tower = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#2fa6a0" /><path d="M31 10h2v6h-2zM24 16h16l2 4H22z" fill="#fff" /><path d="M19 21h26l-4 12H23z" fill="#fff" /><path d="M24 24h16l-2 6H26z" fill="#2fa6a0" /><path d="M28 34h8l2 16H26zM22 48h20v4H22z" fill="#fff" /></svg>;
export const Train = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#3f8fe0" /><rect x="19" y="14" width="26" height="29" rx="7" fill="#fff" /><rect x="23" y="19" width="18" height="10" rx="3" fill="#3f8fe0" /><circle cx="25" cy="36" r="2.800" fill="#3f8fe0" /><circle cx="39" cy="36" r="2.800" fill="#3f8fe0" /><path d="M23 44l-5 8m23-8l5 8M19 49h26" stroke="#fff" strokeWidth="3.500" strokeLinecap="round" /></svg>;
export const Gondola = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#2fa98f" /><path d="M13 22l38-9M32 18v9" stroke="#fff" strokeWidth="3.500" strokeLinecap="round" /><rect x="18" y="26" width="28" height="23" rx="7" fill="#fff" /><rect x="22" y="30" width="20" height="8" rx="3" fill="#2fa98f" /></svg>;
export const Rock = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#b98558" /><path d="M17 43l4-16 11-8 12 6 4 13-5 6z" fill="#fff" stroke="#fff" strokeWidth="4" strokeLinejoin="round" /><path d="M32 22l-3 8 6 5-4 6" stroke="#b98558" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>;
export const Bag = () => <svg viewBox="0 0 64 64" className="ico" aria-hidden><circle cx="32" cy="32" r="30" fill="#fff" /><circle cx="32" cy="32" r="25" fill="#b07be0" /><path d="M25 23v-3q0-4 4-4h6q4 0 4 4v3" stroke="#fff" strokeWidth="4" fill="none" /><rect x="15" y="22" width="34" height="25" rx="5" fill="#fff" /><path d="M23 22v25M41 22v25" stroke="#b07be0" strokeWidth="3" /></svg>;
/** マップえらびへ。ひらいた地図 */
export const MapIcon = () => <svg viewBox="0 0 40 40" className="ico" aria-hidden><path d="M4 10l10-4 12 4 10-4v24l-10 4-12-4-10 4z" fill="#8fd67f" stroke="#3a4a63" strokeWidth="2.6" strokeLinejoin="round" /><path d="M26 10l10-4v24l-10 4z" fill="#7cc8ee" stroke="#3a4a63" strokeWidth="2.6" strokeLinejoin="round" /><path d="M14 6v24" stroke="#3a4a63" strokeWidth="2.6" /><path d="M20 12c-6 0-6 7 0 13 6-6 6-13 0-13z" fill="#f2544f" stroke="#fff" strokeWidth="1.8" /><circle cx="20" cy="17" r="2" fill="#fff" /></svg>;
/** ブロック建築エリアのアイコン（完成形を明かさない、カラフルな積み木） */
/** 緊急のおしらせ。点滅はさせない */
export const Siren = () => <svg viewBox="0 0 40 40" className="ico" aria-hidden><g stroke="#ffc531" strokeWidth="3.4" strokeLinecap="round"><path d="M20 2.500v4M6.500 8l3 3M33.500 8l-3 3M2.500 20h3.500M34 20h3.500" /></g><path d="M10 31V22a10 10 0 0 1 20 0v9z" fill="#ee4b3a" /><path d="M14 27v-5q0-4.500 4-6" stroke="#ffb4a8" strokeWidth="3" strokeLinecap="round" fill="none" /><rect x="6" y="29" width="28" height="8" rx="4" fill="#4a5164" /></svg>;
export const Blocks = () => (
  <svg viewBox="0 0 64 64" className="ico" aria-hidden>
    <circle cx="32" cy="32" r="30" fill="#fff" />
    <circle cx="32" cy="32" r="25" fill="#7ac6f5" />
    <rect x="14" y="34" width="18" height="14" rx="3" fill="#ff7a66" />
    <rect x="17" y="30" width="5" height="5" rx="1.5" fill="#ff7a66" />
    <rect x="24" y="30" width="5" height="5" rx="1.5" fill="#ff7a66" />
    <rect x="32" y="34" width="18" height="14" rx="3" fill="#ffcf3a" />
    <rect x="35" y="30" width="5" height="5" rx="1.5" fill="#ffcf3a" />
    <rect x="42" y="30" width="5" height="5" rx="1.5" fill="#ffcf3a" />
    <rect x="22" y="20" width="20" height="14" rx="3" fill="#4fbf7a" />
    <rect x="26" y="16" width="5" height="5" rx="1.5" fill="#4fbf7a" />
    <rect x="34" y="16" width="5" height="5" rx="1.5" fill="#4fbf7a" />
  </svg>
);
