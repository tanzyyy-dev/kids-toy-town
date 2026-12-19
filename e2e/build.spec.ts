import type { Page } from '@playwright/test';
import { debug, expect, ready, test, town } from './helpers';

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

/** 建築現場（ワールド内サイン or 画面外方向案内）をタップしてパネルを開く */
async function openBuildByWorld(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __setCam?: (m: string) => void };
    w.__setCam?.('build');
  });
  await page.waitForTimeout(450);
  const sign = page.getByTestId('build-world-sign');
  if (await sign.isVisible()) {
    await sign.click();
  } else {
    await page.getByTestId('build-edge-hint').click();
  }
}

test('v6.5: 未クリア時はカメラモードボタンも建築サインも出ない', async ({ page }) => {
  await page.goto('/?debug&map=kotokoto');
  await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('cam-bar')).toHaveCount(0);
  await expect(page.getByTestId('cam-town')).toHaveCount(0);
  await expect(page.getByTestId('cam-build')).toHaveCount(0);
  await expect(page.getByTestId('cam-all')).toHaveCount(0);
  await expect(page.getByTestId('build-world-sign')).toHaveCount(0);
});

for (const t of TOWNS) {
  test(`v6.5 ${t.mapId}: カメラモード撤廃・直接操作・建築中ボス襲来で右下ボタンが機能・同時進行`, async ({ page }) => {
    await page.addInitScript((save) => {
      if (!localStorage.getItem('kotokoto-town:save')) localStorage.setItem('kotokoto-town:save', JSON.stringify(save));
    }, SEED_CLEARED(5000, t.mapId));
    await page.goto(`/?debug&map=${t.mapId}`);
    await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 15_000 });

    // 本番UIに3つのカメラモードボタンが存在しないこと
    await expect(page.getByTestId('cam-bar')).toHaveCount(0);
    await expect(page.getByTestId('cam-town')).toHaveCount(0);
    await expect(page.getByTestId('cam-build')).toHaveCount(0);
    await expect(page.getByTestId('cam-all')).toHaveCount(0);
    await expect(page.locator('canvas')).toHaveCount(1);

    const simUidBefore = await page.evaluate(() => (window as unknown as { __town?: { uid: number } }).__town?.uid);
    const sessionStart = await page.evaluate(() => (window as unknown as { __game?: { getState: () => { save: { session?: { startedAt: number } } } } }).__game?.getState().save.session?.startedAt);

    // ワールド内の建築サイン／方向案内からパネルを開く（モード切り替えなし）
    await openBuildByWorld(page);
    await expect(page.getByTestId('build-lot-panel')).toBeVisible();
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

    // シナリオA＆B: 建築現場を見てパネルを開いたままボス襲来を起こす！
    await page.evaluate(() => {
      const w = window as unknown as { __buildSim?: { speed: number }; __town?: { debugPhase: (p: string) => void } };
      if (w.__buildSim) w.__buildSim.speed = 10;
      w.__town?.debugPhase('BOSS_INVASION');
    });
    // パネルが自動で閉じ、街の回復フェーズへ移行しても右下ボタンが必ず表示される
    await expect(page.getByTestId('build-panel')).toHaveCount(0, { timeout: 6_000 });
    await page.evaluate(() => (window as unknown as { __town?: { debugPhase: (p: string) => void } }).__town?.debugPhase('DEVASTATED'));
    await expect(page.getByTestId('goal')).toBeVisible({ timeout: 6_000 });

    // 右下の主要操作ボタンを実際に押して復興を進められる（.pulse アニメ中は scale が動くため force でクリック）
    await expect(page.getByTestId('goal')).toBeVisible({ timeout: 6_000 });
    await page.getByTestId('goal').click({ force: true });
    expect(await page.evaluate(() => (window as unknown as { __game?: { getState: () => { save: { session?: { startedAt: number } } } } }).__game?.getState().save.session?.startedAt)).toBe(sessionStart);

    // 建築も止まらず裏側で進行していること（パネルを開き直して確認）
    await page.evaluate(() => (window as unknown as { __openBuildPanel?: (b: boolean) => void }).__openBuildPanel?.(true));
    // 復興中に開いても進捗が見えて、ボス襲来で作品が破壊されない
    await page.evaluate(() => (window as unknown as { __town?: { debugPhase: (p: string) => void } }).__town?.debugPhase('PEACEFUL'));
    await page.evaluate(() => (window as unknown as { __openBuildPanel?: (b: boolean) => void }).__openBuildPanel?.(true));
    await expect(page.getByTestId('build-pct')).not.toHaveText('0%', { timeout: 12_000 });

    // デバッグで3段階完成を確認 → 閉じるボタンでパネルが閉じる
    await page.getByTestId('debug-toggle').click();
    await page.getByTestId(`debug-build-s1-${t.workId}`).click();
    await expect(page.getByTestId('build-progress')).toContainText(t.s1Name);
    await expect(page.getByTestId('build-advance')).toBeVisible();
    await page.getByTestId(`debug-build-s3-${t.workId}`).click();
    await expect(page.getByTestId('build-final-complete')).toBeVisible();
    await expect(page.getByTestId('build-progress')).toContainText(t.s3Name);
    await page.getByTestId('build-panel-close').click();
    await expect(page.getByTestId('build-panel')).toHaveCount(0);

    // リロード後も最終完成が維持される
    await page.reload();
    await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 15_000 });
    await page.evaluate(() => (window as unknown as { __openBuildPanel?: (b: boolean) => void }).__openBuildPanel?.(true));
    await expect(page.getByTestId('build-final-complete')).toBeVisible();
  });
}

