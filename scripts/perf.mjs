#!/usr/bin/env node
// 性能の実測。先に npm run build && npm run build:e2e。
//   node scripts/perf.mjs pc [minato|sora|yama]      表示時間と、場面ごとのfps（約45秒）。ほかの重い処理と同時に動かさないこと
//   node scripts/perf.mjs phone [minato|sora|yama]   同じ測定を、スマートフォン相当で
//   node scripts/perf.mjs moves            マップの行き来にかかる時間と、くり返したときのメモリ（約40秒）
//   node scripts/perf.mjs memory [minato|sora|yama]  30分・120分続けて遊んだときのメモリと、休憩中の負荷（約30秒）。ほかの検証と並行してよい
// マップを書かなければ、ことことタウンを測る。
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { readdirSync, readFileSync, statSync } from 'node:fs';

const mode = process.argv[2] ?? 'pc', MAP = process.argv[3] ?? 'kotokoto';
const port = mode === 'memory' ? 4284 : 4184;
const servers = [['dist', port - 1], ['dist-e2e', port]].map(([d, p]) => spawn('node', ['scripts/serve.mjs', d, p], { stdio: 'ignore' }));
await new Promise((r) => setTimeout(r, 600));
const size = (d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).reduce((a, f) => a + statSync(`${f.parentPath}/${f.name}`).size, 0);
console.log(`dist: ${(size('dist') / 1048576).toFixed(2)} MB / うち音声: ${(size('dist/audio') / 1048576).toFixed(2)} MB`);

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
const KOTOKOTO = [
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
const solve = (kinds) => `for (const k of ${JSON.stringify(kinds)}) { const i = __town.raise(k); if (i) __town.ask(i.id ?? i); }`;
const MINATO = [
  ['平和な港（初回）', ''],
  ['大ダコの襲来', "__town.debugPhase('BOSS_INVASION')", 5000],
  ['事件が多い港', "__town.debugPhase('DEVASTATED')"],
  ['全員で復興中', 'for (const i of __town.incidents.open) __town.ask(i.id)', 1500],
  ['施設がすべて最大', "__debug.maxAll(); __town.debugPhase('PEACEFUL')", 3000],
  ['船が多く動く海', solve(['swim', 'debris', 'boat', 'fire', 'swim', 'pier', 'seal']), 2500],
  ['大ダコとの再戦', "__town.debugPhase('BOSS_BATTLE')", 4000],
  ['海と陸のパレード', "__town.debugPhase('VICTORY_PARADE')", 5000],
  ['施設の画面', "__town.debugPhase('PEACEFUL'); __game.getState().openFacility('fire')", 800],
];
const SORA = [
  ['平和な空港（初回）', ''],
  ['飛行機が行き来する空港', "__town.debugPhase('PEACEFUL')", 9000],
  ['大きな鳥の襲来', "__town.debugPhase('BOSS_INVASION')", 5000],
  ['事件が多い空港', "__town.debugPhase('DEVASTATED')"],
  ['全員で復興中', 'for (const i of __town.incidents.open) __town.ask(i.id)', 1500],
  ['施設がすべて最大', "__debug.maxAll(); __town.debugPhase('PEACEFUL')", 3000],
  ['特殊車両が多く動く空港', solve(['plane', 'runway', 'fire', 'debris', 'rescue', 'fire', 'luggage']), 2500],
  ['大きな鳥との再戦', "__town.debugPhase('BOSS_BATTLE')", 4000],
  ['地上のパレード', "__town.debugPhase('VICTORY_PARADE')", 4000],
  ['航空ショー', '', 5500],
  ['施設の画面', "__town.debugPhase('PEACEFUL'); __game.getState().openFacility('fire')", 800],
];
const YAMA = [
  ['平和な山の町（初回）', ''],
  ['列車が走る山の町', "__town.debugPhase('PEACEFUL')", 9000],
  ['ゴリラの襲来', "__town.debugPhase('BOSS_INVASION')", 5000],
  ['事件が多い山の町', "__town.debugPhase('DEVASTATED')"],
  ['全員で復興中', 'for (const i of __town.incidents.open) __town.ask(i.id)', 1500],
  ['施設がすべて最大', "__debug.maxAll(); __town.debugPhase('PEACEFUL')", 3000],
  ['線路と道の作業車が多く動く町', solve(['track', 'rockfall', 'fire', 'rescue', 'ropeway', 'stuck', 'fire']), 2500],
  ['ゴリラとの再戦', "__town.debugPhase('BOSS_BATTLE')", 4000],
  ['鉄道のパレード', "__town.debugPhase('VICTORY_PARADE')", 5000],
  ['施設の画面', "__town.debugPhase('PEACEFUL'); __game.getState().openFacility('fire')", 800],
];
const SCENES = { kotokoto: KOTOKOTO, minato: MINATO, sora: SORA, yama: YAMA }[MAP];
/** 読みこんだファイルの大きさ（JS・CSS・HTML・音。gzip換算） */
const weight = (page) => { const got = new Map(); page.on('response', async (r) => { try { const b = await r.body(); got.set(r.url(), /\.mp3/.test(r.url()) ? b.length : gzipSync(b).length); } catch { /* 途中で閉じた */ } }); return () => `${([...got.values()].reduce((a, b) => a + b, 0) / 1024).toFixed(0)} KB`; };

async function scenes(c) {
  const ctx = await browser.newContext({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: c.dpr });
  const tune = async (page, net) => {
    const cdp = await ctx.newCDPSession(page);
    if (c.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: c.cpu });
    if (net) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: net * 125000, uploadThroughput: 125000 });
  };
  const first = await ctx.newPage();
  await tune(first, c.net);
  const loaded = weight(first);
  await first.goto(`http://127.0.0.1:${port - 1}/`);
  await first.waitForSelector('[data-testid=top]');
  const paint = await first.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(() => r(performance.now())))));
  console.log(`\n${c.name} / ${MAP}\n  TOPの表示まで ${Math.round(paint)} ms（本番ビルド。通信は圧縮なし）`);
  await first.waitForFunction(() => document.querySelectorAll('[data-testid^="map-"] img').length === 4, null, { timeout: 30_000 });
  console.log(`  TOPの絵がそろうまで ${Math.round(await first.evaluate(() => performance.now()))} ms、ここまでの読みこみ ${loaded()}`);
  const t0 = Date.now(); await first.click(`[data-testid=map-${MAP}]`); await first.waitForSelector('[data-ready=true]');
  console.log(`  カードを押してから遊べるまで ${Date.now() - t0} ms（幕の演出をふくむ）`);
  await first.close();
  const page = await ctx.newPage();
  await tune(page);
  await page.goto(`http://127.0.0.1:${port}/?seed=1&map=${MAP}`);
  await page.waitForSelector('[data-ready=true]');
  await page.waitForTimeout(1500);
  for (const [name, set, wait = 1000] of SCENES) {
    await page.evaluate(typeof set === 'string' ? `{ ${set} }` : `(${set.toString()})()`);
    await page.waitForTimeout(wait);
    const r = await fps(page, 2500);
    const s = await page.evaluate(() => { const s = window.__town.snapshot(); return `${s.phase} 事件${s.incidents.length} ヘリ出動${s.units.filter((u) => /heli/.test(u.id) && u.state !== 'home').length}`; });
    console.log(`  ${name}: ${JSON.stringify(r)} [${s}]`);
  }
  await ctx.close();
}

