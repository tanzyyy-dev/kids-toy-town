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

test('未クリア時はカメラ切り替えバーも建築エリアも出ない', async ({ page }) => {
  await page.goto('/?debug&map=kotokoto');
  await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('cam-bar')).toHaveCount(0);
});

test('同一Canvas・同一ワールドで、まちで遊んでいる間にも建築が同時進行する', async ({ page }) => {
  await page.addInitScript((save) => {
    if (!localStorage.getItem('kotokoto-town:save')) localStorage.setItem('kotokoto-town:save', JSON.stringify(save));
  }, SEED_CLEARED(5000));
  await page.goto('/?debug&map=kotokoto');
  await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 15_000 });

  // Canvas は常に1つだけ
  await expect(page.locator('canvas')).toHaveCount(1);
  const simUidBefore = await page.evaluate(() => (window as unknown as { __town?: { uid: number } }).__town?.uid);
  const sessionStart = await page.evaluate(() => (window as unknown as { __game?: { getState: () => { save: { session?: { startedAt: number } } } } }).__game?.getState().save.session?.startedAt);

  // けんちくカメラへ移動（画面遷移なし・同じCanvas・同じsim）
  await page.getByTestId('cam-build').click();
  await expect(page.getByTestId('build-lot-panel')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(await page.evaluate(() => (window as unknown as { __town?: { uid: number } }).__town?.uid)).toBe(simUidBefore);

  // 用地購入（2,500消費＋無料5個付与）
  await page.getByTestId('buy-lot-open').click();
  await page.getByTestId('buy-lot-confirm').click();
  await expect(page.getByTestId('coins')).toHaveAttribute('data-value', '2500');
  await expect(page.getByTestId('build-progress')).toContainText('なにが できるかな？');
  await expect(page.getByTestId('build-progress')).not.toContainText('おしろ');

  // ブロック購入（1個＝20コイン）
  await page.getByTestId('buy-block-1').click();
  await expect(page.getByTestId('coins')).toHaveAttribute('data-value', '2480');

  // まち側へカメラを戻す（建築パネルは閉じても裏側で同時進行する！）
  await page.getByTestId('cam-town').click();
  await expect(page.getByTestId('build-panel')).toHaveCount(0);
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(await page.evaluate(() => (window as unknown as { __town?: { uid: number } }).__town?.uid)).toBe(simUidBefore);
  // カメラ移動でセッション開始時刻がリセットされない
  expect(await page.evaluate(() => (window as unknown as { __game?: { getState: () => { save: { session?: { startedAt: number } } } } }).__game?.getState().save.session?.startedAt)).toBe(sessionStart);

  // 建築シミュレーション速度を上げ、まち側を見ている間に進捗が増えることを確認
  await page.evaluate(() => {
    const w = window as unknown as { __buildSim?: { speed: number } };
    if (w.__buildSim) w.__buildSim.speed = 8;
  });
  await expect(page.getByTestId('cam-build-pct')).not.toHaveText('0%', { timeout: 12_000 });

  // ぜんたいカメラへ移動しても同じCanvasでsimがそのまま
  await page.getByTestId('cam-all').click();
  await expect(page.locator('main')).toHaveAttribute('data-cam', 'all');
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(await page.evaluate(() => (window as unknown as { __town?: { uid: number } }).__town?.uid)).toBe(simUidBefore);

  // リロードしても用地購入済み＆進捗が維持され、再購入を要求しない
  await page.reload();
  await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('cam-build').click();
  await expect(page.getByTestId('build-lot-panel')).toHaveCount(0);
  await expect(page.getByTestId('build-progress')).toBeVisible();
});

test('ボス襲来中でも建築作品は破壊されず、デバッグから3段階完成できる', async ({ page }) => {
  await page.addInitScript((save) => {
    if (!localStorage.getItem('kotokoto-town:save')) localStorage.setItem('kotokoto-town:save', JSON.stringify(save));
  }, SEED_CLEARED(1000));
  await page.goto('/?debug&map=kotokoto');
  await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 15_000 });

  await page.getByTestId('debug-toggle').click();
  await page.getByTestId('debug-build-s1-kotokoto-castle').click();
  // ボス襲来を起こしても、完成済み第1段階が保護される
  await page.evaluate(() => (window as unknown as { __town?: { debugPhase: (p: string) => void } }).__town?.debugPhase('BOSS_INVASION'));
  await page.waitForTimeout(400);
  await page.getByTestId('cam-build').click();
  await expect(page.getByTestId('build-advance')).toBeVisible();
  await expect(page.getByTestId('build-progress')).toContainText('ちいさな おしろ');

  await page.getByTestId('debug-build-s3-kotokoto-castle').click();
  await expect(page.getByTestId('build-final-complete')).toBeVisible();
  await expect(page.getByTestId('build-progress')).toContainText('おおきな おもちゃの おしろ');
});
