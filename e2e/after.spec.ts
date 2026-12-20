import { coins, debug, expect, open, phase, pick, ready, snap, test, toTop, town } from './helpers';

const setSpeed = (n: number) => `window.__town.speed = ${n}`;

test('休憩が明けると、平和なマップにボスがもう1回だけ来る。施設はそのままで、開き直しても重ならない', async ({ page }) => {
  await open(page, 'minato');
  await debug(page, 'maxAll()');
  await town(page, (t) => t.debugPhase('PEACEFUL'));
  // みなとは、もう追い返したことがある。最後に遊ぶのは、ことこと
  await page.evaluate('__game.getState().patchMap({ bossWins: 1 })');
  await toTop(page); await pick(page, 'kotokoto');
  await debug(page, 'at(30)');
  await expect(page.getByTestId('rest')).toBeVisible({ timeout: 60_000 });
  await page.evaluate('__clock.shift(60 * 60000)');
  await pick(page, 'minato');
  // 来る前に、平和な街を眺める時間がある
  expect(await phase(page)).toBe('PEACEFUL');
  await page.evaluate(setSpeed(4));
  await expect.poll(() => phase(page), { timeout: 60_000 }).toBe('BOSS_INVASION');
  // 登場したところで開き直すと、同じ襲来の続きから。もう一度は来ない
  await page.reload(); await ready(page);
  expect(await phase(page)).toBe('BOSS_INVASION'); await page.evaluate(setSpeed(4));
  await expect.poll(() => phase(page), { timeout: 30_000 }).toBe('DEVASTATED');
  const s = await snap(page);
  expect(s.levels).toEqual({ fire: 3, rescue: 3, works: 3, guard: 3 });
  expect(await page.evaluate('__game.getState().save.maps.minato.back')).toBe(false);
  await expect(page.getByTestId('goal')).toBeVisible();
});

test('平和な街の「おてつだい」を押すと、働く車が来て、30コインもらえる', async ({ page }) => {
  await open(page);
  await debug(page, 'maxAll()');
  await town(page, (t) => t.debugPhase('PEACEFUL'));
  await page.evaluate(setSpeed(3));
  const goal = page.locator('[data-testid=goal][data-goal=job]');
  await expect(goal).toBeVisible({ timeout: 60_000 });
  await expect(goal).toContainText('おてつだい');
  const before = await coins(page);
  await goal.click();
  await expect.poll(() => coins(page), { timeout: 60_000 }).toBeGreaterThanOrEqual(before + 30);
});
