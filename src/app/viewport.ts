/**
 * 画面の上のボタンを、いつも「いま見えている範囲」に置くための見張り。
 *
 * スマートフォンのブラウザには、3Dの街のズームとは別に、ページそのものの拡大がある。
 * 拡大されると、ページの左上は画面の外（アドレスバーの下）へずれて、コインや時計が見えなくなる。
 * - ふだんは、ボタンの上などから始まる2本指の操作でも、ページを拡大させない（CSSの touch-action と、iOS の gesturestart）。
 * - それでも拡大されたとき（端末の設定や、前の画面からの続き）は、見えている範囲に合わせて .ui を置き直す。
 */
let scale = 1, x = 0, y = 0;

/** 3Dの画面の座標（px）を、.ui の中の座標に直す。ふだんは同じ値 */
export const toUi = <T extends { x: number; y: number }>(p: T): T => (scale === 1 ? p : { ...p, x: (p.x - x) * scale, y: (p.y - y) * scale });

/** 見えている範囲に .ui を合わせる。拡大されていなければ、何も付けない */
export function layout(v: { scale: number; offsetLeft: number; offsetTop: number; width: number; height: number }): Record<string, string> | null {
  if (v.scale < 1.01) return null;
  return { width: `${v.width * v.scale}px`, height: `${v.height * v.scale}px`, transform: `translate(${v.offsetLeft}px, ${v.offsetTop}px) scale(${1 / v.scale})` };
}

/** .ui を見張る。返す関数でやめる */
export function followViewport(el: HTMLElement): () => void {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  const set = () => {
    const s = layout(vv);
    scale = s ? vv.scale : 1; x = vv.offsetLeft; y = vv.offsetTop;
    el.dataset.zoomed = String(!!s);
    Object.assign(el.style, s ?? { width: '', height: '', transform: '' });
  };
  set();
  vv.addEventListener('resize', set); vv.addEventListener('scroll', set);
  return () => { vv.removeEventListener('resize', set); vv.removeEventListener('scroll', set); scale = 1; };
}

/** iOS の Safari が送る、ページ拡大の始まりを止める。ほかのブラウザでは起きない */
export function keepPageScale() {
  const stop = (e: Event) => e.preventDefault();
  for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, stop, { passive: false });
}
