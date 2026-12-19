import { coins, debug, expect, open, phase, ready, snap, tapThing, test, town } from './helpers';

test('初回起動：平和な街に100コイン。何もしなくてもボスが来て、街が壊れる', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('gift')).toBeVisible();
  expect(await coins(page)).toBe(100);
  expect((await snap(page)).levels).toEqual({ fire: 0, hospital: 0, works: 0, police: 0 });
  await expect(page.getByTestId('goal')).toBeHidden();
  await expect.poll(() => phase(page), { timeout: 12_000 }).toBe('BOSS_INVASION');
  await expect.poll(() => phase(page), { timeout: 24_000 }).toBe('DEVASTATED');
  const s = await snap(page);
  expect(s.standing).toBe(1);
  expect(s.goal!.type).toBe('rescue');
  await expect(page.getByTestId('goal')).toHaveAttribute('data-goal', 'rescue');
});

test('人をタップして助け、ボタンで建物を直し、施設を建てると車が来て、強くもできる', async ({ page }) => {
  await open(page);
  await town(page, (t) => t.debugPhase('DEVASTATED'));
  const first = (await snap(page)).goal!;
  await page.waitForTimeout(300);
  await tapThing(page, `inc:${first.id}`);
  await expect.poll(() => coins(page), { timeout: 20_000 }).toBe(110);
  expect((await snap(page)).standing).toBe(2);
  const goal = page.getByTestId('goal');
  await expect(goal).toHaveAttribute('data-goal', 'repair');
  await goal.click({ force: true });
  await expect.poll(() => coins(page), { timeout: 25_000 }).toBe(120);
  // 予定地が光る → 開く → 建てる
  await expect(goal).toHaveAttribute('data-goal', 'build', { timeout: 10_000 });
  // 「たてる」が縦長につぶれず、文字が1行に収まっている
  const box = (await goal.boundingBox())!;
  expect(box.width).toBeGreaterThan(box.height * 1.6);
  expect((await goal.locator('span').boundingBox())!.height).toBeLessThan(36);
  await goal.click({ force: true });
  await expect(page.getByTestId('facility')).toBeVisible();
  await page.getByTestId('buy').click();
  await expect(page.getByTestId('facility')).toBeHidden();
  expect(await coins(page)).toBe(90);
  const id = Object.entries((await snap(page)).levels).find(([, n]) => n === 1)![0];
  await expect.poll(async () => (await snap(page)).units.length, { timeout: 8000 }).toBe(1);
  // 街の中の施設を、じかにタップしても開ける
  await page.waitForTimeout(3000);
  await tapThing(page, `fac:${id}`);
  await page.getByTestId('buy').click();
  expect(await coins(page)).toBe(40);
  await expect.poll(async () => (await snap(page)).levels[id]).toBe(2);
  await page.reload(); await ready(page);
  expect(await coins(page)).toBe(40);
  expect((await snap(page)).levels[id]).toBe(2);
});

test('施設の車が、現場へ行って事件を解決する', async ({ page }) => {
  await open(page);
  await debug(page, 'level("fire", 1)');
  await town(page, (t) => { t.debugPhase('PEACEFUL'); t.raise('fire'); });
  await expect.poll(async () => (await snap(page)).incidents.find((i) => i.kind === 'fire')?.unit, { timeout: 8000 }).toBe('fire-1-0');
  await expect.poll(async () => (await snap(page)).incidents.some((i) => i.kind === 'fire' && i.unit === 'fire-1-0'), { timeout: 32_000 }).toBe(false);
  expect(await coins(page)).toBeGreaterThanOrEqual(110);
});

test('コインが足りないと建てられない', async ({ page }) => {
  await open(page);
  await debug(page, 'level("works", 2)');
  await town(page, (t) => t.debugPhase('PEACEFUL'));
  await page.evaluate(() => (window as unknown as { __game: { getState(): { mutate(f: (s: object) => object): void; openFacility(id: string): void } } }).__game.getState().mutate((s) => ({ ...s, coins: 69 })));
  await page.waitForTimeout(300);
  await tapThing(page, 'fac:works');
  await expect(page.getByTestId('buy')).toHaveAttribute('aria-disabled', 'true');
  await page.getByTestId('buy').click({ force: true });
  expect(await coins(page)).toBe(69);
  expect((await snap(page)).levels.works).toBe(2);
});

