import { expect, test as base, type Page } from '@playwright/test';

/** どのテストでも、未処理のエラーと外部への通信がないことを確かめる */
export const test = base.extend<{ guard: void }>({
  guard: [async ({ page, baseURL }, use) => {
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
    page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && !r.url().startsWith(baseURL!)) problems.push(`external: ${r.url()}`); });
    await use();
    expect(problems).toEqual([]);
  }, { auto: true }],
});
export { expect };

export async function open(page: Page, query = '') {
  await page.goto(`/${query}`);
  await expect(page.locator('.app[data-ready=true]')).toBeVisible({ timeout: 30_000 });
}
export const coins = (page: Page) => page.getByTestId('coins').getAttribute('data-value').then(Number);

type Town = {
  trigger(k: string): boolean; topple(id: string): boolean; director: { auto: boolean };
  snapshot(): { time: number; major: string | null; minor: string | null; animal: { phase: string; act: string } | null; props: Record<string, string>; upgrades: string[]; vehicles: number; mission: string | null };
};
export const town = <T>(page: Page, fn: (t: Town) => T) =>
  page.evaluate(`(${fn.toString()})(window.__town)`) as Promise<T>;
/** 街の中の物を、実際に画面上でタップする */
export async function tapThing(page: Page, id: string) {
  const p = (await page.evaluate((i) => (window as unknown as { __locate(s: string): { x: number; y: number } | null }).__locate(i), id))!;
  expect(p).not.toBeNull();
  await page.mouse.click(p.x, p.y);
}
