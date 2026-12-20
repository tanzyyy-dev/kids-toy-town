import { coins, debug, expect, open, snap, tapThing, test, town } from './helpers';

test('画面からはみ出さず、ボタンは十分大きく、人を助けて施設も建てられる', async ({ page }, info) => {
  await open(page);
  const { width, height } = page.viewportSize()!;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  const inside = async (id: string, min: number) => {
    const b = (await page.getByTestId(id).boundingBox())!;
    expect(b.x, id).toBeGreaterThanOrEqual(0); expect(b.y, id).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, id).toBeLessThanOrEqual(width + 0.5); expect(b.y + b.height, id).toBeLessThanOrEqual(height + 0.5);
    expect(Math.min(b.width, b.height), id).toBeGreaterThanOrEqual(min);
  };
  await town(page, (t) => t.debugPhase('DEVASTATED'));
  await expect(page.getByTestId('goal')).toBeVisible();
  await page.waitForTimeout(700);
  for (const id of ['sound', 'settings', 'clock', 'coins', 'goal']) await inside(id, 48);
  for (const id of ['turn-left', 'turn-right']) await inside(id, 42);
  await info.attach('town', { body: await page.screenshot(), contentType: 'image/png' });
  await tapThing(page, `inc:${(await snap(page)).goal!.id}`);
  await expect.poll(() => coins(page), { timeout: 20_000 }).toBe(110);
  await tapThing(page, 'fac:fire');
  await expect(page.getByTestId('facility')).toBeVisible();
  await page.waitForTimeout(500);
  await inside('facility', 100); await inside('buy', 48); await inside('close-facility', 48);
  // 開いても、街が4割は見えている
  expect((await page.getByTestId('facility').boundingBox())!.y).toBeGreaterThan(height * 0.4);
  await page.getByTestId('buy').click();
  await expect.poll(() => coins(page)).toBe(80);
  await page.getByTestId('settings').click();
  await page.waitForTimeout(400);
  await inside('settings-panel', 100);
  // 大きなボタンの枠が、マップのボタンをふさいでいない
  await page.getByTestId('settings').click(); await expect(page.getByTestId('goal')).toBeVisible();
  await page.getByTestId('to-top').click(); await expect(page.getByTestId('top')).toBeVisible();
});

test('TOP画面：カードは大きく、はみ出さず、4つのマップが画面に入る', async ({ page }) => {
  await page.goto('/?seed=1');
  await expect(page.getByTestId('top')).toBeVisible();
  const { width, height } = page.viewportSize()!;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  for (const id of ['map-kotokoto', 'map-minato', 'map-sora', 'map-yama']) {
    const b = (await page.getByTestId(id).boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(width + 0.5); expect(b.y + b.height).toBeLessThanOrEqual(height + 0.5);
    expect(Math.min(b.width, b.height)).toBeGreaterThan(140);
  }
  // 題名は、上のコインと重ならない
  const title = (await page.locator('.top h1').boundingBox())!, coin = (await page.getByTestId('coins').boundingBox())!;
  expect(title.y >= coin.y + coin.height || title.x >= coin.x + coin.width).toBe(true);
  await page.getByTestId('map-minato').click();
  await expect(page.locator('.app[data-ready=true]')).toBeVisible({ timeout: 30_000 });
  const m = (await page.getByTestId('to-top').boundingBox())!;
  expect(Math.min(m.width, m.height)).toBeGreaterThanOrEqual(48);
});

for (const [id, name] of [['sora', 'そらタウン'], ['yama', 'やまタウン']] as const) test(`${name}：縦画面でも横画面でも、ボタンがはみ出さず、たすけられる`, async ({ page }) => {
  await open(page, id);
  const { width, height } = page.viewportSize()!;
  await town(page, (t) => t.debugPhase('DEVASTATED'));
  await expect(page.getByTestId('goal')).toBeVisible();
  await page.waitForTimeout(700);
  for (const id of ['to-top', 'sound', 'settings', 'clock', 'coins', 'goal']) {
    const b = (await page.getByTestId(id).boundingBox())!;
    expect(b.x, id).toBeGreaterThanOrEqual(0); expect(b.x + b.width, id).toBeLessThanOrEqual(width + 0.5); expect(b.y + b.height, id).toBeLessThanOrEqual(height + 0.5);
  }
  await tapThing(page, `inc:${(await snap(page)).goal!.id}`);
  await expect.poll(() => coins(page), { timeout: 20_000 }).toBe(110);
});

test('題名の8文字は、どの幅でも1行で画面に収まる', async ({ page }) => {
  await page.goto('/?seed=1');
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932], [744, 1133], [820, 1180], [667, 375], [844, 390], [1180, 820]] as const) {
    await page.setViewportSize({ width, height });
    const b = await page.locator('.logo span').evaluateAll((e) => e.map((x) => x.getBoundingClientRect()).map((r) => [r.left, r.right, r.top + r.height / 2]));
    expect(b).toHaveLength(8);
    for (const [l, r, y] of b) { expect(l, `${width}`).toBeGreaterThanOrEqual(0); expect(r, `${width}`).toBeLessThanOrEqual(width); expect(Math.abs(y! - b[0]![2]!)).toBeLessThan(3); }
  }
});

test('休憩の画面：4つのマップが、カードからはみ出さない', async ({ page }) => {
  await open(page, 'yama');
  await town(page, (t) => t.debugPhase('PEACEFUL'));
  await debug(page, 'at(30)');
  await town(page, (t) => { t.speed = 6; });
  await expect(page.getByTestId('rest')).toBeVisible({ timeout: 20_000 });
  for (const [width, height] of [[390, 844], [375, 667], [820, 1180], [1280, 800]] as const) {
    await page.setViewportSize({ width, height });
    const card = (await page.locator('.rest-card').boundingBox())!, naps = page.locator('.naps figure');
    await expect(naps).toHaveCount(4);
    expect(card.y + card.height, `${width}x${height}`).toBeLessThanOrEqual(height);
    for (let i = 0; i < 4; i++) {
      const b = (await naps.nth(i).boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(card.x); expect(b.x + b.width).toBeLessThanOrEqual(card.x + card.width);
    }
  }
});
