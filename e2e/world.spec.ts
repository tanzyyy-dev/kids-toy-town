import type { Page } from '@playwright/test';
import { expect, phase, pick, ready, test, town } from './helpers';

const IDS = ['kotokoto', 'minato', 'sora', 'yama'] as const;
const LEVELS: Record<string, string[]> = { kotokoto: ['fire', 'hospital', 'works', 'police'], minato: [], sora: [], yama: [] };
/** 4つとも追い返して、平和になった記録 */
const CLEARED = {
  version: 3, coins: 4321, lastGrant: new Date().toLocaleDateString('sv-SE'), sound: { muted: true, bgm: 0.6, se: 0.8, voice: 0.9 }, mapId: 'kotokoto', session: null,
  maps: Object.fromEntries(IDS.map((id) => [id, { played: true, phase: 'PEACEFUL', facilities: Object.fromEntries(LEVELS[id]!.map((f) => [f, 3])), epoch: 1, seq: 0, open: [], work: [], rewarded: [], damage: 0, bossWins: 1, paradeDone: true, gifts: [], stats: { rescued: 9, repaired: 9, built: 9 } }])),
  builds: { unlocked: true, unlockCelebrated: true, works: {} },
};
interface Visit { map: string; at: number; state: string; told: boolean }
interface Save { coins: number; mapId: string; builds: unknown; session: { startedAt: number; visits: Visit[] }; maps: Record<string, { phase: string; bossWins: number }> }
type Win = { __game: { getState(): { save: Save; mutate(fn: (s: Save) => Save): void } } };
const save = (page: Page) => page.evaluate(() => (window as unknown as Win).__game.getState().save);
/** そのマップに来る時刻を、いまにする */
const due = (page: Page, map: string) => page.evaluate((m) => (window as unknown as Win).__game.getState().mutate((s) => ({ ...s, session: { ...s.session, visits: s.session.visits.map((v) => (v.map === m ? { ...v, at: Math.max(0, Date.now() - s.session.startedAt) } : { ...v, at: Math.max(v.at, 20 * 60_000) })) } })), map);

test.beforeEach(async ({ page }) => {
  await page.addInitScript((s) => { if (!localStorage.getItem('kotokoto-town:save')) localStorage.setItem('kotokoto-town:save', s); }, JSON.stringify(CLEARED));
  await page.goto('/?seed=1');
});

test('ほかの街の緊急ニュース：「あとで」は1回で消え、「たすけに いく」はTOPを通らずに移り、持ち物は変わらない', async ({ page }) => {
  await pick(page, 'kotokoto');
  const plan = (await save(page)).session.visits;
  expect(plan.map((v) => v.map).sort()).toEqual([...IDS].sort());
  await page.reload(); expect((await save(page)).session.visits).toEqual(plan);
  await pick(page, 'kotokoto');
  await expect(page.getByTestId('news')).toHaveCount(0); await expect(page.getByTestId('sos')).toHaveCount(0);

  await due(page, 'minato');
  const news = page.getByTestId('news');
  await expect(news).toBeVisible({ timeout: 10_000 }); await expect(news).toHaveAttribute('data-map', 'minato'); await expect(news).toContainText('みなとタウンに');
  await page.getByTestId('news-later').click();
  await expect(news).toHaveCount(0); await expect(page.getByTestId('sos')).toBeVisible(); expect(await phase(page)).toBe('PEACEFUL');
  await page.waitForTimeout(5000); await expect(news).toHaveCount(0);

  await due(page, 'sora'); await expect(news).toHaveAttribute('data-map', 'sora', { timeout: 10_000 });
  const was = await save(page);
  await page.evaluate(() => { const w = window as unknown as { tops: number }; w.tops = 0; new MutationObserver(() => { if (document.querySelector('.top')) w.tops++; }).observe(document.body, { childList: true, subtree: true }); });
  await page.getByTestId('news-go').click();
  await expect(page.locator('.app[data-map=sora][data-ready=true]')).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => (window as unknown as { tops: number }).tops)).toBe(0); await expect(page.locator('canvas')).toHaveCount(1);
  // 着いたときは、まだこわれていない。すぐにボスが来て、暴れるところから見られる
  expect(await phase(page)).toMatch(/PEACEFUL|BOSS_INVASION/); await expect.poll(() => phase(page), { timeout: 6000 }).toBe('BOSS_INVASION');
  const now = await save(page);
  expect([now.coins, now.builds, now.session.startedAt, now.maps.kotokoto!.phase]).toEqual([was.coins, was.builds, was.session.startedAt, 'PEACEFUL']);
  for (const id of IDS) expect(now.maps[id]!.bossWins).toBe(1);

  // 復興中は小さな形。ほかの操作をふさがない
  await town(page, (t) => { t.speed = 6; }); await expect.poll(() => phase(page), { timeout: 20_000 }).toBe('DEVASTATED'); await town(page, (t) => { t.speed = 1; });
  await due(page, 'yama'); await expect(page.locator('.news.slim')).toBeVisible({ timeout: 10_000 }); await expect(page.getByTestId('goal')).toBeVisible(); await page.getByTestId('goal').click({ force: true });
});

test('TOPでも知らせ、カードで「たいへん」が分かり、そこから助けに行ける', async ({ page }) => {
  await pick(page, 'kotokoto'); await page.getByTestId('to-top').click(); await expect(page.getByTestId('top')).toBeVisible(); await expect(page.getByTestId('cover')).toHaveCount(0);
  const badge = (id: string) => page.getByTestId(`map-${id}`).locator('.badge');
  await expect(badge('yama')).toHaveAttribute('data-stage', 'peace');
  await due(page, 'yama');
  await expect(page.getByTestId('news')).toHaveAttribute('data-map', 'yama', { timeout: 10_000 });
  await expect(badge('yama')).toHaveAttribute('data-stage', 'alarm'); await expect(badge('yama')).toContainText('たいへん！'); await expect(badge('yama').getByText('たいへん！')).toBeVisible(); await expect(page.getByTestId('map-build-yama')).toBeVisible();
  await page.getByTestId('news-go').click(); await ready(page); await expect(page.locator('.app[data-map=yama]')).toBeVisible();
});

test('再戦のあいだは小さな印だけ。終わってから知らせる。いまの街には、いつもの襲来が来る', async ({ page }) => {
  await pick(page, 'kotokoto'); await town(page, (t) => t.debugPhase('BOSS_BATTLE'));
  await due(page, 'minato'); await expect(page.getByTestId('sos')).toBeVisible(); await page.waitForTimeout(5000); await expect(page.getByTestId('news')).toHaveCount(0); await expect(page.getByTestId('goal')).toBeVisible();
  await town(page, (t) => t.debugPhase('PEACEFUL')); await expect(page.getByTestId('news')).toHaveAttribute('data-map', 'minato', { timeout: 10_000 }); await page.getByTestId('news-later').click();
  await due(page, 'kotokoto'); await page.waitForTimeout(700); await town(page, (t) => { t.speed = 8; });
  await expect.poll(() => phase(page), { timeout: 20_000 }).toBe('BOSS_INVASION'); await expect(page.getByTestId('news')).toHaveCount(0);
  expect((await save(page)).session.visits.find((v) => v.map === 'kotokoto')).toMatchObject({ state: 'came', told: true });
});
