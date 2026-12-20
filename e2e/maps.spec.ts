import { coins, debug, expect, open, phase, pick, ready, snap, test, toTop, town } from './helpers';

type W = { __game: { getState(): { save: { coins: number; session: { startedAt: number } | null; maps: Record<string, { phase: string; facilities: Record<string, number>; epoch: number }> } } }; __audio: { status: { playing: string | null; loaded: string[] } }; __clock: { shift(ms: number): void } };
const save = (page: import('@playwright/test').Page) => page.evaluate(() => (window as unknown as W).__game.getState().save);

test('TOPに4つのマップが並び、どれもはじめから選べる。選ぶまで30分は始まらない', async ({ page }) => {
  await page.goto('/?seed=1');
  await expect(page.getByTestId('top')).toBeVisible();
  for (const id of ['kotokoto', 'minato', 'sora', 'yama']) await expect(page.getByTestId(`map-${id}`)).toBeEnabled();
  await expect(page.locator('[data-testid^="map-"]')).toHaveCount(4);
  expect(await coins(page)).toBe(100);
  // 絵を描きおわったら、3Dの画面は残さない
  await expect(page.locator('[data-testid^="map-"] img')).toHaveCount(4, { timeout: 15_000 });
  await expect(page.locator('canvas')).toHaveCount(0);
  expect((await save(page)).session).toBeNull();
  await pick(page, 'minato');
  expect((await snap(page)).map).toBe('minato');
  expect((await save(page)).session).not.toBeNull();
});

test('マップを行き来しても、進み具合は別々に残り、コインと時間は共通', async ({ page }) => {
  await page.goto('/?seed=1');
  await pick(page, 'kotokoto');
  await page.waitForFunction(() => '__debug' in window);
  const started = (await save(page)).session!.startedAt;
  await debug(page, 'level("fire", 2)');
  await town(page, (t) => t.debugPhase('PEACEFUL'));
  await toTop(page);
  await expect(page.locator('canvas')).toHaveCount(0);
  await pick(page, 'minato');
  await expect.poll(() => phase(page)).toBe('INTRO');
  await page.waitForFunction(() => '__debug' in window);
  await debug(page, 'level("rescue", 1)');
  await town(page, (t) => t.debugPhase('DEVASTATED'));
  await page.getByTestId('goal').click({ force: true });
  await expect.poll(() => coins(page), { timeout: 20_000 }).toBe(110);
  await toTop(page);
  expect(await coins(page)).toBe(110);
  await pick(page, 'kotokoto');
  const s = await snap(page);
  expect(s).toMatchObject({ map: 'kotokoto', phase: 'PEACEFUL' }); expect(s.levels.fire).toBe(2);
  const d = await save(page);
  expect(d.session!.startedAt).toBe(started); expect(d.maps.minato!.facilities).toEqual({ rescue: 1 });
});

test('襲来や再戦の途中でも安全に出られ、開き直すとTOPから続きを選べる', async ({ page }) => {
  await open(page, 'minato');
  await expect.poll(() => phase(page), { timeout: 12_000 }).toBe('BOSS_INVASION');
  await toTop(page);
  await pick(page, 'minato');
  await expect.poll(() => phase(page)).toBe('DEVASTATED');
  await page.waitForFunction(() => '__debug' in window);
  await debug(page, 'maxAll()');
  await town(page, (t) => t.debugPhase('BOSS_BATTLE'));
  // 再戦のあいだは、ボタンではTOPへ出られない。ページを閉じて開き直すのは、いつでもできる
  await expect(page.getByTestId('to-top')).toHaveAttribute('aria-disabled', 'true');
  await page.waitForTimeout(1500);
  await page.goto('/?seed=1');
  await pick(page, 'minato');
  await expect.poll(() => phase(page)).toMatch(/RECOVERY|BOSS_READY|BOSS_BATTLE/);
  expect((await snap(page)).levels).toEqual({ fire: 3, rescue: 3, works: 3, guard: 3 });
});

test('移ると前のマップの音が止まり、新しいマップの曲だけが鳴る', async ({ page }) => {
  await page.goto('/?seed=1');
  const playing = () => page.evaluate(() => (window as unknown as W).__audio.status);
  await pick(page, 'kotokoto');
  await page.waitForFunction(() => '__audio' in window);
  await expect.poll(async () => (await playing()).playing, { timeout: 15_000 }).toBe('town');
  await toTop(page);
  await expect.poll(async () => (await playing()).playing, { timeout: 15_000 }).toBe('top');
  await pick(page, 'minato');
  await expect.poll(async () => (await playing()).playing, { timeout: 15_000 }).toBe('port');
  // 前のマップだけで使う音は、手放している
  const { loaded } = await playing();
  expect(loaded).toContain('se/shiphorn'); expect(loaded).not.toContain('se/train'); expect(loaded.filter((n) => n.startsWith('bgm/'))).toEqual(['bgm/port']);
});