/**
 * 何度も行き来して、時間・メモリ・3Dの数が増えていかないかを見る。
 * Playwright の待ち方は要素をつかんだまま放さず、片づけ漏れに見えてしまうので、ページの中だけで動かす。
 */
async function moves() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } }), cdp = await page.context().newCDPSession(page);
  await page.goto(`http://127.0.0.1:${port}/?seed=1`);
  await page.waitForFunction(() => document.querySelectorAll('[data-testid^="map-"] img').length === 4);
  await page.evaluate(() => { window.refs = []; });
  console.log('\nマップの行き来（幕の演出をふくむ。ミリ秒）');
  for (let n = 1; n <= 6; n++) {
    const row = await page.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (q) => document.querySelector(q), until = async (f) => { const t = performance.now(); while (!f()) await wait(20); return Math.round(performance.now() - t); }, out = [];
      for (const id of ['kotokoto', 'minato', 'sora', 'yama']) {
        $(`[data-testid=map-${id}]`).click(); const a = await until(() => $(`[data-ready=true][data-map=${id}]`));
        await wait(400); window.refs.push(new WeakRef($('canvas')));
        const m = { ...window.__mem };
        $('[data-testid=to-top]').click(); const b = await until(() => $('[data-testid=top]') && !$('[data-testid=cover]'));
        out.push(`${id} 入る${a} 出る${b} 形${m.geometries} 絵${m.textures}`);
      }
      return out;
    });
    await page.waitForTimeout(500); await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage');
    console.log(' ', n, '/', row.join(' / '), '/ TOPでのヒープ', ((await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576).toFixed(2), 'MB / 片づいていない画面', await page.evaluate(() => window.refs.filter((r) => r.deref()).length));
  }
}

async function memory() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.goto(`http://127.0.0.1:${port}/?seed=5&map=${MAP}`);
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
  if (mode === 'pc') await scenes({ name: 'PC 1440x900 @2x', w: 1440, h: 900, dpr: 2, cpu: 1 });
  if (mode === 'phone') await scenes({ name: 'スマホ相当 390x844 @3x, CPU 4倍減速, 10Mbps', w: 390, h: 844, dpr: 3, cpu: 4, net: 10 });
  if (mode === 'moves') await moves();
  if (mode === 'memory') await memory();
} finally { await browser.close(); servers.forEach((s) => s.kill()); }
