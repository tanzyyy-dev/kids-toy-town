import { expect, test as base, type Page } from '@playwright/test';

/** どのテストでも、未処理のエラーと外部への通信がないことを確かめる */
export const test = base.extend<{ guard: void }>({
  guard: [async ({ page, baseURL }, use) => {
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
    page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && !r.url().startsWith(baseURL!)) problems.push(`external: ${r.url()}`); });
    await use();
    expect(problems).toEqual([]);
  }, { auto: true }],
});
export { expect };

export async function ready(page: Page) { await expect(page.locator('.app[data-ready=true]')).toBeVisible({ timeout: 30_000 }); }
/** TOPを通らずに、マップを直接開く（デバッグ用のURL） */
export async function open(page: Page, map = 'kotokoto') {
  await page.goto(`/?seed=1&map=${map}`);
  await ready(page);
  await page.waitForFunction(() => '__debug' in window);
}
export const coins = (page: Page) => page.getByTestId('coins').getAttribute('data-value').then(Number);

/** 子どもと同じように、TOPのカードを押して入る */
export async function pick(page: Page, id: string) {
  await page.getByTestId(`map-${id}`).click();
  await ready(page);
  await expect(page.locator(`.app[data-map=${id}]`)).toBeVisible();
}
export async function toTop(page: Page) {
  await page.getByTestId('to-top').click();
  await expect(page.getByTestId('top')).toBeVisible();
  await expect(page.getByTestId('cover')).toHaveCount(0);
}
interface Snap { time: number; map: string; phase: string; goal: { type: string; id: string; kind?: string } | null; levels: Record<string, number>; halted: string[]; standing: number; incidents: { id: string; kind: string; state: string; unit: string | null }[]; units: { id: string; state: string }[]; parade: number | null }
interface Town { speed: number; stats: { rescued: number; repaired: number }; snapshot(): Snap; debugPhase(p: string): void; raise(k: string): unknown; traffic: { vehicles: { kind: string }[] } }
export const town = <T>(page: Page, fn: (t: Town) => T) => page.evaluate(`(${fn.toString()})(window.__town)`) as Promise<T>;
export const snap = (page: Page) => town(page, (t) => t.snapshot());
export const phase = (page: Page) => town(page, (t) => t.snapshot().phase);
/** デバッグ用の操作。at(分) は、遊び始めてからの時間を変える */
export const debug = (page: Page, js: string) => page.evaluate(`window.__debug.${js}`);
/** 街の中の物を、実際に画面上でタップする */
export async function tapThing(page: Page, id: string) {
  const p = (await page.evaluate((i) => (window as unknown as { __locate(s: string): { x: number; y: number } | null }).__locate(i), id))!;
  expect(p, id).not.toBeNull();
  await page.mouse.click(p.x, p.y);
}