test('TOPにいるあいだに30分たつと休憩になり、最後に遊んだマップだけが壊れる。どのマップにも入れない', async ({ page }) => {
  await open(page, 'kotokoto');
  await town(page, (t) => t.debugPhase('PEACEFUL'));
  await toTop(page);
  await pick(page, 'minato');
  await page.waitForFunction(() => '__debug' in window);
  await town(page, (t) => t.debugPhase('PEACEFUL'));
  await toTop(page);
  await page.evaluate(() => (window as unknown as W).__clock.shift(30 * 60_000));
  await expect(page.getByTestId('rest')).toBeVisible();
  await expect(page.locator('button:not([data-testid=adult])')).toHaveCount(0);
  expect((await save(page)).maps).toMatchObject({ minato: { phase: 'COOLDOWN' }, kotokoto: { phase: 'PEACEFUL' } });
  await page.goto('/?seed=1&map=kotokoto');
  await expect(page.getByTestId('rest')).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.evaluate(() => (window as unknown as W).__clock.shift(60 * 60_000));
  await pick(page, 'kotokoto');
  await expect.poll(() => phase(page)).toBe('PEACEFUL');
});

test('みなとタウン：救助艇を建てると桟橋に来て、海の事件を船が解決する', async ({ page }) => {
  await open(page, 'minato');
  await debug(page, 'level("rescue", 1)');
  await town(page, (t) => { t.debugPhase('PEACEFUL'); t.raise('swim'); });
  await expect.poll(async () => (await snap(page)).incidents.find((i) => i.kind === 'swim')?.unit, { timeout: 8000 }).toMatch(/^rescue-/);
  await expect.poll(async () => (await snap(page)).incidents.some((i) => i.kind === 'swim'), { timeout: 32_000 }).toBe(false);
  expect(await coins(page)).toBeGreaterThanOrEqual(110);
});

test('みなとタウン：タコポンとの再戦 → 海と陸のパレード → 平和な港', async ({ page }) => {
  await open(page, 'minato');
  await debug(page, 'maxAll()');
  await town(page, (t) => t.debugPhase('BOSS_READY'));
  await expect(page.getByTestId('goal')).toHaveAttribute('data-goal', 'boss');
  await page.getByTestId('goal').click({ force: true });
  await expect.poll(() => phase(page)).toBe('BOSS_BATTLE');
  await town(page, (t) => { t.speed = 6; });
  await expect.poll(() => phase(page), { timeout: 30_000 }).toBe('VICTORY_PARADE');
  await expect.poll(() => phase(page), { timeout: 25_000 }).toBe('PEACEFUL');
  await ready(page);
});

test('4つのマップを続けて行き来しても、進み具合・時間・コインが混ざらない', async ({ page }) => {
  await page.goto('/?seed=1');
  const names = { kotokoto: 'hospital', minato: 'guard', sora: 'control', yama: 'railway' };
  for (const [id, f] of Object.entries(names)) {
    await pick(page, id);
    await page.waitForFunction(() => '__debug' in window);
    await debug(page, `level("${f}", 1)`);
    await toTop(page);
    await expect(page.locator('canvas')).toHaveCount(0);
  }
  const s = await save(page);
  for (const [id, f] of Object.entries(names)) expect(s.maps[id]!.facilities).toEqual({ [f]: 1 });
  expect(s.coins).toBe(100);
  await pick(page, 'sora');
  expect((await snap(page)).levels.control).toBe(1);
});

test('そらタウン：飛行機が飛び立ち、滑走路のひびで止まり、直すとまた飛ぶ', async ({ page }) => {
  await open(page, 'sora');
  await debug(page, 'maxAll()');
  await town(page, (t) => { t.debugPhase('PEACEFUL'); t.speed = 4; });
  const flying = () => page.evaluate('__town.air.planes.some((a) => a.state === "TAKEOFF")');
  await expect.poll(flying, { timeout: 25_000, intervals: [100] }).toBe(true);
  // 飛行機が通りすぎるまで、ひびは入らない
  await expect.poll(() => town(page, (t) => !!t.raise('runway')), { timeout: 15_000 }).toBe(true);
  await expect.poll(() => page.evaluate('__town.air.field.runway')).toBe(false);
  await expect.poll(() => page.evaluate('__town.air.field.runway'), { timeout: 20_000 }).toBe(true);
  await expect.poll(flying, { timeout: 25_000, intervals: [100] }).toBe(true);
});

