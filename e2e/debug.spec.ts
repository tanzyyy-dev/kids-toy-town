import type { Page } from '@playwright/test';
import { coins, expect, phase, pick as card, ready, snap, test, town } from './helpers';

const save = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('kotokoto-town:save')!) as { coins: number; session: unknown; lastGrant: string; maps: Record<string, { bossWins: number; phase: string; played: boolean; facilities: Record<string, number> }> });
async function panel(page: Page, open: boolean) {
  const t = page.getByTestId('debug-toggle');
  if ((await t.getAttribute('aria-expanded')) !== String(open)) await t.click();
  await expect(page.getByTestId('debug-body')).toHaveCount(open ? 1 : 0);
}
/** パネルを閉じて、TOPのカードを押す */
async function pick(page: Page, id: string) { await panel(page, false); await card(page, id); await page.waitForFunction(() => '__debug' in window); }
/** パネルと分類を開いてから押す */
async function press(page: Page, id: string) {
  await panel(page, true);
  const b = page.getByTestId(`debug-${id}`);
  if (!(await b.isVisible())) await b.locator('xpath=ancestor::details').locator('summary').click();
  await b.click();
}
async function top(page: Page) { await page.goto('/?debug&seed=1'); await expect(page.getByTestId('top')).toBeVisible(); await expect(page.getByTestId('debug')).toBeVisible(); }

test('30min → 休憩画面 → 休憩解除 → TOP → また遊べる。コインと施設は残る', async ({ page }) => {
  test.setTimeout(80_000);
  await top(page);
  await press(page, 'coins-1000');
  await pick(page, 'yama');
  await press(page, 'max');
  await press(page, '30min');
  await expect.poll(() => phase(page)).toBe('SESSION_END_INVASION');
  await town(page, (t) => { t.speed = 6; });
  await expect(page.getByTestId('rest')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('debug')).toBeVisible();
  await expect(page.getByTestId('debug-max')).toHaveCount(0);
  await expect(page.getByTestId('debug-30min')).toBeDisabled();
  await press(page, 'coins-100');
  const before = await save(page);
  await page.reload();
  await expect(page.getByTestId('rest')).toBeVisible();
  await press(page, 'end-rest');
  await expect(page.getByTestId('top')).toBeVisible();
  const after = await save(page);
  expect({ coins: after.coins, maps: after.maps, lastGrant: after.lastGrant }).toEqual({ coins: before.coins, maps: before.maps, lastGrant: before.lastGrant });
  expect(after.coins).toBeGreaterThanOrEqual(1200);
  await pick(page, 'yama');
  await expect.poll(() => phase(page)).toBe('DEVASTATED');
  expect((await snap(page)).levels).toEqual({ fire: 3, rescue: 3, works: 3, railway: 3 });
  await panel(page, true);
  await expect(page.getByTestId('debug-state')).toContainText('のこり30分');
});

test('rest と 90min でも休憩を行き来でき、セッションリセットは街からTOPへ戻る', async ({ page }) => {
  await top(page);
  await pick(page, 'kotokoto');
  await press(page, 'max');
  await press(page, 'rest');
  await expect(page.getByTestId('rest')).toBeVisible();
  await press(page, '90min');
  await expect(page.getByTestId('top')).toBeVisible();
  await pick(page, 'kotokoto');
  const before = await save(page);
  await press(page, 'reset-session');
  await expect(page.getByTestId('top')).toBeVisible();
  await expect(page.getByTestId('clock')).toHaveCount(0);
  const after = await save(page);
  expect(after.session).toBeNull(); expect(after.coins).toBe(before.coins); expect(after.maps.kotokoto!.facilities).toEqual(before.maps.kotokoto!.facilities);
});

test('コインの任意設定、全マップクリア、マップのリセット、全リセット', async ({ page }) => {
  test.setTimeout(80_000);
  await top(page);
  await panel(page, true);
  const input = page.getByTestId('debug-coins-input'), set = page.getByTestId('debug-coins-set');
  for (const bad of ['-1', '1.5', 'abc', '9007199254740992']) { await input.fill(bad); await expect(set).toBeDisabled(); }
  await input.fill('2500'); await set.click();
  await expect.poll(() => coins(page)).toBe(2500);
  await expect(page.getByTestId('debug-coins')).toContainText('2,500');
  await press(page, 'clear-all');
  await page.reload();
  await expect.poll(() => coins(page)).toBe(2500);
  expect(Object.values((await save(page)).maps).map((m) => [m.bossWins, m.phase])).toEqual(Array(4).fill([1, 'PEACEFUL']));
  for (const id of ['kotokoto', 'minato', 'sora', 'yama']) {
    await press(page, `go-${id}`); await ready(page); await expect(page.locator(`.app[data-map=${id}]`)).toBeVisible();
    await expect.poll(() => phase(page)).toBe('PEACEFUL');
  }
  // 遊んでいる途中のリセット。確認を断れば、何も変わらない
  page.once('dialog', (d) => void d.dismiss()); await press(page, 'reset-map');
  expect((await save(page)).maps.yama!.bossWins).toBe(1);
  page.once('dialog', (d) => void d.accept()); await press(page, 'reset-map');
  await expect(page.getByTestId('cover')).toBeVisible(); await ready(page);
  const s = await save(page); expect(s.maps.yama).toMatchObject({ bossWins: 0, facilities: {} }); expect(s.maps.sora!.bossWins).toBe(1); expect(s.coins).toBeGreaterThanOrEqual(2500);
  // 街の中でクリア済みにすると、そのまま平和な町になる
  await press(page, 'clear-map'); await expect(page.getByTestId('cover')).toBeVisible(); await ready(page);
  await expect.poll(() => phase(page)).toBe('PEACEFUL');
  page.once('dialog', (d) => void d.accept()); await press(page, 'reset-all');
  await expect(page.getByTestId('top')).toBeVisible();
  await expect.poll(() => coins(page)).toBe(100);
  await page.reload();
  await expect.poll(() => coins(page)).toBe(100);
  expect(Object.values((await save(page)).maps).every((m) => !m.played && !m.bossWins)).toBe(true);
});

test('パネルは閉じて開き直せて、小さい画面でも半分より広くならない', async ({ page }) => {
  await top(page);
  await expect(page.getByTestId('debug-body')).toHaveCount(0);
  await panel(page, true);
  for (const [width, height] of [[390, 844], [844, 390], [820, 1180]] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByTestId('debug-coins')).toBeVisible();
    const b = (await page.getByTestId('debug').boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0); expect(b.width * b.height).toBeLessThan(width * height / 2);
  }
  await panel(page, false); await panel(page, true);
  await page.reload(); await expect(page.getByTestId('debug-body')).toBeVisible();
});

test('?debug がなければ、パネルは出ない', async ({ page }) => {
  await page.goto('/'); await expect(page.getByTestId('top')).toBeVisible(); await page.waitForTimeout(500);
  await expect(page.getByTestId('debug')).toHaveCount(0);
});
