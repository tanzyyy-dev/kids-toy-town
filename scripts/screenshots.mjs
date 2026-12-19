#!/usr/bin/env node
// ドキュメント用のスクリーンショットを撮る（約6分。全部で87枚）。先に npm run build:e2e。
//   node scripts/screenshots.mjs [出力先=docs/screenshots] [名前の一部。カンマ区切りで複数]
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const out = process.argv[2] ?? 'docs/screenshots', only = process.argv[3] ?? '';
mkdirSync(out, { recursive: true });
const WEB = process.env.PORT ?? '4384';
const server = spawn('node', ['scripts/serve.mjs', 'dist-e2e', WEB], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 600));
const PC = [1280, 800, Number(process.env.DPR ?? 1)], PHONE = [390, 844, 2], TABLET = [820, 1180, 1];
const phase = (p) => `__town.debugPhase('${p}')`;
const until = (js) => ({ until: js });
const rescueOne = [phase('DEVASTATED'), 800, '__town.doGoal()', until('__town.stats.rescued > 0')];
const port = (name, size, ...steps) => [name, size, { map: 'minato' }, ...steps], sky = (name, size, ...steps) => [name, size, { map: 'sora' }, ...steps], hill = (name, size, ...steps) => [name, size, { map: 'yama' }, ...steps], top = (name, size, ...steps) => [name, size, { map: null }, ...steps];
const helped = ["__town.incidents.open.find((i) => i.kind === 'rescue') && __town.doGoal()", until('__town.stats.rescued > 0')];
/** 進み具合の違う2つのマップ。TOPのカードに出る印が変わる */
const mixed = "__game.getState().mutate((s) => ({ ...s, coins: 240, maps: { ...s.maps, kotokoto: { ...s.maps.kotokoto, played: true, phase: 'PEACEFUL', bossWins: 1, facilities: { fire: 3, hospital: 3, police: 3, works: 3 } } } }))";
const sail = (f, k) => [phase('DEVASTATED'), `__debug.level('${f}', 3)`, 4500, `{ const i = __town.incidents.open.find((x) => x.kind === '${k}') ?? __town.raise('${k}'); __town.ask(i.id); }`, until(`__town.sea.ships.some((s) => s.role === 'service' && s.state === 'hold' && s.workAt)`), 1800];
/** 線路の作業車が、現場で働いているところ */
const rail = (lv, at) => [phase('DEVASTATED'), `__debug.level('railway', ${lv})`, 4500, `__town.ask('${at}'); __town.speed = 3`, until("__town.railway.cars.some((c) => c.state === 'work')"), '__town.speed = 1', 1600];
/** [名前, 画面, {map}（なければことことタウン。null は TOP）, 手順…]。手順は、実行するJS・待つミリ秒・待つ条件 */
const SHOTS = [
  ['01-first', PC, 2500],
  ['02-invasion', PC, phase('BOSS_INVASION'), 9000],
  ['03-devastated', PC, phase('DEVASTATED'), 3500],
  ['04-rescue', PC, ...rescueOne, 300],
  ['05-repair', PC, ...rescueOne, '__town.doGoal()', until("__town.snapshot().incidents.some((i) => i.kind === 'building' && i.state === 'working')"), 2500],
  ['06-build', PC, ...rescueOne, '__debug.level("fire", 1)', 1300],
  ['07-vehicle', PC, phase('DEVASTATED'), '__debug.level("fire", 2); __debug.level("works", 2)', 3000, "for (const i of [...__town.incidents.open]) if (i.kind === 'fire') __town.ask(i.id)", until("__town.snapshot().incidents.some((i) => i.kind === 'fire' && i.state === 'working' && i.unit)"), 600],
  ['15-cat', PC, phase('PEACEFUL'), "__town.stage('building')", until('__town.animal && __town.animal.act === "swipe"'), 700],
  ['16-rascal', PC, '__debug.level("police", 2)', phase('PEACEFUL'), "__town.stage('fire')", until('__town.rascal && __town.rascal.stage === "act"'), 900],
  ['17-chase', PC, '__debug.level("police", 2)', phase('PEACEFUL'), "__town.stage('fire')", until("__town.rascal ? __town.rascal.officer : void __town.stage('fire')"), 1300],
  ['08-max', PC, '__debug.maxAll()', phase('PEACEFUL'), 6000],
  ['09-battle', PC, '__debug.maxAll()', phase('BOSS_BATTLE'), 14000],
  ['10-parade', PC, '__debug.maxAll()', phase('VICTORY_PARADE'), 12000],
  ['11-peaceful', PC, '__debug.maxAll()', phase('VICTORY_PARADE'), 500, phase('PEACEFUL'), 26000],
  ['12-rest', PC, '__debug.maxAll()', 500, '__debug.at(30); __town.speed = 6', until("document.querySelector('[data-testid=rest]')"), 1500],
  ['13-phone', PHONE, ...rescueOne, 1500],
  ['14-tablet', TABLET, phase('DEVASTATED'), '__debug.level("fire", 1)', 3500, "__game.getState().openFacility('fire')", 1200],
  top('20-top', PC, 2600),
  top('21-top-kotokoto', PC, mixed, 2600, { hover: 'map-kotokoto' }, 500),
  top('22-top-minato', PC, mixed, 2600, { hover: 'map-minato' }, 500),
  port('23-port', PC, 3500),
  port('24-octopus', PC, phase('BOSS_INVASION'), until("__town.encounter?.hits.length"), 700),
  port('25-port-broken', PC, phase('DEVASTATED'), 3500),
  port('26-port-recovery', PC, phase('DEVASTATED'), 800, ...helped, '__town.doGoal()', until("__town.incidents.list.some((i) => i.kind === 'container' && i.state === 'working')"), 3500),
  port('27-port-build', PC, phase('DEVASTATED'), 600, '__debug.level("rescue", 1)', 1300),
  port('28-fireboat', PC, ...sail('fire', 'fire')),
  port('29-port-max', PC, '__debug.maxAll()', phase('PEACEFUL'), 7000),
  port('30-port-battle', PC, '__debug.maxAll()', phase('BOSS_BATTLE'), 15000),
  port('31-sea-parade', PC, '__debug.maxAll()', phase('VICTORY_PARADE'), 12000),
  port('32-port-peaceful', PC, '__debug.maxAll()', phase('VICTORY_PARADE'), 500, phase('PEACEFUL'), 26000),
  top('33-moving', PC, 800, "void __go('minato')", 650),
  port('34-top-rest', PC, 500, '__debug.at(30); __town.speed = 6', until("document.querySelector('[data-testid=rest]')"), 1500),
  port('35-port-phone', PHONE, phase('DEVASTATED'), 3500),
  port('36-port-tablet', TABLET, '__debug.maxAll()', phase('PEACEFUL'), 6000),
  port('37-squirt', PC, phase('PEACEFUL'), "while (!__town.squirt && !__town.stage('container'));", until("__town.squirt?.stage === 'slap'"), 350),
  top('38-top-phone', PHONE, mixed, 2600),
  top('39-top-tablet', TABLET, mixed, 2600),
  top('40-top-landscape', [844, 390, 2], mixed, 2600),
  sky('41-sora', PC, 2500),
  sky('42-takeoff', PC, '__debug.maxAll()', phase('PEACEFUL'), until("__town.air.planes.some((a) => a.state === 'TAKEOFF' && a.y > 0.9)"), 60),
  sky('43-landing', PC, phase('PEACEFUL'), until("__town.air.planes.some((a) => a.state === 'APPROACH' && a.y < 1.2)"), 100),
  sky('44-bird', PC, phase('BOSS_INVASION'), until("__town.encounter?.boss.y < 5 && __town.encounter.boss.z > 8"), 100),
  sky('45-bird-runway', PC, phase('BOSS_INVASION'), until("__town.encounter?.boss.act === 'stomp'"), 900),
  sky('46-sora-broken', PC, phase('DEVASTATED'), 3500),
  sky('47-sora-recovery', PC, phase('DEVASTATED'), 800, ...helped, "__town.ask(__town.incidents.open.find((i) => i.kind === 'plane').id)", until("__town.incidents.list.some((i) => i.kind === 'plane' && i.state === 'working')"), 3000),
  sky('48-sora-build', PC, phase('DEVASTATED'), 600, '__debug.level("rescue", 1)', 1300),
  sky('49-airfire', PC, phase('DEVASTATED'), '__debug.level("fire", 2); __debug.level("works", 3)', 4500, "for (const i of [...__town.incidents.open]) if (i.kind === 'fire' || i.kind === 'runway') __town.ask(i.id)", until("__town.incidents.list.some((i) => i.kind === 'fire' && i.state === 'working' && i.unit)"), 1200),
  sky('50-reopen', PC, '__debug.maxAll()', phase('PEACEFUL'), until("!!__town.raise('runway')"), 300, "__town.ask(__town.incidents.list.find((i) => i.kind === 'runway').id)", until("__town.air.field.runway"), '__town.speed = 4', until("__town.air.planes.some((a) => a.state === 'TAKEOFF' && a.speed > 1)"), '__town.speed = 1', until("__town.air.planes.some((a) => a.state === 'TAKEOFF' && a.y > 0.5)"), 60),
  sky('51-sora-max', PC, '__debug.maxAll()', phase('PEACEFUL'), 7000),
  sky('52-sora-battle', PC, '__debug.maxAll()', phase('BOSS_BATTLE'), until("__town.encounter?.boss.act === 'idle'"), 5000),
  sky('53-ground-parade', PC, '__debug.maxAll()', phase('VICTORY_PARADE'), 4500),
  sky('54-airshow', PC, '__debug.maxAll()', phase('VICTORY_PARADE'), 13500),
  sky('55-sora-peaceful', PC, '__debug.maxAll()', phase('VICTORY_PARADE'), 500, phase('PEACEFUL'), 26000),
  top('56-sora-moving', PC, 800, "void __go('sora')", 650),
  sky('57-sora-rest', PC, 500, '__debug.at(30); __town.speed = 6', until("document.querySelector('[data-testid=rest]')"), 1500),
  sky('58-sora-phone', PHONE, phase('DEVASTATED'), 3500),
  sky('59-sora-tablet', TABLET, '__debug.maxAll()', phase('PEACEFUL'), 6000),
  sky('60-chick', PC, phase('PEACEFUL'), until("__town.squirt || void __town.stage('plane')"), until("__town.squirt?.stage === 'slap'"), 300),
  hill('61-yama', PC, 5000),
  hill('62-yama-tunnel', PC, until("__town.railway.trains.some((t) => t.at === null && t.sec === 0 && t.left < 23)"), 200),
  hill('63-yama-invasion', PC, phase('BOSS_INVASION'), until("__town.encounter?.boss.act === 'roar'"), 900),
  hill('64-yama-down', PC, phase('BOSS_INVASION'), until("__town.encounter?.boss.act === 'stomp' || __town.incidents.open.length > 8"), 700),
  hill('65-yama-broken', PC, phase('DEVASTATED'), 3500),
  hill('66-yama-recovery', PC, phase('DEVASTATED'), 800, ...helped, "__town.ask('track|0'); __town.speed = 3", until("__town.snapshot().incidents.some((i) => i.kind === 'track' && i.state === 'working')"), '__town.speed = 1', 2500),
  hill('67-yama-reopen', PC, phase('DEVASTATED'), 800, ...helped, "__town.ask('track|0'); __town.speed = 3", until('__town.railway.trains.some((t) => t.speed > 0.6)'), '__town.speed = 1', 900),
  hill('68-yama-build', PC, phase('DEVASTATED'), 600, '__debug.level("railway", 1)', 1300),
  hill('69-yama-inspector', PC, ...rail(1, 'track|2')),
  hill('70-yama-railcrane', PC, ...rail(3, 'bridge|bridge')),
  hill('71-yama-max', PC, '__debug.maxAll()', phase('PEACEFUL'), 7000),
  hill('72-yama-lv2', PC, '["fire","rescue","works","railway"].forEach((f) => __debug.level(f, 2))', phase('PEACEFUL'), 7000),
  hill('73-yama-battle', PC, '__debug.maxAll()', phase('BOSS_BATTLE'), until("__town.encounter?.boss.act === 'idle'"), 5000),
  hill('74-yama-surrender', PC, '__debug.maxAll()', phase('BOSS_BATTLE'), '__town.speed = 4', until("__town.encounter?.boss.act === 'surrender'"), '__town.speed = 1', 900),
  hill('75-yama-parade', PC, '__debug.maxAll()', phase('VICTORY_PARADE'), 15000),
  hill('76-yama-peaceful', PC, '__debug.maxAll()', phase('VICTORY_PARADE'), 500, phase('PEACEFUL'), 9000),
  hill('77-yama-job', PC, '__debug.maxAll()', phase('PEACEFUL'), "{ const i = __town.raise('loading'); __town.ask(i.id); }", until("__town.jobs[1].after > 0.4"), 300),
  hill('78-yama-night', PC, '__debug.maxAll()', phase('PEACEFUL'), '__view.fixedDay = 0.8', 4000),
  hill('79-yama-kid', PC, phase('PEACEFUL'), until("__town.squirt || void __town.stage('rockfall')"), until("__town.squirt?.stage === 'slap'"), 300),
  hill('80-yama-phone', PHONE, 5000),
  hill('81-yama-phone-broken', PHONE, phase('DEVASTATED'), 3500),
  hill('82-yama-landscape', [844, 390, 2], '__debug.maxAll()', phase('PEACEFUL'), 6000),
  hill('83-yama-tablet', TABLET, '__debug.maxAll()', phase('PEACEFUL'), 6000),
  hill('84-yama-tablet-wide', [1180, 820, 1], phase('DEVASTATED'), 4000),
  hill('85-yama-facility', PC, phase('DEVASTATED'), "__game.getState().mutate((s) => ({ ...s, coins: 90 })); __game.getState().openFacility('railway')", 1500),
  hill('86-yama-rest', PC, 500, '__debug.at(30); __town.speed = 6', until("document.querySelector('[data-testid=rest]')"), 1500),
  top('87-top-landscape', [844, 390, 2], 6000), top('88-top-tablet-wide', [1024, 768, 1], mixed, 6000), top('89-top-small', [375, 667, 2], 6000),
];
const browser = await chromium.launch({ args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : [] });
const queue = SHOTS.filter(([n]) => only.split(',').some((o) => n.includes(o)));
async function worker() {
  for (let s; (s = queue.shift());) {
    const [name, [width, height, deviceScaleFactor], ...steps] = s;
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log(name, e.message));
    const map = typeof steps[0] === 'object' && 'map' in steps[0] ? steps.shift().map : 'kotokoto';
    await page.goto(`http://127.0.0.1:${WEB}/?seed=1${map ? `&map=${map}` : ''}`);
    if (map) { await page.waitForSelector('[data-ready=true]'); await page.waitForFunction(() => '__debug' in window); } else await page.waitForSelector('[data-testid=top]');
    try {
      for (const x of steps) {
        if (typeof x === 'number') await page.waitForTimeout(x);
        else if (x.hover) await page.getByTestId(x.hover).hover();
        else if (typeof x === 'string') await page.evaluate(`{ ${x} }`);
        else await page.waitForFunction(`!!(${x.until})`, null, { timeout: 30_000 });
      }
      await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 82 });
      console.log(name);
    } catch (e) { console.log(name, 'FAILED', e.message.split('\n')[0]); }
    await ctx.close();
  }
}
try { await Promise.all([worker(), worker(), worker()]); } finally { await browser.close(); server.kill(); }