test('v6.5 全4タウン横断：自由カメラ移動で位置が保持され、複数タウンの進捗が独立する', async ({ page }) => {
  await page.addInitScript((save) => {
    if (!localStorage.getItem('kotokoto-town:save')) localStorage.setItem('kotokoto-town:save', JSON.stringify(save));
  }, SEED_CLEARED(10_000, 'yama'));
  await page.goto('/?debug&map=yama');
  await expect(page.locator('[data-ready="true"]')).toBeVisible({ timeout: 15_000 });

  // 自由なドラッグ操作後、カメラ位置が勝手に元へ戻らないこと
  const panBefore = await page.evaluate(() => (window as unknown as { __view?: { panX: number; panZ: number } }).__view?.panX ?? 0);
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(420, 360, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(800);
  const panAfter = await page.evaluate(() => (window as unknown as { __view?: { panX: number; panZ: number } }).__view?.panX ?? 0);
  expect(Math.abs(panAfter - panBefore)).toBeGreaterThan(2);

  // やまタウンで用地購入
  await openBuildByWorld(page);
  await page.getByTestId('buy-lot-open').click();
  await page.getByTestId('buy-lot-confirm').click();
  await expect(page.getByTestId('coins')).toHaveAttribute('data-value', '7500');

  // みなとへ移動して用地購入（コイン共有、やまの購入状態は維持）
  await page.evaluate(() => (window as unknown as { __go?: (m: string | null) => void }).__go?.('minato'));
  await expect(page.locator('main[data-map="minato"][data-ready="true"]')).toBeVisible({ timeout: 15_000 });
  await openBuildByWorld(page);
  await page.getByTestId('buy-lot-open').click();
  await page.getByTestId('buy-lot-confirm').click();
  await expect(page.getByTestId('coins')).toHaveAttribute('data-value', '5000');

  // TOP画面に戻り、4タウン分の建築バッジが表示されていること
  await page.evaluate(() => (window as unknown as { __go?: (m: string | null) => void }).__go?.(null));
  await expect(page.getByTestId('map-build-kotokoto')).toHaveAttribute('data-state', 'unowned', { timeout: 15_000 });
  await expect(page.getByTestId('map-build-sora')).toHaveAttribute('data-state', 'unowned');
  await expect(page.getByTestId('map-build-yama')).toHaveAttribute('data-state', 'building');
  await expect(page.getByTestId('map-build-minato')).toHaveAttribute('data-state', 'building');
});

const seed = (page: Page, save: unknown) => page.addInitScript((s) => {
  if (!localStorage.getItem('kotokoto-town:save')) localStorage.setItem('kotokoto-town:save', JSON.stringify(s));
}, save);
const panX = (page: Page) => page.evaluate(() => (window as unknown as { __view: { panX: number } }).__view.panX);

test('建築を解放したあとも、ゆっくりしたドラッグが途中で切れない', async ({ page }) => {
  await seed(page, SEED_CLEARED());
  await page.goto('/?seed=1&map=kotokoto');
  await ready(page);
  await page.mouse.move(1000, 680);
  await page.mouse.down();
  const at: number[] = [];
  for (let i = 1; i <= 30; i++) {
    await page.mouse.move(1000 - i * 10, 680);
    await page.waitForTimeout(50);
    if (i % 10 === 0) at.push(await panX(page));
  }
  await page.mouse.up();
  expect(at[0]!).toBeGreaterThan(1);
  expect(at[1]! - at[0]!).toBeGreaterThan(2);
  expect(at[2]! - at[1]!).toBeGreaterThan(2);
});

test('TOP画面を通っても、解放のお祝いが街で1回だけ出る。右下の土地は、右向きの矢印で案内する', async ({ page }) => {
  await seed(page, SEED_CLEARED());
  await page.goto('/?seed=1');
  await page.getByTestId('map-kotokoto').click();
  await ready(page);
  await expect(page.getByTestId('build-unlocked-toast')).toBeVisible();
  await expect(page.locator('.bedge-arrow')).toHaveText('→');
  await page.reload();
  await page.getByTestId('map-kotokoto').click();
  await ready(page);
  await page.waitForTimeout(1200);
  await expect(page.getByTestId('build-unlocked-toast')).toHaveCount(0);
});

test('街で遊んでいる途中に解放されても、時間切れで建築が止まる', async ({ page }) => {
  const s = SEED_CLEARED();
  s.maps.yama.bossWins = 0;
  await seed(page, s);
  await page.goto('/?seed=1&map=kotokoto');
  await ready(page);
  await page.waitForFunction(() => '__debug' in window);
  await page.evaluate(() => {
    type S = { maps: Record<string, { bossWins: number }> };
    (window as unknown as { __game: { getState(): { mutate(f: (s: S) => S): void } } }).__game.getState()
      .mutate((x) => ({ ...x, maps: { ...x.maps, yama: { ...x.maps.yama!, bossWins: 1 } } }));
  });
  await page.waitForFunction(() => '__buildSim' in window);
  await debug(page, 'at(30)');
  await expect.poll(() => town(page, (t) => t.snapshot().phase)).toBe('SESSION_END_INVASION');
  expect(await page.evaluate(() => (window as unknown as { __buildSim: { paused: boolean } }).__buildSim.paused)).toBe(true);
});

type Cam = { focusX: number; focusZ: number; panX: number; zoom: number; glide: unknown };
const cam = (page: Page) => page.evaluate(() => { const v = (window as unknown as { __view: Cam }).__view; return { x: v.focusX, z: v.focusZ, panX: v.panX, zoom: v.zoom, glide: !!v.glide }; });
/** 建築エリアを見ているところから始める */
async function atSite(page: Page) {
  await seed(page, SEED_CLEARED());
  await page.goto('/?seed=1&map=kotokoto');
  await ready(page);
  await page.waitForFunction(() => '__setCam' in window);
  await page.evaluate(() => (window as unknown as { __setCam(m: string): void }).__setCam('build'));
  await expect.poll(async () => (await cam(page)).x).toBeGreaterThan(40);
}

test('v6.6: 建築エリアを見ているときに怪獣が来たら、1回だけ街へカメラが動く。そのあとは自由に動かせる', async ({ page }) => {
  await atSite(page);
  await town(page, (t) => t.debugPhase('BOSS_INVASION'));
  await page.waitForTimeout(250);
  expect((await cam(page)).x).toBeGreaterThan(15); // 急に切りかわらない
  await expect.poll(async () => Math.abs((await cam(page)).x)).toBeLessThan(1);
  await expect.poll(async () => (await cam(page)).glide).toBe(false);
  // 自分で建築エリアへもどったら、街が壊れたあとも引きもどさない
  await page.mouse.move(1000, 600);
  await page.mouse.down();
  await page.mouse.move(300, 400, { steps: 12 });
  await page.mouse.up();
  await page.evaluate(() => (window as unknown as { __setCam(m: string): void }).__setCam('build'));
  await expect.poll(async () => (await cam(page)).x).toBeGreaterThan(40);
  await town(page, (t) => { t.speed = 6; });
  await expect.poll(() => town(page, (t) => t.snapshot().phase), { timeout: 20_000 }).toMatch(/DEVASTATED|RECOVERY/);
  await page.waitForTimeout(1500);
  expect((await cam(page)).x).toBeGreaterThan(40);
});

test('v6.6: カメラが街へ動いている途中でさわったら、そこで止まる。街を見ているときは動かない', async ({ page }) => {
  await atSite(page);
  await town(page, (t) => t.debugPhase('BOSS_INVASION'));
  await page.waitForFunction(() => { const v = (window as unknown as { __view: Cam }).__view; return v.glide && v.panX < 34; });
  await page.mouse.move(640, 300);
  await page.mouse.down();
  await page.mouse.up();
  const stopped = await cam(page);
  expect(stopped.glide).toBe(false);
  expect(stopped.panX).toBeGreaterThan(0.5);
  await page.waitForTimeout(1200);
  expect((await cam(page)).panX).toBe(stopped.panX);

  await page.evaluate(() => { (window as unknown as { __setCam(m: string): void }).__setCam('town'); Object.assign((window as unknown as { __view: Cam }).__view, { panX: 5, zoom: 1.4 }); });
  await expect.poll(async () => (await cam(page)).x).toBeLessThan(6);
  await town(page, (t) => t.debugPhase('BOSS_INVASION'));
  await page.waitForTimeout(800);
  expect(await cam(page)).toMatchObject({ panX: 5, zoom: 1.4, glide: false });
});

test('v6.6: つむ前のブロックの数と、大完成後の片づけを、開きなおしても正しく出す', async ({ page }) => {
  const s = { ...SEED_CLEARED(), builds: { unlocked: true, unlockCelebrated: true, works: {} } };
  await seed(page, s);
  await page.goto('/?debug&seed=1&map=minato');
  await ready(page);
  await openBuildByWorld(page);
  await page.getByTestId('buy-lot-open').click();
  await page.getByTestId('buy-lot-confirm').click();
  await expect(page.getByTestId('build-queue')).toHaveText(/^これから つむ ブロック \d+こ$/);
  const tidy = () => page.evaluate(() => (window as unknown as { __buildSim: { tidy: number } }).__buildSim.tidy);
  expect(await tidy()).toBe(0);
  // 運びこみ中のブロックも最後まで積んでから片づくので、早送りする
  await page.evaluate(() => { (window as unknown as { __buildSim: { speed: number } }).__buildSim.speed = 5; });
  await page.getByTestId('debug-toggle').click();
  await page.evaluate(() => (document.querySelector('[data-testid="debug-build-s3-minato-ship"]') as HTMLElement).click());
  await expect.poll(tidy, { timeout: 15_000 }).toBe(1);
  await page.goto('/?seed=1&map=minato');
  await ready(page);
  await page.waitForFunction(() => '__buildSim' in window);
  expect(await tidy()).toBe(1);
});
