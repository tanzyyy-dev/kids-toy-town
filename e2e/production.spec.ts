import { expect, ready, test } from './helpers';

test('本番ビルド：起動し、デバッグ機能は入っていない', async ({ page }) => {
  await page.goto('/?debug&map=minato');
  await expect(page.getByTestId('top')).toBeVisible();
  await page.getByTestId('map-minato').click();
  await ready(page);
  await expect(page.getByTestId('coins')).toHaveAttribute('data-value', '100');
  await expect(page.getByTestId('debug')).toHaveCount(0);
  expect(await page.evaluate(() => ['__town', '__locate', '__debug', '__clock', '__game'].filter((k) => k in window))).toEqual([]);
});

test('本番ビルド：そらタウンも遊べる', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('map-sora').click();
  await ready(page);
  await expect(page.getByTestId('coins')).toHaveAttribute('data-value', '100');
});
