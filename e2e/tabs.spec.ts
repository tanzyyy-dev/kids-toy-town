import { expect, open, pick, ready, test } from './helpers';

type W = { __game: { getState(): { save: { mapId: string; coins: number } } }; __clock: { shift(ms: number): void } };
const mapId = (p: import('@playwright/test').Page) => p.evaluate(() => JSON.parse(localStorage.getItem('kotokoto-town:save')!).mapId as string);

test('マップを読んでいる途中でほかのタブに譲ったら、あとから勝手にマップを選ばない', async ({ page, context }) => {
  // 1つ目のタブだけ、通信が遅い
  let go = () => {};
  const slow = new Promise<void>((r) => { go = r; });
  await page.route(/assets\/(Town|enter)-.*\.js/, async (r) => { await slow; await r.continue(); });
  await page.goto('/?seed=1');
  await page.getByTestId('map-minato').click();
  const b = await context.newPage();
  await b.goto('/?seed=1');
  await b.getByTestId('take').click();
  await pick(b, 'kotokoto');
  go();
  await page.waitForTimeout(2500);
  await expect(page.getByTestId('other-tab')).toBeVisible();
  expect(await mapId(b)).toBe('kotokoto');
});

test.describe('Web Locks がないブラウザ', () => {
  test.beforeEach(async ({ context }) => { await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined })); });
  test('ほかのタブが別のマップを選ぶと、古いタブの街はしまわれてTOPに戻る', async ({ page, context }) => {
    await open(page, 'kotokoto');
    const b = await context.newPage();
    await b.goto('/?seed=1');
    await pick(b, 'minato');
    await expect(page.getByTestId('top')).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
    await ready(b);
    expect(await mapId(b)).toBe('minato');
  });
  test('両方のタブが同じマップでも、30分たてば両方とも休憩になる', async ({ page, context }) => {
    await open(page, 'kotokoto');
    const b = await context.newPage();
    await b.goto('/?seed=1&map=kotokoto');
    await ready(b);
    const late = () => { const w = window as unknown as W & { __town: { speed: number } }; w.__town.speed = 6; w.__clock.shift(30 * 60_000); };
    await page.evaluate(late); await b.evaluate(late);
    for (const p of [page, b]) { await expect(p.getByTestId('rest')).toBeVisible({ timeout: 20_000 }); await expect(p.locator('canvas')).toHaveCount(0); }
  });
});
