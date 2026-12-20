import type { Browser, Page } from '@playwright/test';
import { coins, debug, expect, open, phase, pick, snap, tapThing, test, toTop, town } from './helpers';

/** v6.9：実際に遊んで見つかった困りごと。カメラ・画面の拡大・見せ場の保存・報酬 */
interface View { yaw: number; zoom: number; panX: number; panZ: number; focusX: number; focusZ: number }
const view = (page: Page) => page.evaluate(() => { const v = (window as unknown as { __view: View }).__view; return { yaw: v.yaw, zoom: v.zoom, panX: v.panX, panZ: v.panZ, fx: v.focusX, fz: v.focusZ }; });
const locate = (page: Page, id: string) => page.evaluate((i) => (window as unknown as { __locate(s: string): { x: number; y: number } | null }).__locate(i), id);
interface Save { coins: number; maps: Record<string, Record<string, unknown>>; session: Record<string, unknown> }
type Win = { __game: { getState(): { save: Save; mutate(fn: (s: Save) => Save): void } } };
const map = (page: Page, id = 'kotokoto') => page.evaluate((i) => (window as unknown as Win).__game.getState().save.maps[i]!, id);
const patch = (page: Page, p: Record<string, unknown>, id = 'kotokoto') => page.evaluate(([i, q]) => (window as unknown as Win).__game.getState().mutate((s) => ({ ...s, maps: { ...s.maps, [i]: { ...s.maps[i]!, ...q } } })), [id, p] as const);
const settle = (page: Page) => page.waitForTimeout(700);

async function phone(browser: Browser, baseURL: string | undefined) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, baseURL }), page = await c.newPage(), cdp = await c.newCDPSession(page);
  type P = [number, number];
  /** 2本の指を、a から b へ動かす */
  const two = async (a: [P, P], b: [P, P], lift = 2) => {
    const at = (k: number) => [0, 1].map((i) => ({ x: a[i]![0] + (b[i]![0] - a[i]![0]) * k, y: a[i]![1] + (b[i]![1] - a[i]![1]) * k, id: i }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
    for (let k = 1; k <= 12; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(k / 12) });
    if (lift === 2) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  return { c, page, cdp, two };
}

test('スマートフォン：ひねると回り、つまむと大きさだけ、1本指では移動だけ。回したあとも指についてきて、物を押せる', async ({ browser, baseURL }) => {
  const { c, page, cdp, two } = await phone(browser, baseURL);
  await open(page); await town(page, (t) => t.debugPhase('DEVASTATED')); await page.waitForTimeout(3600);
  const a = await view(page);
  // ほぼまっすぐつまむ：大きさだけが変わる
  await two([[195, 400], [195, 500]], [[190, 350], [200, 550]]); await settle(page);
  const b = await view(page); expect(b.zoom).toBeGreaterThan(a.zoom * 1.3); expect(b.yaw).toBe(a.yaw);
  // 同じ幅のまま、時計まわりに90度ひねる
  const ring = (d: number): [number, number][] => [0, Math.PI].map((o) => [195 + Math.cos(d + o) * 70, 450 + Math.sin(d + o) * 70]);
  const twist = async (from: number, to: number) => { const at = (d: number) => ring(d).map(([x, y], id) => ({ x, y, id })); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from) }); for (let k = 1; k <= 20; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(from + ((to - from) * k) / 20) }); };
  await twist(0, Math.PI / 2);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await settle(page);
  const r = await view(page); expect(r.yaw - b.yaw).toBeGreaterThan(1.2); expect(r.yaw - b.yaw).toBeLessThan(1.6); expect(Math.abs(r.zoom - b.zoom)).toBeLessThan(0.02);
  // 1本指で右下へ動かすと、街も同じだけ右下へ動く
  const p = (await locate(page, 'fac:fire'))!;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 500 }] });
  for (let k = 1; k <= 10; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200 + k * 4, y: 500 + k * 5 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await settle(page); await settle(page);
  const q = (await locate(page, 'fac:fire'))!, d = await view(page);
  expect(q.x - p.x).toBeGreaterThan(18); expect(q.x - p.x).toBeLessThan(44); expect(q.y - p.y).toBeGreaterThan(24); expect(q.y - p.y).toBeLessThan(55); expect(d.yaw).toBe(r.yaw); expect(d.zoom).toBe(r.zoom);
  // もとに戻すと、位置・向き・大きさがそろって戻る
  await page.getByTestId('view-reset').tap(); await expect(page.getByTestId('view-reset')).toHaveCount(0, { timeout: 6000 });
  await expect.poll(async () => { const v = await view(page); return [Math.abs(v.yaw) < 0.01, Math.abs(v.zoom - 1) < 0.01, Math.hypot(v.panX, v.panZ) < 0.01]; }).toEqual([true, true, true]);
  // 回した向きのまま、困っている人をタップできる
  await page.getByTestId('turn-right').tap(); await page.getByTestId('turn-right').tap(); await page.getByTestId('turn-right').tap(); await settle(page); await settle(page);
  expect((await view(page)).yaw).toBeCloseTo((Math.PI * 3) / 4); await tapThing(page, `inc:${(await snap(page)).goal!.id}`);
  await expect.poll(() => coins(page), { timeout: 20_000 }).toBeGreaterThanOrEqual(110);
  await c.close();
});

