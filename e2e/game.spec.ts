import { coins, expect, open, tapThing, test, town } from './helpers';

test('初回起動：街が表示され、100コインもらえて、勝手に動き出す', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('gift')).toBeVisible();
  expect(await coins(page)).toBe(100);
  const a = await town(page, (t) => t.snapshot().time);
  const before = await page.locator('canvas').first().screenshot();
  await page.waitForTimeout(1500);
  expect(await town(page, (t) => t.snapshot().time)).toBeGreaterThan(a + 0.5);
  expect((await page.locator('canvas').first().screenshot()).equals(before)).toBe(false);
});

test('パワーアップを買うと街に反映され、再読み込みしても残る', async ({ page }) => {
  await open(page);
  await page.getByTestId('open-shop').click();
  await page.getByTestId('card-park_playground').click();
  await page.getByTestId('buy').click();
  await expect(page.getByTestId('shop')).toBeHidden();
  await expect(page.getByTestId('coins')).toHaveAttribute('data-value', '50');
  expect(await town(page, (t) => t.snapshot().upgrades)).toEqual(['park_playground']);
  await page.reload();
  await expect(page.locator('.app[data-ready=true]')).toBeVisible({ timeout: 30_000 });
  expect(await coins(page)).toBe(50);
  expect(await town(page, (t) => t.snapshot().upgrades)).toEqual(['park_playground']);
  await page.getByTestId('open-shop').click();
  await page.getByTestId('card-park_playground').click();
  await expect(page.getByTestId('buy')).toBeHidden();
});

test('コインが足りないものは買えない', async ({ page }) => {
  await open(page);
  await page.getByTestId('open-shop').click();
  await page.getByTestId('card-park_ferris').click();
  await expect(page.getByTestId('buy')).toHaveAttribute('aria-disabled', 'true');
  // 見た目は押せるので、押しても買えないことまで確かめる（force は aria-disabled の待機を省くため）
  await page.getByTestId('buy').click({ force: true });
  await expect(page.getByTestId('shop')).toBeVisible();
  expect(await coins(page)).toBe(100);
  expect(await town(page, (t) => t.snapshot().upgrades)).toEqual([]);
});

test('サウンドの切り替えと音量が保存される', async ({ page }) => {
  await open(page);
  const b = page.getByTestId('sound');
  await expect(b).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('settings').click();
  await page.getByTestId('bgm').fill('0.2');
  await b.click();
  await expect(b).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(b).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('settings').click();
  await expect(page.getByTestId('bgm')).toHaveValue('0.2');
});

test('最初のタップまで音声を読まず、タップすると読み込んで鳴らせる', async ({ page }) => {
  const audio: string[] = [];
  page.on('response', (r) => { if (r.url().includes('/audio/')) audio.push(`${r.status()} ${r.url().split('/audio/')[1]}`); });
  await open(page);
  await page.waitForTimeout(800);
  expect(audio).toEqual([]);
  await tapThing(page, 'fountain');
  await expect.poll(() => audio.filter((a) => a.startsWith('200')).length).toBe(17);
  expect(audio).toContain('200 bgm/town.mp3');
});

test('倒れた家をタップすると、修復車が来て直る', async ({ page }) => {
  await open(page, '?seed=7');
  await town(page, (t) => { t.director.auto = false; return t.topple('houseN4'); });
  await expect.poll(() => town(page, (t) => t.snapshot().props.houseN4)).toBe('fallen');
  await tapThing(page, 'prop:houseN4');
  await expect.poll(() => town(page, (t) => t.snapshot().props.houseN4)).toBe('waiting');
  await expect.poll(() => town(page, (t) => t.snapshot().props.houseN4), { timeout: 34_000 }).toBe('standing');
});

test('猫が現れ、タップすると喜ぶ。消防署をタップすると出動する', async ({ page }) => {
  await open(page, '?seed=3');
  await town(page, (t) => { t.director.auto = false; return t.trigger('cat'); });
  await page.waitForTimeout(5000);
  await tapThing(page, 'animal');
  await expect.poll(() => town(page, (t) => t.snapshot().animal?.act)).toBe('love');
  await tapThing(page, 'station');
  await expect.poll(() => town(page, (t) => t.snapshot().minor)).toBe('fire');
});

test('記録の初期化は、長押ししたときだけ', async ({ page }) => {
  await open(page);
  await page.getByTestId('open-shop').click();
  await page.getByTestId('card-car_bus').click();
  await page.getByTestId('buy').click();
  await page.getByTestId('settings').click();
  await page.getByText('おうちの かたへ').click();
  const b = page.getByTestId('reset');
  await b.click();
  await page.waitForTimeout(300);
  expect(await coins(page)).toBe(50);
  await b.hover();
  await page.mouse.down();
  await page.waitForTimeout(3300);
  await page.mouse.up();
  await expect(page.locator('.app[data-ready=true]')).toBeVisible({ timeout: 30_000 });
  expect(await coins(page)).toBe(100);
  expect(await town(page, (t) => t.snapshot().upgrades)).toEqual([]);
});

test('壊れたセーブデータでも起動する', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kotokoto-town:save', '{broken'));
  await open(page);
  expect(await coins(page)).toBe(100);
});