test('再戦 → 攻撃 → 必殺技 → 勝利。連打しても必殺技は1回だけ', async ({ page }) => {
  await open(page);
  await debug(page, 'maxAll()');
  await town(page, (t) => t.debugPhase('BOSS_BATTLE'));
  const goal = page.getByTestId('goal');
  const left = async () => Number(await page.getByTestId('power').getAttribute('data-left'));
  await expect(goal).toHaveText('こうげき！');
  await expect.poll(left, { timeout: 25_000 }).toBeLessThan(0.97);
  await town(page, (t) => (t as unknown as { debugBattle(w: string): void }).debugBattle('ready'));
  await expect(goal).toHaveText('ひっさつわざ！');
  await goal.dblclick({ force: true });
  await expect(page.getByTestId('finale')).toBeVisible();
  // 必殺技のあいだは、ボタンを出さない
  await expect(goal).toBeHidden();
  await expect.poll(left, { timeout: 10_000 }).toBe(0);
  await expect.poll(() => phase(page), { timeout: 25_000 }).toBe('VICTORY_PARADE');
  expect((await snap(page) as unknown as { bossWins: number }).bossWins).toBe(1);
  await expect(page.getByTestId('power')).toBeHidden();
});

test('再戦 → 攻撃 → 勝利パレード → 平和な街', async ({ page }) => {
  await open(page);
  await debug(page, 'maxAll()');
  await town(page, (t) => t.debugPhase('BOSS_READY'));
  const goal = page.getByTestId('goal');
  await expect(goal).toHaveAttribute('data-goal', 'boss');
  await goal.click({ force: true });
  await expect.poll(() => phase(page)).toBe('BOSS_BATTLE');
  await expect(page.getByTestId('power')).toBeVisible();
  await expect(goal).toHaveAttribute('data-goal', 'attack');
  await goal.click({ force: true });
  await town(page, (t) => { t.speed = 6; });
  await expect.poll(() => phase(page), { timeout: 25_000 }).toBe('VICTORY_PARADE');
  await expect.poll(async () => (await snap(page)).parade ?? 0, { timeout: 10_000 }).toBeGreaterThan(0.1);
  await expect.poll(() => phase(page), { timeout: 20_000 }).toBe('PEACEFUL');
  await expect(page.getByTestId('power')).toBeHidden();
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
  await expect.poll(() => audio.filter((a) => a.startsWith('200') && !a.includes('voice/')).length).toBe(30);
  // 声は、このマップだけのものを先に読む。共通の声は、使うときに1つずつ
  expect(audio.filter((a) => a.includes('voice/')).every((a) => a.startsWith('200 voice/kotokoto/'))).toBe(true);
  expect(audio).toContain('200 bgm/town.mp3');
  // 戦いの音は、再戦の準備ができてから読む
  expect(audio.some((a) => a.includes('se/bigboom'))).toBe(false);
  await debug(page, 'maxAll()');
  await town(page, (t) => t.debugPhase('BOSS_READY'));
  await expect.poll(() => ['zap', 'beam', 'jetwater', 'boom', 'bigboom', 'shockwave', 'charge', 'finisher'].filter((n) => audio.includes(`200 se/${n}.mp3`)).length).toBe(8);
});

test('記録の初期化は、長押ししたときだけ', async ({ page }) => {
  await open(page);
  await debug(page, 'level("fire", 2)');
  await page.getByTestId('settings').click();
  await page.getByText('おうちの かたへ').click();
  const b = page.getByTestId('reset');
  await b.click();
  await page.waitForTimeout(300);
  expect((await snap(page)).levels.fire).toBe(2);
  await b.hover();
  await page.mouse.down();
  await page.waitForTimeout(3300);
  await page.mouse.up();
  await ready(page);
  await expect.poll(async () => (await snap(page)).levels.fire).toBe(0);
  expect(await coins(page)).toBe(100);
});

test('壊れたセーブでも起動し、旧版のセーブは引きつぐ', async ({ page, context }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', '1'); localStorage.setItem('kotokoto-town:save', '{broken'); } });
  await open(page);
  expect(await coins(page)).toBe(100);
  await page.evaluate(() => localStorage.setItem('kotokoto-town:save', JSON.stringify({ version: 1, coins: 70, lastGrant: '2020-01-01', upgrades: ['fire_heli', 'park_ferris'], sound: { muted: true, bgm: 0.6, se: 0.8 } })));
  await page.reload(); await ready(page);
  // 70 + 差額50 + きょうの100
  expect(await coins(page)).toBe(220);
  expect((await snap(page)).levels.fire).toBe(3);
  await page.reload(); await ready(page);
  expect(await coins(page)).toBe(220);
  void context;
});
