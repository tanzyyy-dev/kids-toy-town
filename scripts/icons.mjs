// アプリのアイコンを、1つの絵から全サイズ書き出す。使い方：npm run icons
// 絵を変えたら、index.html と manifest.webmanifest の ?v= を1つ上げる（端末に残った古い絵を読み直させるため）
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const OUT = new URL('../public/', import.meta.url);

/** 丸みのある積み木。正面・上・右の3面。x は正面の左はし、y は底 */
const block = (x, y, s, [front, top, side]) => {
  const d = s * 0.26;
  return `<g stroke-width="7" stroke-linejoin="round"><path d="M${x + s} ${y}l${d} ${-d}v${-s}l${-d} ${d}z" fill="${side}" stroke="${side}"/><path d="M${x} ${y - s}l${d} ${-d}h${s}l${-d} ${d}z" fill="${top}" stroke="${top}"/><path d="M${x} ${y}v${-s}h${s}v${s}z" fill="${front}" stroke="${front}"/></g>`;
};
const BLUE = ['#3f9ee8', '#7cc4f7', '#2b7cc0'], PINK = ['#ff7fa8', '#ffb0c8', '#dc5c86'], PURPLE = ['#9a78e0', '#c2a9f2', '#7855c0'];

/** 小さな丸い世界に、家と木と、積みかけの積み木。中心 (256, 330)、半径 128 */
const world = `
  <ellipse cx="256" cy="462" rx="92" ry="9" fill="#c98a1c" opacity=".28"/>
  <g transform="rotate(-41 256 330)">${block(192, 214, 50, PURPLE)}${block(252, 214, 50, BLUE)}<g transform="rotate(16 252 130)">${block(228, 142, 48, PINK)}</g></g>
  <g transform="rotate(38 256 330)"><rect x="247" y="168" width="18" height="46" rx="6" fill="#9a6236"/><circle cx="256" cy="146" r="40" fill="#2f9e58"/><circle cx="245" cy="135" r="17" fill="#5cc47c"/></g>
  <circle cx="256" cy="330" r="128" fill="#58c069"/>
  <clipPath id="w"><circle cx="256" cy="330" r="128"/></clipPath>
  <g clip-path="url(#w)">
    <path d="M120 372q44-40 84-12t70 4 62-34 70 14v130H120z" fill="#3fa9e0"/>
    <path d="M120 372q44-40 84-12t70 4 62-34 70 14" fill="none" stroke="#fff1c4" stroke-width="11"/>
    <path d="M150 300a112 112 0 0 1 66-76" fill="none" stroke="#a5e6a4" stroke-width="13" stroke-linecap="round"/>
    <circle cx="226" cy="300" r="172" fill="none" stroke="#17506b" stroke-width="46" opacity=".13"/>
  </g>
  <g>
    <rect x="207" y="136" width="98" height="82" rx="9" fill="#fff8e8"/><path d="M283 136h13q9 0 9 9v64q0 9-9 9h-13z" fill="#ecdcbd"/>
    <path d="M192 138L256 80l64 58z" fill="#f2544f" stroke="#f2544f" stroke-width="18" stroke-linejoin="round"/>
    <path d="M196 133L256 79" stroke="#ff8d84" stroke-width="9" stroke-linecap="round"/>
    <path d="M238 218v-35q0-18 18-18t18 18v35z" fill="#3b6fb5"/>
  </g>`;
/** scale は中心からの大きさ。maskable は、まるく切り抜かれても欠けないように小さめにする（安全な範囲は半径 204.8） */
const svg = ({ scale = 1, radius = 0 } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs><radialGradient id="s" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="#fff2ad"/><stop offset="1" stop-color="#ffc83d"/></radialGradient></defs>
  <rect width="512" height="512" rx="${radius}" fill="url(#s)"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -266)">${world}
  </g>
</svg>
`;

const FULL = { scale: 1.14 }, SAFE = { scale: 0.9 };
mkdirSync(OUT, { recursive: true });
writeFileSync(new URL('favicon.svg', OUT), svg({ scale: 1.22, radius: 112 }));
const browser = await chromium.launch();
for (const [name, size, opt] of [['apple-touch-icon', 180, FULL], ['icon-192', 192, FULL], ['icon-512', 512, FULL], ['icon-maskable-512', 512, SAFE]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg(opt)}`);
  await page.screenshot({ path: new URL(`${name}.png`, OUT).pathname });
  await page.close();
}
await browser.close();
