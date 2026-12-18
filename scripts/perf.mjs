#!/usr/bin/env node
// 性能の実測。先に npm run build && npm run build:e2e。
//   node scripts/perf.mjs fps     表示時間とfps（約15秒）。ほかの重い処理と同時に動かさないこと
//   node scripts/perf.mjs memory  長時間動作のメモリ（約15秒）。ほかの検証と並行してよい
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { readdirSync, readFileSync } from 'node:fs';

const mode = process.argv[2];
const servers = [...(mode !== 'memory' ? [['dist', 4183]] : []), ...(mode !== 'fps' ? [['dist-e2e', 4184]] : [])].map(([d, p]) => spawn('node', ['scripts/serve.mjs', d, p], { stdio: 'ignore' }));
await new Promise((r) => setTimeout(r, 600));
const gz = readdirSync('dist/assets').filter((f) => !f.startsWith('Shop')).reduce((a, f) => a + gzipSync(readFileSync(`dist/assets/${f}`)).length, gzipSync(readFileSync('dist/index.html')).length);
console.log(`初回ロード(gzip換算): ${(gz / 1024).toFixed(0)} KB`);

const browser = await chromium.launch({ args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : [] });
console.log('Chromium', browser.version());
const fps = (page, ms) => page.evaluate((d) => new Promise((done) => {
  const t = []; let last = performance.now(); const t0 = last;
  const f = (n) => { t.push(n - last); last = n; if (n - t0 < d) requestAnimationFrame(f); else { t.sort((a, b) => a - b); done({ fps: +(1000 / (t.reduce((a, b) => a + b) / t.length)).toFixed(1), p95ms: +t[Math.floor(t.length * 0.95)].toFixed(1) }); } };
  requestAnimationFrame(f);
}), ms);

try {
  if (mode !== 'memory') for (const c of [
    { name: 'PC 1440x900 @2x', w: 1440, h: 900, dpr: 2, cpu: 1 },
    { name: 'スマホ相当 390x844 @3x, CPU 4倍減速, 10Mbps', w: 390, h: 844, dpr: 3, cpu: 4, net: 10 },
  ]) {
    const ctx = await browser.newContext({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: c.dpr });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    if (c.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: c.cpu });
    if (c.net) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: c.net * 125000, uploadThroughput: 125000 });
    await page.goto('http://127.0.0.1:4183/');
    await page.waitForSelector('[data-ready=true]');
    const ready = await page.evaluate(() => performance.getEntriesByName('town-ready')[0].startTime);
    await page.waitForTimeout(1500);
    console.log(c.name, '| 街の表示まで', Math.round(ready), 'ms（通信は圧縮なし）|', JSON.stringify(await fps(page, 4000)));
    await ctx.close();
  }
  if (mode !== 'fps') {
  // 長時間動作：街の時間を早送りして、メモリとGPUリソースが増え続けないかを見る
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.goto('http://127.0.0.1:4184/?seed=5');
  await page.waitForSelector('[data-ready=true]');
  // performance.memory は値が丸められるので、CDP で正確なヒープを読む
  const cdp = await page.context().newCDPSession(page);
  const probe = async (label, minutes) => {
    const r = await page.evaluate(async (min) => {
      for (let i = 0; i < min * 60 * 5; i++) { window.__town.update(0.2); if (i % 60 === 0) await new Promise(requestAnimationFrame); }
      await new Promise((r) => setTimeout(r, 400));
      return window.__mem;
    }, minutes);
    await cdp.send('HeapProfiler.collectGarbage');
    r.heapMB = +((await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576).toFixed(2);
    console.log(label, JSON.stringify(r));
  };
  await probe('起動直後      ', 0); await probe('街の時間で 15分', 15); await probe('街の時間で 60分', 45); await probe('街の時間で120分', 60);
  }
} finally { await browser.close(); servers.forEach((s) => s.kill()); }
