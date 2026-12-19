import type { Page } from '@playwright/test';
import { debug, expect, open, pick, ready, test, toTop, town } from './helpers';

/** 読みこんだ音声と、鳴らし始めた順番を書きとめる */
async function listen(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __said: string[]; __audio?: { status: { voice: string | null } } }; w.__said = [];
    setInterval(() => { const v = w.__audio?.status.voice; if (v && w.__said.at(-1) !== v) w.__said.push(v); }, 40);
  });
  const files: string[] = [];
  page.on('request', (r) => { const m = /audio\/voice\/(.+)\.mp3/.exec(r.url()); if (m) files.push(m[1]!); });
  return files;
}
const said = (page: Page) => page.evaluate(() => (window as unknown as { __said: string[] }).__said);
const audio = (page: Page) => page.evaluate(() => (window as unknown as { __audio: { status: { voice: string | null; duck: number } } }).__audio.status);

test('出発の声、ボスの襲来、はじめての案内が、順番に聞こえる。音声は使うものだけ読む', async ({ page }) => {
  test.setTimeout(80_000);
  const files = await listen(page);
  await page.goto('/?seed=1'); await expect(page.getByTestId('top')).toBeVisible();
  await page.waitForTimeout(600); expect(files).toEqual([]);
  await pick(page, 'kotokoto'); expect(files).toContain('common/go'); expect(files).not.toContain('common/ask');
  await expect.poll(() => said(page), { timeout: 40_000 }).toContain('common/guide-rescue');
  expect((await said(page)).filter((x) => x !== 'common/go')).toEqual(['kotokoto/boss', 'common/trouble', 'common/rebuild', 'common/guide-rescue']);
  expect(files.every((f) => /^(common|kotokoto)\//.test(f))).toBe(true); expect(files.length).toBeLessThan(10);
  // TOPに戻ると、街の声は止まり、音楽の大きさも戻る
  await toTop(page);
  await expect.poll(async () => (await audio(page)).voice, { timeout: 8000 }).toBeNull();
  await expect.poll(async () => (await audio(page)).duck, { timeout: 8000 }).toBeGreaterThan(0.97);
  expect((await said(page)).at(-1)).toBe('common/ask');
  await page.reload(); await expect(page.getByTestId('top')).toBeVisible();
  const n = files.length; await page.waitForTimeout(800); expect(files.length).toBe(n);
});

test('30分の終わりと休憩のあいさつは1回ずつで、休憩画面を開き直しても鳴らない', async ({ page }) => {
  test.setTimeout(60_000);
  const files = await listen(page);
  await open(page, 'minato'); await page.mouse.click(200, 300);
  await debug(page, 'at(30)'); await town(page, (t) => { t.speed = 4; });
  await expect(page.getByTestId('rest')).toBeVisible({ timeout: 25_000 });
  await expect.poll(() => said(page), { timeout: 12_000 }).toContain('common/later');
  expect((await said(page)).slice(-4)).toEqual(['common/end', 'minato/boss', 'common/rest', 'common/later']);
  await page.waitForTimeout(3500); expect((await said(page)).at(-1)).toBe('common/later');
  await page.reload(); await expect(page.getByTestId('rest')).toBeVisible();
  const n = files.length; await page.mouse.click(200, 300); await page.waitForTimeout(1200); expect(files.length).toBe(n);
});

test('「こえ」だけを止められて、開き直しても残る。試聴は TOP でもできる', async ({ page }) => {
  const files = await listen(page);
  await page.goto('/?debug&seed=1'); await page.getByTestId('settings').click();
  await page.getByTestId('voice').fill('0'); await page.reload();
  await page.getByTestId('settings').click(); await expect(page.getByTestId('voice')).toHaveValue('0'); await expect(page.getByTestId('bgm')).toHaveValue('0.6');
  await page.locator('.settings .close').click();
  const before = files.length; await pick(page, 'sora'); await page.waitForTimeout(1500); expect(files.length).toBe(before);
  await toTop(page);
  await page.getByTestId('debug-toggle').click(); await page.getByTestId('debug-voice').click();
  await page.getByTestId('debug-voice-toggle').click(); await expect(page.getByTestId('debug-voice-toggle')).toHaveText('VOICE ON');
  await page.getByTestId('debug-voice-id').selectOption('yama/boss'); await page.getByTestId('debug-voice-play').click();
  await expect(page.getByTestId('debug-voice-state')).toContainText('声: yama/boss'); await expect(page.getByTestId('debug-voice-state')).toContainText(/大きさ 4\d%/);
  await page.getByTestId('debug-voice-stop').click(); await expect(page.getByTestId('debug-voice-state')).toContainText('声: -'); await expect(page.getByTestId('debug-voice-state')).toContainText(/大きさ (99|100)%/);
  await page.getByTestId('debug-voice-low-high').click(); await expect.poll(() => said(page)).toContain('common/battle-win');
});

test('音声が1つも読めなくても、街は進む', async ({ page }) => {
  await page.route('**/audio/voice/**', (r) => r.fulfill({ status: 200, body: 'x' }));
  await page.goto('/?seed=1'); await pick(page, 'yama'); await ready(page);
  await town(page, (t) => { t.speed = 4; });
  await expect.poll(() => town(page, (t) => t.snapshot().phase), { timeout: 30_000 }).toBe('DEVASTATED');
  await expect(page.getByTestId('goal')).toBeVisible();
});
