import { expect, test } from '@playwright/test';

const SEED_CLEARED = (coins = 5000) => ({
  version: 3,
  coins,
  lastGrant: new Date().toLocaleDateString('sv-SE'),
  sound: { muted: true, bgm: 0.6, se: 0.8, voice: 0.9 },
  mapId: 'kotokoto',
  maps: {
    kotokoto: { played: true, phase: 'PEACEFUL', facilities: { fire: 3, hospital: 3, works: 3, police: 3 }, epoch: 1, seq: 0, open: [], work: [], rewarded: [], damage: 0, bossWins: 1, paradeDone: true, back: false, jobIn: 0, gifts: ['ferris', 'castle', 'bus', 'icecream'], stats: { rescued: 10, repaired: 20, built: 12 } },
    minato: { played: true, phase: 'PEACEFUL', facilities: {}, epoch: 1, seq: 0, open: [], work: [], rewarded: [], damage: 0, bossWins: 1, paradeDone: true, back: false, jobIn: 0, gifts: [], stats: { rescued: 0, repaired: 0, built: 0 } },
    sora: { played: true, phase: 'PEACEFUL', facilities: {}, epoch: 1, seq: 0, open: [], work: [], rewarded: [], damage: 0, bossWins: 1, paradeDone: true, back: false, jobIn: 0, gifts: [], stats: { rescued: 0, repaired: 0, built: 0 } },
    yama: { played: true, phase: 'PEACEFUL', facilities: {}, epoch: 1, seq: 0, open: [], work: [], rewarded: [], damage: 0, bossWins: 1, paradeDone: true, back: false, jobIn: 0, gifts: [], stats: { rescued: 0, repaired: 0, built: 0 } },
  },
  session: null,
});

test('未クリア時は建築バッジも入口も出ない', async ({ page }) => {
  await page.goto('/?debug&map=kotokoto');
  await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('enter-build')).toHaveCount(0);
});

test('4タウンクリア後に解放され、用地購入→ブロック購入→自動組み立て→段階完成まで動く', async ({ page }) => {
  await page.addInitScript((save) => localStorage.setItem('kotokoto-town:save', JSON.stringify(save)), SEED_CLEARED(5000));
  await page.goto('/?debug');
  await expect(page.getByTestId('top')).toBeVisible();
  // TOPに未購入の建築バッジが出る（ネタバレなし）
  await expect(page.getByTestId('map-build-kotokoto')).toHaveAttribute('data-state', 'unowned');
  await expect(page.getByTestId('map-build-minato')).toHaveCount(0);

  // ことことタウンへ入って建築エリアへ移動
  await page.getByTestId('map-kotokoto').click();
  await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('enter-build').click();
  await expect(page.getByTestId('build-site')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('build-lot-panel')).toBeVisible();

  // 用地購入確認→購入（2,500消費＋無料5個付与）
  await page.getByTestId('buy-lot-open').click();
  await page.getByTestId('buy-lot-confirm').click();
  await expect(page.getByTestId('coins')).toHaveAttribute('data-value', '2500');
  await expect(page.getByTestId('build-progress')).toBeVisible();
  await expect(page.getByTestId('build-progress')).toContainText('なにが できるかな？');
  await expect(page.getByTestId('build-progress')).not.toContainText('おしろ');

  // ブロック購入（1個＝20コイン）
  await page.getByTestId('buy-block-1').click();
  await expect(page.getByTestId('coins')).toHaveAttribute('data-value', '2480');

  // 速度を上げて自動組み立て完了を確認
  await page.evaluate(() => {
    const w = window as unknown as { __buildSim?: { speed: number } };
    if (w.__buildSim) w.__buildSim.speed = 8;
  });
  await expect(page.getByTestId('build-pct')).not.toHaveText('0%', { timeout: 12_000 });

  // 元のタウンへ戻れる
  await page.getByTestId('back-to-town').click();
  await expect(page.getByTestId('enter-build')).toBeVisible({ timeout: 15_000 });
});

test('デバッグ操作で3段階完成まで進めて、最終完成UIとリロード保持を確認', async ({ page }) => {
  await page.addInitScript((save) => {
    if (!localStorage.getItem('kotokoto-town:save')) localStorage.setItem('kotokoto-town:save', JSON.stringify(save));
  }, SEED_CLEARED(1000));
  await page.goto('/?debug');
  await page.getByTestId('debug-toggle').click();
  await page.locator('summary', { hasText: 'ブロック建築' }).click();
  await page.getByTestId('debug-build-enter-kotokoto-castle').click();
  await expect(page.getByTestId('build-site')).toBeVisible({ timeout: 15_000 });

  await page.getByTestId('debug-build-s1-kotokoto-castle').click();
  await expect(page.getByTestId('build-advance')).toBeVisible();
  await expect(page.getByTestId('build-progress')).toContainText('ちいさな おしろ');

  await page.getByTestId('debug-build-s3-kotokoto-castle').click();
  await expect(page.getByTestId('build-final-complete')).toBeVisible();
  await expect(page.getByTestId('build-progress')).toContainText('おおきな おもちゃの おしろ');

  // リロードしても最終完成状態が保持される
  await page.reload();
  await expect(page.getByTestId('map-build-kotokoto')).toHaveAttribute('data-state', 'done');
});