test('スマートフォン：ボタンやTOPの上で2本指を使っても、ページは拡大されず、上のコインと時計が見えている', async ({ browser, baseURL }) => {
  const { c, page, cdp } = await phone(browser, baseURL);
  const pinch = async (x: number, y: number) => { await cdp.send('Input.synthesizePinchGesture', { x, y, scaleFactor: 1.8, relativeSpeed: 900, gestureSourceType: 'touch' }); return page.evaluate(() => visualViewport!.scale); };
  await page.goto('/?seed=1'); await expect(page.getByTestId('top')).toBeVisible();
  for (const [x, y] of [[100, 420], [195, 815], [349, 41]] as const) expect(await pinch(x, y)).toBe(1);
  await open(page); await town(page, (t) => t.debugPhase('DEVASTATED')); await expect(page.getByTestId('goal')).toBeVisible();
  for (const [x, y] of [[195, 790], [45, 790], [349, 41], [195, 420]] as const) expect(await pinch(x, y)).toBe(1);
  // 端末の設定などで、それでも拡大されたとき：見えている範囲に、いつもの大きさで並ぶ
  await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1.7 });
  await page.evaluate(() => visualViewport!.dispatchEvent(new Event('resize'))); await expect(page.locator('.ui')).toHaveAttribute('data-zoomed', 'true');
  for (const id of ['coins', 'clock', 'settings', 'to-top', 'goal']) {
    const b = await page.evaluate((i) => { const v = visualViewport!, r = document.querySelector(`[data-testid=${i}]`)!.getBoundingClientRect(); return { x: (r.left - v.offsetLeft) * v.scale, y: (r.top - v.offsetTop) * v.scale, r: (r.right - v.offsetLeft) * v.scale, b: (r.bottom - v.offsetTop) * v.scale }; }, id);
    expect(b.x, id).toBeGreaterThanOrEqual(0); expect(b.y, id).toBeGreaterThanOrEqual(0); expect(b.r, id).toBeLessThanOrEqual(391); expect(b.b, id).toBeLessThanOrEqual(845);
  }
  await c.close();
});

test('パソコン：右ドラッグとShiftドラッグで回り、左ドラッグとホイールは今までどおり。再戦では正面に戻る', async ({ page }) => {
  await open(page); await town(page, (t) => t.debugPhase('PEACEFUL'));
  const drag = async (button: 'left' | 'right') => { await page.mouse.move(640, 400); await page.mouse.down({ button }); await page.mouse.move(760, 400, { steps: 8 }); await page.mouse.up({ button }); };
  await drag('right'); const a = await view(page); expect(a.yaw).toBeCloseTo(-0.84, 1); expect([a.panX, a.panZ, a.zoom]).toEqual([0, 0, 1]);
  await page.keyboard.down('Shift'); await drag('left'); await page.keyboard.up('Shift'); const b = await view(page); expect(b.yaw).toBeCloseTo(-1.68, 1); expect(b.panX).toBe(0);
  await drag('left'); const d = await view(page); expect(d.yaw).toBe(b.yaw); expect(Math.hypot(d.panX, d.panZ)).toBeGreaterThan(2);
  await page.mouse.wheel(0, -300); const z = await view(page); expect(z.zoom).toBeGreaterThan(1.3); expect(z.yaw).toBe(b.yaw);
  // 何周しても、巻きもどさずに、近いほうの正面へ
  for (let i = 0; i < 10; i++) await page.getByTestId('turn-left').click();
  await town(page, (t) => t.debugPhase('BOSS_BATTLE')); await page.waitForTimeout(2200);
  const e = await view(page); expect(Math.abs(Math.sin(e.yaw))).toBeLessThan(0.01); expect(Math.cos(e.yaw)).toBeGreaterThan(0.99); expect(e.zoom).toBeGreaterThan(1.3);
});

