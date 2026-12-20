import { coins, debug, expect, open, phase, ready, snap, test, town } from './helpers';

test('15分で予告、30分で終わりの襲来、休憩中は何もできず、明けたら自分で始める', async ({ page }) => {
  test.setTimeout(70_000);
  await open(page);
  await debug(page, 'maxAll()');
  await town(page, (t) => t.debugPhase('PEACEFUL'));
  await expect(page.getByTestId('clock')).toHaveAttribute('data-warning', 'false');
  await debug(page, 'at(15)');
  await expect(page.getByTestId('notice')).toBeVisible();
  await expect(page.getByTestId('clock')).toHaveAttribute('data-warning', 'true');
  const before = await coins(page);
  await debug(page, 'at(30)');
  await expect.poll(() => phase(page)).toBe('SESSION_END_INVASION');
  await expect(page.getByTestId('goal')).toBeHidden();
  await town(page, (t) => { t.speed = 6; });
  await expect(page.getByTestId('rest')).toBeVisible({ timeout: 20_000 });
  // 3Dも操作もなく、開き直しても休憩のまま
  for (let i = 0; i < 2; i++) {
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.locator('button:not([data-testid=adult])')).toHaveCount(0);
    await expect(page.getByTestId('rest-left')).toContainText(/あと (59|60)ふん/);
    await page.reload();
    await expect(page.getByTestId('rest')).toBeVisible();
  }
  // 休憩が明けても、自動では始まらない
  await page.evaluate(() => (window as unknown as { __clock: { shift(ms: number): void } }).__clock.shift(60 * 60_000));
  const start = page.getByTestId('map-kotokoto');
  await expect(start).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.locator('canvas')).toHaveCount(0);
  await start.click();
  await ready(page);
  await expect.poll(() => phase(page)).toBe('DEVASTATED');
  const s = await snap(page);
  expect(s.levels).toEqual({ fire: 3, hospital: 3, works: 3, police: 3 });
  expect(s.halted).toHaveLength(4);
  expect(await coins(page)).toBeGreaterThanOrEqual(before);
  await expect(page.getByTestId('goal')).toBeVisible();
});

test('終わりの演出中に閉じても、次に開くと休憩になっている', async ({ page }) => {
  await open(page);
  await debug(page, 'at(30)');
  await expect.poll(() => phase(page)).toBe('SESSION_END_INVASION');
  await page.reload();
  await expect(page.getByTestId('rest')).toBeVisible();
});

test('2つ目のタブでは街が動かず、譲ると入れ替わる', async ({ page, context }) => {
  await open(page);
  const b = await context.newPage();
  await b.goto('/?map=kotokoto');
  await expect(b.getByTestId('other-tab')).toBeVisible();
  await b.getByTestId('take').click();
  await expect(b.locator('.app[data-ready=true]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('other-tab')).toBeVisible();
  expect(await coins(b)).toBe(100);
});
