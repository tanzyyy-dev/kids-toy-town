import { readdirSync, readFileSync } from 'node:fs';
import { expect, ready, test } from './helpers';

test('本番ビルド：起動し、デバッグ機能は入っていない', async ({ page }) => {
  await page.goto('/?debug&map=minato');
  await expect(page.getByTestId('top')).toBeVisible();
  await page.getByTestId('map-minato').click();
  await ready(page);
  await expect(page.getByTestId('coins')).toHaveAttribute('data-value', '100');
  await expect(page.getByTestId('debug')).toHaveCount(0);
  expect(await page.evaluate(() => ['__town', '__locate', '__debug', '__clock', '__game', '__go', '__view', '__audio'].filter((k) => k in window))).toEqual([]);
});

test('本番ビルド：そらタウンも遊べる', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('map-sora').click();
  await ready(page);
  await expect(page.getByTestId('coins')).toHaveAttribute('data-value', '100');
});

test('本番ビルド：デバッグのコードは入っておらず、?debug でも休憩を飛ばせない', async ({ page }) => {
  const files = readdirSync('dist/assets').filter((f) => /\.(js|css)$/.test(f)), code = files.map((f) => readFileSync(`dist/assets/${f}`, 'utf8')).join('\n');
  expect(files.filter((f) => /debug/i.test(f))).toEqual([]);
  for (const word of ['セッションリセット', '休憩解除', 'debug-toggle', 'debug-clock', '__town', '__go', '__debug', '__clock', 'debug-voice', '割りこむ', 'きょうは、どこであそぶ']) expect(code.includes(word), word).toBe(false);
  await page.goto('/?debug'); await page.getByTestId('map-kotokoto').click(); await ready(page);
  await page.evaluate(() => { const k = 'kotokoto-town:save', s = JSON.parse(localStorage.getItem(k)!), past = 31 * 60_000; for (const t of ['startedAt', 'endsAt', 'restUntil']) s.session[t] -= past; localStorage.setItem(k, JSON.stringify(s)); });
  await page.reload();
  await expect(page.getByTestId('rest')).toBeVisible(); await expect(page.locator('button')).toHaveCount(0); await expect(page.getByTestId('debug')).toHaveCount(0);
});