test('再戦・必殺技・パレードのあいだはTOPへ移れず、理由が出る。勝った直後に開き直しても、もう戦わずにパレードから', async ({ page }) => {
  test.setTimeout(90_000);
  await open(page); await debug(page, 'maxAll()'); await patch(page, { phase: 'BOSS_READY' }); await page.goto('/?seed=1'); await pick(page, 'kotokoto');
  expect(await page.getByTestId('to-top').getAttribute('aria-disabled')).toBe('false');
  await page.getByTestId('goal').click({ force: true }); await expect.poll(() => phase(page)).toBe('BOSS_BATTLE');
  const button = page.getByTestId('to-top'); await expect(button).toHaveAttribute('aria-disabled', 'true');
  await button.click({ force: true }); await expect(page.getByTestId('wait-tip')).toContainText('おいかえしてからね'); await page.waitForTimeout(600); await expect(page.getByTestId('top')).toHaveCount(0);
  await town(page, (t) => { t.speed = 6; }); await expect(page.locator('.btn.special')).toBeVisible({ timeout: 30_000 }); await page.getByTestId('goal').click({ force: true });
  await expect.poll(async () => (await map(page)).phase, { timeout: 20_000, intervals: [60] }).toBe('VICTORY_PARADE');
  expect(await phase(page)).toBe('BOSS_BATTLE'); const wins = (await map(page)).bossWins, had = await coins(page);
  await page.reload(); await pick(page, 'kotokoto'); expect(await phase(page)).toBe('VICTORY_PARADE');
  const chip = page.getByTestId('prize'); await expect(chip).toContainText('+100'); await expect(chip).toHaveAttribute('data-got', 'false');
  await button.click({ force: true }); await expect(page.getByTestId('wait-tip')).toContainText('パレードを');
  await town(page, (t) => { t.speed = 4; }); await expect(chip).toHaveAttribute('data-got', 'true', { timeout: 40_000 }); await expect(chip).toContainText('パレードボーナス！');
  await expect.poll(() => phase(page), { timeout: 10_000 }).toBe('PEACEFUL'); await expect(button).toHaveAttribute('aria-disabled', 'false');
  expect((await map(page)).bossWins).toBe(wins); expect(await coins(page)).toBe(had + 100);
  await toTop(page); await pick(page, 'kotokoto'); expect(await phase(page)).toBe('PEACEFUL');
});

test('いたずらの前の ねこ・いぬ・どろぼうをタップすると、20コイン。連打しても1回だけ', async ({ page }) => {
  await open(page); await town(page, (t) => t.debugPhase('PEACEFUL')); await patch(page, { jobIn: 900 }); await page.reload(); await page.waitForFunction(() => '__town' in window && !!document.querySelector('.app[data-ready=true]'));
  for (const who of ['cat', 'dog', 'rascal'] as const) {
    const had = await coins(page), id = who === 'rascal' ? 'rascal' : 'animal';
    await expect.poll(() => page.evaluate((w) => (window as unknown as { __town: { debugCaller(w: string): boolean } }).__town.debugCaller(w), who), { timeout: 15_000 }).toBe(true);
    await expect.poll(async () => { const p = await locate(page, id); return !!p && p.x > 60 && p.x < 1150 && p.y > 90 && p.y < 650; }, { timeout: 10_000, intervals: [50] }).toBe(true);
    for (let n = 0; n < 4; n++) { const p = await locate(page, id); if (p) await page.mouse.click(p.x, p.y); }
    await expect.poll(() => coins(page)).toBe(had + 20); await page.waitForTimeout(400); expect(await coins(page), who).toBe(had + 20);
    await expect.poll(() => page.evaluate((i) => (window as unknown as { __town: Record<string, unknown> }).__town[i], id), { timeout: 25_000 }).toBeNull();
  }
});

