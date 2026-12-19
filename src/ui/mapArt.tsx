/** マップ選択で使う、マップごとの絵と色。3Dの模型の絵ができるまで（できないときも）、これを見せる */
export interface MapArt { color: string; dark: string; sky: string; Scene: () => React.ReactElement; Ride: () => React.ReactElement }

const House = ({ x, y, c, s = 1 }: { x: number; y: number; c: string; s?: number }) => <g transform={`translate(${x} ${y}) scale(${s})`}><rect x="-20" y="-26" width="40" height="30" rx="4" fill="#fff6e2" /><path d="M-25-24L0-46l25 22z" fill={c} stroke={c} strokeWidth="5" strokeLinejoin="round" /><rect x="-13" y="-17" width="11" height="11" rx="2" fill="#a9def5" /><rect x="3" y="-16" width="11" height="20" rx="3" fill="#4d9de0" /></g>;
const FireEngine = () => <g><rect x="-44" y="-30" width="88" height="26" rx="7" fill="#f2544f" /><path d="M18-30v-13q0-5 5-5h11q10 0 10 12v10z" fill="#f2544f" /><path d="M25-31v-10h9q5 0 6 10z" fill="#d9f2fb" /><rect x="-42" y="-40" width="56" height="6" rx="3" fill="#fff" /><path d="M-34-40v6m12-6v6m12-6v6m12-6v6" stroke="#c5ccd8" strokeWidth="2.5" /><rect x="-44" y="-17" width="88" height="5" fill="#fff" /><circle cx="28" cy="-51" r="4.5" fill="#4dabf7" /><circle cx="43" cy="-12" r="4" fill="#ffe066" />{[-25, 25].map((x) => <g key={x}><circle cx={x} cy="-3" r="10" fill="#3b4152" /><circle cx={x} cy="-3" r="4.2" fill="#fff" /></g>)}</g>;
const CargoShip = () => <g><path d="M-52-16H56q-3 20-17 20H-38q-11 0-14-20z" fill="#e8604f" /><path d="M-52-16H56l-1 5H-51z" fill="#fff" />{['#4dabf7', '#ffc93c', '#5ec98c'].map((c, i) => <rect key={c} x={-18 + i * 21} y="-30" width="19" height="13" rx="2" fill={c} />)}<rect x="-8" y="-44" width="19" height="13" rx="2" fill="#b197fc" /><rect x="-46" y="-48" width="24" height="32" rx="4" fill="#fff" /><path d="M-42-40h16M-42-31h16" stroke="#4b6c8c" strokeWidth="5" /><rect x="-40" y="-60" width="11" height="13" rx="2" fill="#f2544f" /></g>;

const Plane = () => <g><path d="M-46-34L-58-62h14l16 24z" fill="#4dabf7" /><path d="M-50-38Q-50-44-40-44H34Q56-42 58-28 56-14 34-14H-18Q-44-16-50-38z" fill="#fff" /><path d="M-44-26H58q-3 12-24 12H-18q-18-1-26-12z" fill="#4dabf7" /><path d="M34-40q14 2 18 10H36q-4 0-4-4v-3q0-3 2-3z" fill="#4b6c8c" />{[-26, -13, 0, 13].map((x) => <rect key={x} x={x} y="-37" width="7" height="8" rx="2.5" fill="#4b6c8c" />)}<path d="M8-24L-18 2h14L28-24z" fill="#d9e4f0" /><rect x="0" y="-12" width="22" height="10" rx="5" fill="#ff8a5c" /><path d="M44-21q5 4 9-1" stroke="#4a5164" strokeWidth="2.5" fill="none" strokeLinecap="round" /></g>;
const Engine = () => <g><rect x="-56" y="-42" width="46" height="34" rx="7" fill="#ffe2a3" /><rect x="-56" y="-18" width="46" height="10" rx="3" fill="#ef5f52" /><path d="M-58-42h50l-4-7h-42z" fill="#ef5f52" /><rect x="-50" y="-36" width="14" height="13" rx="3" fill="#4b6c8c" /><rect x="-31" y="-36" width="14" height="13" rx="3" fill="#4b6c8c" /><rect x="-2" y="-30" width="58" height="22" rx="6" fill="#d9483f" /><rect x="14" y="-36" width="42" height="24" rx="11" fill="#ef5f52" /><rect x="-2" y="-50" width="24" height="36" rx="5" fill="#d9483f" /><rect x="3" y="-44" width="14" height="13" rx="3" fill="#a9def5" /><rect x="-5" y="-55" width="30" height="7" rx="3" fill="#ffcf3a" /><path d="M40-36v-13h-3v-5h14v5h-3v13z" fill="#4a5164" /><circle cx="56" cy="-24" r="4.500" fill="#ffe066" /><path d="M-10-10h10" stroke="#4a5164" strokeWidth="5" />{[-45, -21, 8, 26, 44].map((x) => <g key={x}><circle cx={x} cy="-4" r="8" fill="#3b4152" /><circle cx={x} cy="-4" r="3.500" fill="#ffcf3a" /></g>)}</g>;