test('そらタウン：30分で大きな鳥が来て休憩になり、明けるとこわれた空港から始まる', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page, 'sora');
  await debug(page, 'maxAll()');
  await town(page, (t) => t.debugPhase('PEACEFUL'));
  await debug(page, 'at(30)');
  await expect.poll(() => phase(page)).toBe('SESSION_END_INVASION');
  await town(page, (t) => { t.speed = 6; });
  await expect(page.getByTestId('rest')).toBeVisible({ timeout: 20_000 });
  for (const id of ['kotokoto', 'minato', 'sora', 'yama']) {
    await page.goto(`/?seed=1&map=${id}`);
    await expect(page.getByTestId('rest')).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
  }
  await page.evaluate(() => (window as unknown as W).__clock.shift(60 * 60_000));
  await pick(page, 'sora');
  await expect.poll(() => phase(page)).toBe('DEVASTATED');
  expect((await snap(page)).levels).toEqual({ fire: 3, rescue: 3, works: 3, control: 3 });
});

test('そらタウン：ソラポッポとの再戦 → 地上のパレードと航空ショー → 平和な空港', async ({ page }) => {
  test.setTimeout(80_000);
  await open(page, 'sora');
  await debug(page, 'maxAll()');
  await town(page, (t) => t.debugPhase('BOSS_READY'));
  await expect(page.getByTestId('goal')).toHaveAttribute('data-goal', 'boss');
  await page.getByTestId('goal').click({ force: true });
  await expect.poll(() => phase(page)).toBe('BOSS_BATTLE');
  await town(page, (t) => { t.speed = 6; });
  await expect.poll(() => phase(page), { timeout: 30_000 }).toBe('VICTORY_PARADE');
  await expect.poll(() => page.evaluate('!!__town.air.show')).toBe(true);
  await expect.poll(() => phase(page), { timeout: 25_000 }).toBe('PEACEFUL');
  await ready(page);
});

test('やまタウン：線路のひびで列車が待ち、直すとまた走りだす。作業車は線路を通って行く', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page, 'yama');
  await debug(page, 'maxAll()');
  await town(page, (t) => { t.debugPhase('PEACEFUL'); t.speed = 4; });
  const running = () => page.evaluate('__town.railway.trains.some((t) => t.speed > 1)');
  await expect.poll(running, { timeout: 25_000, intervals: [100] }).toBe(true);
  // 列車が通りすぎるまで、ひびは入らない
  await expect.poll(() => town(page, (t) => !!t.raise('track')), { timeout: 15_000 }).toBe(true);
  // 区間の通行止めは、次のコマで反映される
  await expect.poll(() => page.evaluate('__town.railway.field.open.every(Boolean)'), { timeout: 5_000, intervals: [50] }).toBe(false);
  await expect.poll(() => page.evaluate('__town.railway.cars.some((c) => c.state !== "home")'), { timeout: 15_000, intervals: [100] }).toBe(true);
  await expect.poll(() => page.evaluate('__town.railway.field.open.every(Boolean)'), { timeout: 25_000 }).toBe(true);
  await expect.poll(running, { timeout: 25_000, intervals: [100] }).toBe(true);
});

test('やまタウン：30分でヤマゴロンが来て休憩になり、明けるとこわれた山の町から始まる', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page, 'yama');
  await debug(page, 'maxAll()');
  await town(page, (t) => t.debugPhase('PEACEFUL'));
  await debug(page, 'at(30)');
  await expect.poll(() => phase(page)).toBe('SESSION_END_INVASION');
  await town(page, (t) => { t.speed = 6; });
  await expect(page.getByTestId('rest')).toBeVisible({ timeout: 20_000 });
  await page.goto('/?seed=1&map=sora');
  await expect(page.getByTestId('rest')).toBeVisible();
  await page.evaluate(() => (window as unknown as W).__clock.shift(60 * 60_000));
  await pick(page, 'yama');
  await expect.poll(() => phase(page)).toBe('DEVASTATED');
  expect((await snap(page)).levels).toEqual({ fire: 3, rescue: 3, works: 3, railway: 3 });
});

test('やまタウン：ヤマゴロンとの再戦 → 鉄道のパレード → 平和な山の町', async ({ page }) => {
  test.setTimeout(80_000);
  await open(page, 'yama');
  await debug(page, 'maxAll()');
  await town(page, (t) => t.debugPhase('BOSS_READY'));
  await expect(page.getByTestId('goal')).toHaveAttribute('data-goal', 'boss');
  await page.getByTestId('goal').click({ force: true });
  await expect.poll(() => phase(page)).toBe('BOSS_BATTLE');
  await town(page, (t) => { t.speed = 6; });
  await expect.poll(() => phase(page), { timeout: 30_000 }).toBe('VICTORY_PARADE');
  await expect.poll(() => page.evaluate('__town.railway.festive && __town.ropeway.festive')).toBe(true);
  await expect.poll(() => phase(page), { timeout: 25_000 }).toBe('PEACEFUL');
  expect(await page.evaluate('__town.railway.festive')).toBe(false);
  await ready(page);
});
