import { expect, open, test } from './helpers';

test('本番ビルド：起動し、デバッグ機能は入っていない', async ({ page }) => {
  await open(page, '?debug');
  await expect(page.getByTestId('coins')).toHaveAttribute('data-value', '100');
  await expect(page.getByTestId('debug')).toHaveCount(0);
  expect(await page.evaluate(() => '__town' in window || '__locate' in window)).toBe(false);
});