test('メタルボス：待っている街のカードは「たいへん！」。着くと現れ、暴れる途中で出ても続きから。ゲージは銀色', async ({ page }) => {
  await open(page, 'minato'); await debug(page, 'maxAll()'); await patch(page, { bossWins: 1, phase: 'PEACEFUL', raid: 'metal', paradeDone: true }, 'minato');
  await page.goto('/?seed=1'); await expect(page.getByTestId('map-minato').locator('.badge')).toBeVisible();
  await pick(page, 'minato'); await expect.poll(() => phase(page), { timeout: 8000 }).toBe('BOSS_INVASION'); await expect(page.getByTestId('metal-banner')).toBeVisible();
  const m = await map(page, 'minato'), all = (m.open as string[]).length; expect(m).toMatchObject({ metal: true, raid: null }); expect((m.left as string[]).length).toBe(all);
  await expect.poll(async () => ((await map(page, 'minato')).left as string[]).length, { timeout: 25_000 }).toBeLessThan(all); const left = ((await map(page, 'minato')).left as string[]).length; expect(left).toBeGreaterThan(0);
  await toTop(page); await pick(page, 'minato'); expect(await phase(page)).toBe('BOSS_INVASION'); expect((await snap(page)).incidents.length).toBeGreaterThanOrEqual(all - left);
  await town(page, (t) => { t.speed = 6; }); await expect.poll(() => phase(page), { timeout: 20_000 }).toBe('DEVASTATED'); expect((await snap(page)).incidents.filter((i) => i.id.includes('|m'))).toHaveLength(all);
  await page.evaluate(() => { const t = (window as unknown as { __town: { metal: boolean; debugPhase(p: string): void } }).__town; t.metal = true; t.debugPhase('BOSS_BATTLE'); });
  await expect(page.getByTestId('power')).toHaveAttribute('data-metal', 'true');
});

test('おとなの30分延長：休憩の画面だけに、小さく出る。かけ算に答えると遊べて、次の休憩では出ない', async ({ page }) => {
  await open(page); await town(page, (t) => t.debugPhase('PEACEFUL')); await expect(page.getByTestId('adult')).toHaveCount(0);
  const toRest = async () => { await debug(page, 'at(30)'); await page.waitForTimeout(700); await town(page, (t) => { t.speed = 8; }); await expect(page.getByTestId('rest')).toBeVisible({ timeout: 20_000 }); };
  await toRest(); const had = (await page.evaluate(() => (window as unknown as Win).__game.getState().save)).coins;
  await page.getByTestId('adult').click(); await page.getByTestId('extend').click();
  const quiz = page.getByTestId('quiz'), answer = async () => String(Number(await quiz.getAttribute('data-a')) * Number(await quiz.getAttribute('data-b'))), type = async (s: string) => { for (const c of s) await page.getByTestId(`key-${c}`).click(); };
  await type((await answer()) === '11' ? '12' : '11'); await expect(page.getByTestId('rest')).toBeVisible(); await expect(quiz.locator('output')).toHaveText('　');
  await type(await answer()); await expect(page.getByTestId('top')).toBeVisible();
  const s = await page.evaluate(() => (window as unknown as Win).__game.getState().save); expect(s.session).toMatchObject({ extended: true, ended: false, warned: false }); expect(s.coins).toBe(had);
  await pick(page, 'kotokoto'); expect(await phase(page)).toMatch(/DEVASTATED|RECOVERY/);
  await toRest(); await expect(page.getByTestId('adult')).toHaveCount(0); await page.reload(); await expect(page.getByTestId('rest')).toBeVisible(); await expect(page.getByTestId('adult')).toHaveCount(0);
});
