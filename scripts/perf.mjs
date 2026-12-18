#!/usr/bin/env node
// 性能の実測。先に npm run build && npm run build:e2e。
//   node scripts/perf.mjs pc      表示時間と、場面ごとのfps（約45秒）。ほかの重い処理と同時に動かさないこと
//   node scripts/perf.mjs phone   同じ測定を、スマートフォン相当で
//   node scripts/perf.mjs memory  30分・120分続けて遊んだときのメモリと、休憩中の負荷（約30秒）。ほかの検証と並行してよい
// 引数なしなら、全部を順番に測る。
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { readdirSync, readFileSync, statSync } from 'node:fs';

const mode = process.argv[2];
const port = mode === 'memory' ? 4284 : 4184;
const servers = [['dist', port - 1], ['dist-e2e', port]].map(([d, p]) => spawn('node', ['scripts/serve.mjs', d, p], { stdio: 'ignore' }));
await new Promise((r) => setTimeout(r, 600));
const gz = readdirSync('dist/assets').filter((f) => !f.startsWith('FacilityPanel')).reduce((a, f) => a + gzipSync(readFileSync(`dist/assets/${f}`)).length, gzipSync(readFileSync('dist/index.html')).length);
const size = (d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).reduce((a, f) => a + statSync(`${f.parentPath}/${f.name}`).size, 0);
console.log(`初回ロード(gzip換算): ${(gz / 1024).toFixed(0)} KB / dist: ${(size('dist') / 1048576).toFixed(2)} MB / うち音声: ${(size('dist/audio') / 1048576).toFixed(2)} MB`);

const browser = await chromium.launch({ args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : [] });
console.log('Chromium', browser.version());
const fps = (page, ms) => page.evaluate((d) => new Promise((done) => {
  const t = []; let last = performance.now(), calls = 0, tris = 0; const t0 = last;
  const f = (n) => {
    t.push(n - last); last = n; calls = Math.max(calls, window.__gl?.calls ?? 0); tris = Math.max(tris, window.__gl?.triangles ?? 0);
    if (n - t0 < d) requestAnimationFrame(f);
    else { t.sort((a, b) => a - b); done({ fps: +(1000 / (t.reduce((a, b) => a + b) / t.length)).toFixed(1), p95ms: +t[Math.floor(t.length * 0.95)].toFixed(1), calls, tris }); }
  };
  requestAnimationFrame(f);
}), ms);

/** 場面。前から順に、同じ街のまま切り替える */
const SCENES = [
  ['平和な街（初回）', () => {}],
  ['ボスの襲来', () => window.__town.debugPhase('BOSS_INVASION'), 5000],
  ['事件が多い街', () => window.__town.debugPhase('DEVASTATED')],
  ['全員で復興中', () => { for (const i of window.__town.incidents.open) window.__town.ask(i.id); }, 1500],
  ['施設がすべて最大', () => { window.__debug.maxAll(); window.__town.debugPhase('PEACEFUL'); }, 3000],
  ['複数のヘリが出動', () => { for (const k of ['fire', 'rescue', 'jam', 'rooftop', 'fire', 'rescue', 'animal']) { const i = window.__town.raise(k); if (i) window.__town.ask(i.id ?? i); } }, 1500],
  ['再戦', () => window.__town.debugPhase('BOSS_BATTLE'), 4000],
  ['勝利パレード', () => window.__town.debugPhase('VICTORY_PARADE'), 5000],
  ['施設の画面', () => { window.__town.debugPhase('PEACEFUL'); window.__game.getState().openFacility('fire'); }, 800],
];

async function scenes(c) {
  const ctx = await browser.newContext({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: c.dpr });
  const tune = async (page, net) => {
    const cdp = await ctx.newCDPSession(page);
    if (c.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: c.cpu });
    if (net) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: net * 125000, uploadThroughput: 125000 });
  };
  const first = await ctx.newPage();
  await tune(first, c.net);
  await first.goto(`http://127.0.0.1:${port - 1}/`);
  await first.waitForSelector('[data-ready=true]');
  const ready = await first.evaluate(() => performance.getEntriesByName('town-ready')[0].startTime);
  console.log(`\n${c.name}\n  街の表示まで ${Math.round(ready)} ms（本番ビルド。通信は圧縮なし）`);
  await first.close();
  const page = await ctx.newPage();
  await tune(page);
  await page.goto(`http://127.0.0.1:${port}/?seed=1`);
  await page.waitForSelector('[data-ready=true]');
  await page.waitForTimeout(1500);
  for (const [name, set, wait = 1000] of SCENES) {
    await page.evaluate(`(${set.toString()})()`);
    await page.waitForTimeout(wait);
    const r = await fps(page, 2500);
    const s = await page.evaluate(() => { const s = window.__town.snapshot(); return `${s.phase} 事件${s.incidents.length} ヘリ出動${s.units.filter((u) => /heli/.test(u.id) && u.state !== 'home').length}`; });
    console.log(`  ${name}: ${JSON.stringify(r)} [${s}]`);
  }
  await ctx.close();
}

async function memory() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.goto(`http://127.0.0.1:${port}/?seed=5`);
  await page.waitForSelector('[data-ready=true]');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  // performance.memory は値が丸められるので、CDP で正確なヒープを読む
  const probe = async (label, minutes) => {
    const r = await page.evaluate(async (min) => {
      for (let i = 0; i < min * 60 * 5; i++) {
        window.__town.update(0.2);
        if (i % 20 === 0) { const g = window.__town.goal(); if (g?.type === 'build') window.__debug.level(g.id, window.__town.snapshot().levels[g.id] + 1); else window.__town.doGoal(); }
        if (i % 60 === 0) await new Promise(requestAnimationFrame);
      }
      await new Promise((r) => setTimeout(r, 400));
      return { ...window.__mem, phase: window.__town.phase };
    }, minutes);
    await cdp.send('HeapProfiler.collectGarbage');
    r.heapMB = +((await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576).toFixed(2);
    console.log(label, JSON.stringify(r));
  };
  const busy = async () => {
    const get = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value;
    const a = await get(); await page.waitForTimeout(3000);
    return `${(((await get()) - a) / 3 * 100).toFixed(1)}%`;
  };
  console.log('\n長く遊んだとき');
  await probe('  起動直後       ', 0); await probe('  街の時間で 30分', 30); await probe('  街の時間で120分', 90);
  console.log('  遊んでいるときのメインスレッド使用率', await busy());
  await page.evaluate(() => { window.__debug.at(30); window.__town.speed = 6; });
  await page.waitForSelector('[data-testid=rest]', { timeout: 30_000 });
  await page.waitForTimeout(1000);
  console.log('  休憩中のメインスレッド使用率', await busy(), '/ canvas', await page.locator('canvas').count());
  await cdp.send('HeapProfiler.collectGarbage');
  console.log('  休憩中のヒープ', ((await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576).toFixed(2), 'MB');
}

try {
  if (!mode || mode === 'pc') await scenes({ name: 'PC 1440x900 @2x', w: 1440, h: 900, dpr: 2, cpu: 1 });
  if (!mode || mode === 'phone') await scenes({ name: 'スマホ相当 390x844 @3x, CPU 4倍減速, 10Mbps', w: 390, h: 844, dpr: 3, cpu: 4, net: 10 });
  if (!mode || mode === 'memory') await memory();
} finally { await browser.close(); servers.forEach((s) => s.kill()); }
