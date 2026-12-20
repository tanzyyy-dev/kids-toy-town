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
  for (const word of ['セッションリセット', '休憩解除', '予定を作り直す', 'debug-visits', 'debug-toggle', 'debug-clock', '__town', '__go', '__debug', '__clock', 'debug-voice', '割りこむ', '延長：使ったことを', '待機:', 'メタル襲来', 'きょうは、どこであそぶ']) expect(code.includes(word), word).toBe(false);
  await page.goto('/?debug'); await page.getByTestId('map-kotokoto').click(); await ready(page);
  await page.evaluate(() => { const k = 'kotokoto-town:save', s = JSON.parse(localStorage.getItem(k)!), past = 31 * 60_000; for (const t of ['startedAt', 'endsAt', 'restUntil']) s.session[t] -= past; localStorage.setItem(k, JSON.stringify(s)); });
  await page.reload();
  await expect(page.getByTestId('rest')).toBeVisible(); await expect(page.locator('button:not([data-testid=adult])')).toHaveCount(0); await expect(page.getByTestId('debug')).toHaveCount(0);
});

test('本番ビルド：名前は「ことことワールド」、最初のマップは「ことことタウン」。アイコンとManifestが読める', async ({ page, request }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('ことことワールド'); await expect(page.getByRole('heading', { name: 'ことことワールド' })).toBeVisible(); await expect(page.locator('.logo')).toHaveText('ことことワールド');
  await expect(page.getByTestId('map-kotokoto')).toHaveAccessibleName('ことことタウン');
  const head = (q: string, a: string) => page.locator(`head ${q}`).getAttribute(a);
  expect(await head('meta[name=apple-mobile-web-app-title]', 'content')).toBe('ことことワールド');
  const base = page.url(), url = new URL((await head('link[rel=manifest]', 'href'))!, base), m = await (await request.get(url.href)).json() as { name: string; short_name: string; display: string; start_url: string; scope: string; icons: { src: string; sizes: string; purpose: string }[] };
  expect([m.name, m.short_name, m.display]).toEqual(['ことことワールド', 'ことことワールド', 'standalone']);
  // 相対指定なので、サブディレクトリに置いても、その中を指す
  for (const p of [m.start_url, m.scope]) expect(new URL(p, 'https://example.com/sub/manifest.webmanifest').pathname).toBe('/sub/');
  expect(m.icons.map((i) => `${i.sizes} ${i.purpose}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable']);
  const png = async (href: string, size: number) => { const r = await request.get(href); expect(r.headers()['content-type']).toBe('image/png'); const b = await r.body(); expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([size, size]); return b; };
  for (const i of m.icons) await png(new URL(i.src, url).href, parseInt(i.sizes));
  const apple = await png(new URL((await head('link[rel=apple-touch-icon]', 'href'))!, base).href, 180);
  expect(apple[25], '透明な部分を持たない形式（RGB）').toBe(2);
  expect((await request.get(new URL((await head('link[rel=icon]', 'href'))!, base).href)).headers()['content-type']).toContain('svg');
});
