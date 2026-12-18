import { coins, expect, open, test } from './helpers';

test('画面からはみ出さず、ボタンは十分大きく、買い物もできる', async ({ page }, info) => {
  await open(page);
  const { width, height } = page.viewportSize()!;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  const inside = async (id: string, min: number) => {
    const b = (await page.getByTestId(id).boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(width + 0.5); expect(b.y + b.height).toBeLessThanOrEqual(height + 0.5);
    expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(min);
  };
  for (const id of ['sound', 'settings', 'open-shop']) await inside(id, 48);
  await page.waitForTimeout(700);
  await info.attach('town', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByTestId('open-shop').click();
  await page.waitForTimeout(500);
  await inside('shop', 100); await inside('buy', 48); await inside('close-shop', 48);
  // お店を開いても、街が半分は見えている
  expect((await page.getByTestId('shop').boundingBox())!.y).toBeGreaterThan(height * 0.42);
  await page.getByTestId('card-car_bus').click();
  await page.getByTestId('buy').click();
  await expect.poll(() => coins(page)).toBe(50);
  await page.getByTestId('settings').click();
  await page.waitForTimeout(400);
  await inside('settings-panel', 100);
});
