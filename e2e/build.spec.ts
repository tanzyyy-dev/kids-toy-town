import { expect, test } from '@playwright/test';

const SEED_CLEARED = (coins = 10_000, mapId = 'kotokoto') => ({
  version: 3,
  coins,
  lastGrant: new Date().toLocaleDateString('sv-SE'),
  sound: { muted: true, bgm: 0.6, se: 0.8, voice: 0.9 },
  mapId,
  maps: {
    kotokoto: { played: true, phase: 'PEACEFUL', facilities: { fire: 3, hospital: 3, works: 3, police: 3 }, epoch: 1, seq: 0, open: [], work: [], rewarded: [], damage: 0, bossWins: 1, paradeDone: true, back: false, jobIn: 0, gifts: ['ferris', 'castle', 'bus', 'icecream'], stats: { rescued: 10, repaired: 20, built: 12 } },
    minato: { played: true, phase: 'PEACEFUL', facilities: {}, epoch: 1, seq: 0, open: [], work: [], rewarded: [], damage: 0, bossWins: 1, paradeDone: true, back: false, jobIn: 0, gifts: [], stats: { rescued: 0, repaired: 0, built: 0 } },
    sora: { played: true, phase: 'PEACEFUL', facilities: {}, epoch: 1, seq: 0, open: [], work: [], rewarded: [], damage: 0, bossWins: 1, paradeDone: true, back: false, jobIn: 0, gifts: [], stats: { rescued: 0, repaired: 0, built: 0 } },
    yama: { played: true, phase: 'PEACEFUL', facilities: {}, epoch: 1, seq: 0, open: [], work: [], rewarded: [], damage: 0, bossWins: 1, paradeDone: true, back: false, jobIn: 0, gifts: [], stats: { rescued: 0, repaired: 0, built: 0 } },
  },
  session: null,
});

const TOWNS = [
  { mapId: 'kotokoto', workId: 'kotokoto-castle', spoiler: 'おしろ', s1Name: 'ちいさな おしろ', s3Name: 'おおきな おもちゃの おしろ' },
  { mapId: 'minato', workId: 'minato-ship', spoiler: 'きゃくせん', s1Name: 'ちいさな きゃくせん', s3Name: 'ごうか きゃくせん' },
  { mapId: 'sora', workId: 'sora-rocket', spoiler: 'ロケット', s1Name: 'ちいさな ロケット', s3Name: 'うちゅう きち' },
  { mapId: 'yama', workId: 'yama-dino', spoiler: 'きょうりゅう', s1Name: 'ちいさな きょうりゅうこうえん', s3Name: 'きょうりゅう テーマパーク' },
] as const;

test('未クリア時はカメラ切り替えバーも建築エリアも出ない', async ({ page }) => {
  await page.goto('/?debug&map=kotokoto');
  await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('cam-bar')).toHaveCount(0);
});

