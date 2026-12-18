/** マップ選択で使う、マップごとの絵と色。3Dの模型の絵ができるまで（できないときも）、これを見せる */
export interface MapArt { color: string; dark: string; sky: string; Scene: () => React.ReactElement; Ride: () => React.ReactElement }

const House = ({ x, y, c, s = 1 }: { x: number; y: number; c: string; s?: number }) => <g transform={`translate(${x} ${y}) scale(${s})`}><rect x="-20" y="-26" width="40" height="30" rx="4" fill="#fff6e2" /><path d="M-25-24L0-46l25 22z" fill={c} stroke={c} strokeWidth="5" strokeLinejoin="round" /><rect x="-13" y="-17" width="11" height="11" rx="2" fill="#a9def5" /><rect x="3" y="-16" width="11" height="20" rx="3" fill="#4d9de0" /></g>;
const FireEngine = () => <g><rect x="-44" y="-30" width="88" height="26" rx="7" fill="#f2544f" /><path d="M18-30v-13q0-5 5-5h11q10 0 10 12v10z" fill="#f2544f" /><path d="M25-31v-10h9q5 0 6 10z" fill="#d9f2fb" /><rect x="-42" y="-40" width="56" height="6" rx="3" fill="#fff" /><path d="M-34-40v6m12-6v6m12-6v6m12-6v6" stroke="#c5ccd8" strokeWidth="2.5" /><rect x="-44" y="-17" width="88" height="5" fill="#fff" /><circle cx="28" cy="-51" r="4.5" fill="#4dabf7" /><circle cx="43" cy="-12" r="4" fill="#ffe066" />{[-25, 25].map((x) => <g key={x}><circle cx={x} cy="-3" r="10" fill="#3b4152" /><circle cx={x} cy="-3" r="4.2" fill="#fff" /></g>)}</g>;
const CargoShip = () => <g><path d="M-52-16H56q-3 20-17 20H-38q-11 0-14-20z" fill="#e8604f" /><path d="M-52-16H56l-1 5H-51z" fill="#fff" />{['#4dabf7', '#ffc93c', '#5ec98c'].map((c, i) => <rect key={c} x={-18 + i * 21} y="-30" width="19" height="13" rx="2" fill={c} />)}<rect x="-8" y="-44" width="19" height="13" rx="2" fill="#b197fc" /><rect x="-46" y="-48" width="24" height="32" rx="4" fill="#fff" /><path d="M-42-40h16M-42-31h16" stroke="#4b6c8c" strokeWidth="5" /><rect x="-40" y="-60" width="11" height="13" rx="2" fill="#f2544f" /></g>;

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
};
export const mapArt = (id: string): MapArt => art[id]!;
