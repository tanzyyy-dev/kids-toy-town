import { describe, expect, it } from 'vitest';
import { BALANCE } from '../game/config/balance';
import { UPGRADE_IDS, type UpgradeId } from '../game/config/upgrades';
import { ToyTownSim } from '../game/sim';
import { EventDirector } from '../game/systems/events/director';
import { PropSystem } from '../game/systems/repair/props';
import { Rng } from '../utils/math';

const quiet = (seed = 1, ups: readonly UpgradeId[] = []) => { const s = new ToyTownSim(seed, ups); s.director.auto = false; return s; };
const run = (s: ToyTownSim, sec: number, each: () => void = () => {}) => { for (let i = 0; i < sec * 30; i++) { s.update(1 / 30); each(); } };
const until = (s: ToyTownSim, cond: () => boolean, max = 150) => { let t = 0; while (!cond() && t < max) { s.update(1 / 30); t += 1 / 30; } expect(cond()).toBe(true); return t; };

describe('イベントの進行', () => {
  it('同じ枠のイベントは重ならず、終わると次の予定が入る', () => {
    const started: string[] = [];
    const d = new EventDirector(new Rng(1), { start: (k) => { started.push(k); return true; } });
    expect(d.phase('major')).toBe('idle');
    expect(d.request('cat')).toBe(true);
    expect(d.phase('major')).toBe('active');
    expect(d.request('dog')).toBe(false);
    expect(d.request('fire')).toBe(true);
    expect(d.request('construction')).toBe(false);
    d.finish('cat');
    expect(d.phase('major')).toBe('idle');
    expect(d.request('parade')).toBe(false); // 消防の出動中は、パレードを始めない
    d.finish('fire');
    expect(d.request('parade')).toBe(true);
    expect(d.request('fire')).toBe(false);
    expect(started).toEqual(['cat', 'fire', 'parade']);
  });
  it('設定した間隔のあとで、自動で始まる', () => {
    const started: string[] = [];
    const d = new EventDirector(new Rng(2), { start: (k) => { started.push(k); return true; } });
    for (let t = 0; t < BALANCE.events.firstDelay - 1; t += 0.1) d.update(0.1);
    expect(d.major).toBeNull();
    for (let t = 0; t < 2; t += 0.1) d.update(0.1);
    expect(d.major).not.toBeNull();
  });
  it('猫は、現れて、寝転がって、街から帰る', () => {
    const s = quiet(3);
    const phases = new Set<string>();
    s.trigger('cat');
    until(s, () => { if (s.animal) phases.add(s.animal.phase); return !s.animal; });
    expect([...phases]).toEqual(expect.arrayContaining(['walk', 'nap', 'leave']));
    expect(s.director.major).toBeNull();
  });
  it('犬は、車を追いかけて、街から帰る', () => {
    const s = quiet(4);
    s.trigger('dog');
    let chased = false;
    until(s, () => { chased ||= s.traffic.vehicles.some((v) => v.chased); return !s.animal; });
    expect(chased).toBe(true);
    expect(s.traffic.vehicles.some((v) => v.chased)).toBe(false);
  });
  it('パレードは、全車が通り抜けたら片づく', () => {
    const s = quiet(5);
    const before = s.traffic.vehicles.length;
    s.trigger('parade');
    run(s, 12);
    expect(s.traffic.vehicles.length).toBeGreaterThan(before);
    until(s, () => !s.director.major);
    expect(s.traffic.vehicles.length).toBe(before);
  });
  it('消防署をタップすると出動し、車庫に戻る', () => {
    const s = quiet(6, ['fire_ladder']);
    s.tap('station');
    expect(s.mission).not.toBeNull();
    run(s, 4);
    expect(s.fire.v.parked).toBe(false);
    until(s, () => !s.mission);
    expect(s.fire.v.parked && s.ladder!.v.parked).toBe(true);
  });
});

describe('修復', () => {
  it('状態は決まった順にだけ進む', () => {
    const p = new PropSystem();
    expect(p.requestRepair('clock')).toBe(false);
    expect(p.topple('clock')).toBe(true);
    expect(p.topple('clock')).toBe(false);
    p.update(1.2);
    expect(p.get('clock')!.state).toBe('fallen');
    expect(p.beginRepair('clock')).toBe(false);
    expect(p.requestRepair('clock')).toBe(true);
    expect(p.beginRepair('clock')).toBe(true);
    p.update(p.workDuration + 0.1);
    expect(p.get('clock')!.state).toBe('standing');
  });
  it('一度に倒れる数には上限がある', () => {
    const p = new PropSystem();
    const ok = [...p.props.keys()].map((id) => p.topple(id)).filter(Boolean);
    expect(ok.length).toBe(BALANCE.events.toppledMax);
  });
  it('タップすると修復車が来て直し、車庫に帰る', () => {
    const s = quiet(7);
    const sounds: string[] = [];
    s.on((e) => { if (e.type === 'sfx') sounds.push(e.name); });
    s.topple('houseN1');
    run(s, 2);
    s.tap('prop:houseN1');
    expect(s.props.get('houseN1')!.state).toBe('waiting');
    run(s, 2);
    expect(s.crew.parked).toBe(false);
    until(s, () => s.props.get('houseN1')!.state === 'standing');
    expect(sounds).toContain('repair');
    until(s, () => s.crew.parked);
  });
  it('放っておいても、自動で直る', () => {
    const s = quiet(8);
    s.topple('treeB'); s.topple('houseW1'); s.topple('signal-c-w');
    run(s, 3);
    expect(s.traffic.signals.get('c')!.working).toBe(false);
    until(s, () => s.props.broken.length === 0, BALANCE.repair.autoAfter + 120);
    expect(s.traffic.signals.get('c')!.working).toBe(true);
  });
});

describe('パワーアップで動きが変わる', () => {
  it('大型クレーンがあると、修復にクレーン車が来る', () => {
    expect(quiet(1).crew.kind).toBe('repair');
    const s = quiet(1, ['site_crane']);
    expect(s.crew.kind).toBe('crane');
  });
  it('出動中にクレーンを買っても、帰ってから入れ替わる', () => {
    const s = quiet(1);
    s.topple('houseN1'); run(s, 2); s.tap('prop:houseN1'); run(s, 3);
    s.applyUpgrade('site_crane');
    expect(s.crew.kind).toBe('repair');
    until(s, () => s.crew.kind === 'crane');
  });
  it('ヘリがあると、動物におもちゃを届ける', () => {
    const s = quiet(2, ['fire_heli']);
    s.trigger('cat');
    until(s, () => s.animal?.phase === 'play');
    expect(s.toy.visible).toBe(true);
  });
  it('新しい車が街を走る', () => {
    const s = quiet(1);
    s.applyUpgrade('car_bus'); s.applyUpgrade('car_bus');
    expect(s.traffic.vehicles.filter((v) => v.kind === 'bus').length).toBe(1);
  });
  it('すべてのパワーアップを適用できる', () => {
    const s = quiet(1);
    for (const id of UPGRADE_IDS) { s.applyUpgrade(id); s.showOff(id); }
    run(s, 20);
    expect(s.upgrades.size).toBe(UPGRADE_IDS.length);
  });
});