for (const t of TOWNS) {
  test(`${t.mapId}: 同一Canvasで同時進行・3視点・3段階完成・ネタバレなし・ボス保護`, async ({ page }) => {
    await page.addInitScript((save) => {
      if (!localStorage.getItem('kotokoto-town:save')) localStorage.setItem('kotokoto-town:save', JSON.stringify(save));
    }, SEED_CLEARED(5000, t.mapId));
    await page.goto(`/?debug&map=${t.mapId}`);
    await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 15_000 });

    await expect(page.locator('canvas')).toHaveCount(1);
    const simUidBefore = await page.evaluate(() => (window as unknown as { __town?: { uid: number } }).__town?.uid);
    const sessionStart = await page.evaluate(() => (window as unknown as { __game?: { getState: () => { save: { session?: { startedAt: number } } } } }).__game?.getState().save.session?.startedAt);

    // けんちくカメラへ移動（画面遷移なし・同じCanvas・同じsim）
    await page.getByTestId('cam-build').click();
    await expect(page.getByTestId('build-lot-panel')).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(1);
    expect(await page.evaluate(() => (window as unknown as { __town?: { uid: number } }).__town?.uid)).toBe(simUidBefore);

    // 用地購入（2,500消費＋無料5個付与）＋ネタバレなし確認
    await page.getByTestId('buy-lot-open').click();
    await page.getByTestId('buy-lot-confirm').click();
    await expect(page.getByTestId('coins')).toHaveAttribute('data-value', '2500');
    await expect(page.getByTestId('build-progress')).toContainText('なにが できるかな？');
    await expect(page.getByTestId('build-progress')).not.toContainText(t.spoiler);

    // ブロック購入（1個＝20コイン）
    await page.getByTestId('buy-block-1').click();
    await expect(page.getByTestId('coins')).toHaveAttribute('data-value', '2480');

    // まち側へカメラを戻し、裏側で同時進行させる
    await page.getByTestId('cam-town').click();
    await expect(page.getByTestId('build-panel')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __town?: { uid: number } }).__town?.uid)).toBe(simUidBefore);
    expect(await page.evaluate(() => (window as unknown as { __game?: { getState: () => { save: { session?: { startedAt: number } } } } }).__game?.getState().save.session?.startedAt)).toBe(sessionStart);

    await page.evaluate(() => {
      const w = window as unknown as { __buildSim?: { speed: number } };
      if (w.__buildSim) w.__buildSim.speed = 10;
    });
    await expect(page.getByTestId('cam-build-pct')).not.toHaveText('0%', { timeout: 12_000 });

    // ぜんたい視点
    await page.getByTestId('cam-all').click();
    await expect(page.locator('main')).toHaveAttribute('data-cam', 'all');
    await expect(page.locator('canvas')).toHaveCount(1);

    // デバッグで第1段階完成 → ボス襲来で保護確認 → 第3段階完成
    await page.getByTestId('debug-toggle').click();
    await page.getByTestId(`debug-build-s1-${t.workId}`).click();
    await page.evaluate(() => (window as unknown as { __town?: { debugPhase: (p: string) => void } }).__town?.debugPhase('BOSS_INVASION'));
    await page.waitForTimeout(300);
    await page.getByTestId('cam-build').click();
    await expect(page.getByTestId('build-advance')).toBeVisible();
    await expect(page.getByTestId('build-progress')).toContainText(t.s1Name);

    await page.getByTestId(`debug-build-s3-${t.workId}`).click();
    await expect(page.getByTestId('build-final-complete')).toBeVisible();
    await expect(page.getByTestId('build-progress')).toContainText(t.s3Name);

    // リロード後も最終完成が維持される
    await page.reload();
    await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 15_000 });
    await page.getByTestId('cam-build').click();
    await expect(page.getByTestId('build-final-complete')).toBeVisible();
  });
}

test('全4タウン横断：任意の順番で購入でき、TOP画面に4タウン全ての進捗バッジが出る', async ({ page }) => {
  await page.addInitScript((save) => {
    if (!localStorage.getItem('kotokoto-town:save')) localStorage.setItem('kotokoto-town:save', JSON.stringify(save));
  }, SEED_CLEARED(10_000, 'yama'));
  await page.goto('/?debug&map=yama');
  await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('cam-build').click();
  await page.getByTestId('buy-lot-open').click();
  await page.getByTestId('buy-lot-confirm').click();
  await expect(page.getByTestId('coins')).toHaveAttribute('data-value', '7500');

  // みなとへ移動して用地購入（コイン共有、やまの購入状態は維持）
  await page.evaluate(() => (window as unknown as { __go?: (m: string | null) => void }).__go?.('minato'));
  await expect(page.locator('main[data-map="minato"][data-ready="true"]')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('cam-build').click();
  await page.getByTestId('buy-lot-open').click();
  await page.getByTestId('buy-lot-confirm').click();
  await expect(page.getByTestId('coins')).toHaveAttribute('data-value', '5000');

  // TOP画面に戻り、4タウン分の建築バッジが表示されていることを確認
  await page.evaluate(() => (window as unknown as { __go?: (m: string | null) => void }).__go?.(null));
  await expect(page.getByTestId('map-build-kotokoto')).toHaveAttribute('data-state', 'unowned', { timeout: 15_000 });
  await expect(page.getByTestId('map-build-sora')).toHaveAttribute('data-state', 'unowned');
  await expect(page.getByTestId('map-build-yama')).toHaveAttribute('data-state', 'building');
  await expect(page.getByTestId('map-build-minato')).toHaveAttribute('data-state', 'building');
});
