import { describe, expect, it } from 'vitest';
import { getUpgrade, UPGRADES } from '../game/config/upgrades';
import { createGameStore } from '../game/state/store';
import { grantDaily, localDate, purchase } from '../game/systems/economy/economy';
import { defaultSave, loadSave, parseSave, SAVE_KEY, SAVE_VERSION, type SaveStorage } from '../persistence/save';

const memory = (init: Record<string, string> = {}): SaveStorage & { data: Record<string, string> } => {
  const data = { ...init };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; }, removeItem: (k) => { delete data[k]; } };
};
const day = (d: number, h = 9) => new Date(2026, 0, d, h);

describe('コインの付与', () => {
  it('初回起動で100コインもらえる', () => {
    const r = grantDaily(defaultSave(), day(5));
    expect(r.granted).toBe(100);
    expect(r.save.coins).toBe(100);
  });
  it('同じ日には、何度起動しても1回だけ', () => {
    const storage = memory();
    const a = createGameStore(storage);
    expect(a.getState().checkDaily(day(5, 0))).toBe(100);
    expect(a.getState().checkDaily(day(5, 23))).toBe(0);
    const b = createGameStore(storage);
    expect(b.getState().checkDaily(day(5, 23))).toBe(0);
    expect(b.getState().save.coins).toBe(100);
  });
  it('日付が変わると、また100コイン。休んだ日数は関係ない', () => {
    const s = createGameStore(memory());
    s.getState().checkDaily(day(5, 23));
    expect(s.getState().checkDaily(day(6, 0))).toBe(100);
    expect(s.getState().checkDaily(day(20))).toBe(100);
    expect(s.getState().save.coins).toBe(300);
  });
  it('端末のローカル日付で判定する', () => {
    expect(localDate(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
    expect(localDate(new Date(2027, 0, 1, 0, 0))).toBe('2027-01-01');
  });
  it('時計を戻しても二重に付与せず、次の日からまたもらえる', () => {
    const s = grantDaily(defaultSave(), day(10)).save;
    const back = grantDaily(s, day(3));
    expect(back.granted).toBe(0);
    expect(grantDaily(back.save, day(4)).granted).toBe(100);
  });
});

describe('パワーアップの購入', () => {
  const rich = { ...defaultSave(), coins: 1000 };
  it('コインが足りないと買えない', () => {
    const s = { ...defaultSave(), coins: 49 };
    expect(purchase(s, 'car_bus')).toEqual({ ok: false, reason: 'coins' });
  });
  it('価格ぶんだけ減る。ちょうどでも買える', () => {
    const r = purchase({ ...defaultSave(), coins: 50 }, 'car_bus');
    expect(r.ok && r.save).toMatchObject({ coins: 0, upgrades: ['car_bus'] });
  });
  it('同じものは2回買えない', () => {
    const r = purchase(rich, 'park_ferris');
    if (!r.ok) throw new Error('should succeed');
    expect(purchase(r.save, 'park_ferris')).toEqual({ ok: false, reason: 'owned' });
    expect(r.save.coins).toBe(1000 - getUpgrade('park_ferris').price);
  });
  it('買ったものは、開き直しても残る', () => {
    const storage = memory();
    const a = createGameStore(storage);
    a.getState().checkDaily(day(5));
    expect(a.getState().buy('park_playground').ok).toBe(true);
    const b = createGameStore(storage);
    expect(b.getState().save).toMatchObject({ coins: 50, upgrades: ['park_playground'] });
  });
  it('IDが重複していない', () => { expect(new Set(UPGRADES.map((u) => u.id)).size).toBe(UPGRADES.length); });
});

describe('セーブデータ', () => {
  it('保存した内容を、そのまま復元する', () => {
    const save = { version: SAVE_VERSION, coins: 250, lastGrant: '2026-01-05', upgrades: ['car_bus' as const], sound: { muted: true, bgm: 0.2, se: 1 } };
    expect(parseSave(JSON.stringify(save))).toEqual(save);
  });
  it.each(['', '{', 'null', '[]', '42', '"x"', '{"coins":"many","upgrades":5,"sound":null}'])('壊れたデータ %s でも遊べる', (raw) => {
    expect(() => parseSave(raw)).not.toThrow();
    const s = createGameStore(memory({ [SAVE_KEY]: raw }));
    expect(s.getState().checkDaily(day(5))).toBe(100);
    expect(s.getState().save.coins).toBe(100);
  });
  it('おかしな項目だけを直し、残りは生かす', () => {
    const s = parseSave(JSON.stringify({ coins: -5, lastGrant: '2026-01-05', upgrades: ['car_bus', 'car_bus', 'unknown'], sound: { muted: 'yes', bgm: 9, se: 0.3 } }));
    expect(s).toMatchObject({ coins: 100, upgrades: ['car_bus'], sound: { muted: false, bgm: 1, se: 0.3 } });
  });
  it('localStorage が使えなくても落ちない', () => {
    const broken: SaveStorage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
    expect(loadSave(broken)).toEqual(defaultSave());
    expect(() => createGameStore(broken).getState().checkDaily(day(1))).not.toThrow();
    expect(() => createGameStore(null).getState().checkDaily(day(1))).not.toThrow();
  });
  it('初期化しても、同じ日の二重付与にはならない', () => {
    const s = createGameStore(memory());
    s.getState().checkDaily(day(5));
    s.getState().buy('car_bus');
    s.getState().reset();
    expect(s.getState().save).toMatchObject({ coins: 100, upgrades: [] });
    expect(s.getState().checkDaily(day(5))).toBe(0);
  });
});