const art: Record<string, MapArt> = {
  kotokoto: {
    color: '#ff8a65', dark: '#d9603d', sky: '#cdeefb', Ride: () => <svg viewBox="-52 -60 104 72" className="ride" aria-hidden><FireEngine /></svg>,
    Scene: () => (
      <svg viewBox="0 0 320 220" aria-hidden><circle cx="268" cy="42" r="20" fill="#ffd75e" /><g fill="#fff"><ellipse cx="74" cy="42" rx="30" ry="11" /><ellipse cx="92" cy="34" rx="19" ry="11" /></g><path d="M0 130Q80 86 168 122T320 104V220H0z" fill="#a5dc8c" /><path d="M0 150Q120 126 320 146V220H0z" fill="#7fc763" />
        <House x={58} y={148} c="#f0655a" /><House x={122} y={142} c="#3f8fd6" s={0.95} /><House x={264} y={146} c="#8e7cc3" /><g><rect x="187" y="116" width="8" height="30" rx="3" fill="#a9714a" /><circle cx="191" cy="104" r="20" fill="#52b45a" /></g><path d="M0 172H320V204H0z" fill="#76819a" /><path d="M10 188h26m22 0h26m22 0h26m22 0h26m22 0h26m22 0h26m22 0h20" stroke="#fff" strokeWidth="4" /><g transform="translate(160 188)"><FireEngine /></g></svg>
    ),
  },
  minato: {
    color: '#4aa8dc', dark: '#2b7fb2', sky: '#d3f1fc', Ride: () => <svg viewBox="-56 -64 116 76" className="ride" aria-hidden><CargoShip /></svg>,
    Scene: () => (
      <svg viewBox="0 0 320 220" aria-hidden><circle cx="46" cy="42" r="18" fill="#ffd75e" /><path d="M110 46q8-9 16 0 8-9 16 0M196 30q7-8 14 0 7-8 14 0" stroke="#7b8fa8" strokeWidth="3.5" fill="none" strokeLinecap="round" /><path d="M0 116H320V220H0z" fill="#5cc4ea" /><path d="M0 104H150V134H0z" fill="#d5d9e0" /><House x={34} y={112} c="#3fae8c" s={0.8} />
        <g stroke="#ff6f59" strokeWidth="7" strokeLinecap="round" fill="none"><path d="M84 130V64M118 130V64M74 64H176M101 64V44" /><path d="M101 44L170 62M101 44L78 62" strokeWidth="2.5" stroke="#4a5164" /></g><path d="M158 64v18" stroke="#4a5164" strokeWidth="2.5" /><rect x="146" y="82" width="25" height="14" rx="2" fill="#ffc93c" />
        <g transform="translate(268 134)"><path d="M-17 8l5-74H12L17 8z" fill="#fff" /><path d="M-14.500-28l1.300-20H13.200L14.500-28zM-17 8l1.300-18H15.700L17 8z" fill="#f2544f" /><rect x="-9" y="-82" width="18" height="17" rx="3" fill="#ffe27a" /><path d="M-13-81L0-94l13 13z" fill="#f2544f" stroke="#f2544f" strokeWidth="4" strokeLinejoin="round" /><ellipse cy="10" rx="30" ry="8" fill="#c3cad6" /></g>
        <g transform="translate(142 182) scale(1.15)"><CargoShip /></g><path d="M0 194q16-10 32 0t32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0 32 0V220H0z" fill="#3fb0de" /></svg>
    ),
  },
  sora: {
    color: '#7a8cf0', dark: '#5566c9', sky: '#cfe6ff', Ride: () => <svg viewBox="-62 -66 124 74" className="ride" aria-hidden><Plane /></svg>,
    Scene: () => (
      <svg viewBox="0 0 320 220" aria-hidden><circle cx="284" cy="36" r="18" fill="#ffd75e" /><g fill="#fff"><ellipse cx="52" cy="58" rx="30" ry="11" /><ellipse cx="68" cy="50" rx="19" ry="11" /><ellipse cx="222" cy="30" rx="26" ry="9" /></g><path d="M0 138Q120 112 320 134V220H0z" fill="#7fc763" /><path d="M0 178H320V208H0z" fill="#5f6a82" /><path d="M10 193h28m20 0h28m20 0h28m20 0h28m20 0h28m20 0h28m20 0h28" stroke="#fff" strokeWidth="4" />
        <g transform="translate(58 152)"><path d="M-10 0l3-58H7L10 0z" fill="#fff" /><path d="M-9-18h18l1 10H-10z" fill="#ff8a5c" /><path d="M-20-78H20l-5 20H-15z" fill="#a9def5" /><path d="M-23-84H23l-3 8H-20z" fill="#ff8a5c" /><circle cy="-91" r="4" fill="#f2544f" /></g>
        <g transform="translate(224 152)"><rect x="-62" y="-36" width="124" height="38" rx="5" fill="#f5f8fc" /><path d="M-68-34Q0-64 68-34z" fill="#3f9ee8" /><rect x="-54" y="-28" width="108" height="13" rx="3" fill="#a9def5" /><rect x="-12" y="-12" width="24" height="14" rx="2" fill="#4b6c8c" /></g><g transform="translate(140 108) rotate(-13) scale(1.12)"><Plane /></g>{[20, 80, 140, 200, 260, 310].map((x) => <circle key={x} cx={x} cy="173" r="3" fill="#fff3b8" />)}</svg>
    ),
  },
  yama: {
    color: '#4fae7b', dark: '#33855a', sky: '#d6f0ee', Ride: () => <svg viewBox="-62 -66 126 74" className="ride" aria-hidden><Engine /></svg>,
    Scene: () => (
      <svg viewBox="0 0 320 220" aria-hidden><circle cx="282" cy="36" r="18" fill="#ffd75e" /><path d="M-10 162L92 22q8-9 16 0l106 140z" fill="#b99c8c" /><path d="M64 60L92 22q8-9 16 0l29 38-14 10-12-9-12 13-13-12-10 8z" fill="#fff" /><path d="M0 150Q60 118 120 146T320 128V220H0z" fill="#7fc763" /><path d="M94 30L306 92" stroke="#5b6478" strokeWidth="3" /><path d="M292 88h14v66h-14z" fill="#fff" /><path d="M284 92l15-16 15 16z" fill="#f2544f" />
        <g transform="translate(206 63)"><path d="M0 0v13" stroke="#5b6478" strokeWidth="4" /><rect x="-17" y="12" width="34" height="27" rx="8" fill="#ffc02e" /><rect x="-12" y="17" width="24" height="10" rx="3" fill="#4b6c8c" /></g><path d="M86 152q0-25 24-25t24 25z" fill="#b9b3c4" /><path d="M94 152q0-17 16-17t16 17z" fill="#4a4660" />
        <path d="M0 190H320V220H0z" fill="#5cc4ea" /><path d="M0 172H320V182H0z" fill="#f2604f" /><path d="M20 182v24m70-24v24m70-24v24m70-24v24m70-24v24" stroke="#f2604f" strokeWidth="8" /><path d="M20 206q35-34 70 0 35-34 70 0 35-34 70 0 35-34 70 0" stroke="#f2604f" strokeWidth="5" fill="none" /><g transform="translate(170 172) scale(1.15)"><Engine /></g>{[[34, 150], [58, 158], [262, 158]].map(([x, y]) => <path key={x} d={`M${x} ${y! - 40}l15 36h-30z`} fill="#3fa873" />)}</svg>
    ),
  },
};
export const mapArt = (id: string): MapArt => art[id]!;
