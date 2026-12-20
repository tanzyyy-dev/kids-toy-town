import { describe, expect, it } from 'vitest';
import { MAP } from '../game/maps';
import { createGameStore } from '../game/state/store';
import { buyLevel, grantDaily, nextPrice, rewardIncident } from '../game/systems/economy/economy';
import { backupKey, defaultSave, loadSave, mapOf, parseSave, SAVE_KEY, SAVE_VERSION } from '../persistence/save';
import { memoryStorage } from './play';

const day = (d: number, h = 12) => new Date(2026, 11, d, h);
const v1 = (upgrades: unknown, extra: object = {}) => JSON.stringify({ version: 1, coins: 70, lastGrant: '2026-12-17', upgrades, sound: { muted: true, bgm: 0.3, se: 0.4 }, ...extra });

describe('デイリーコイン', () => {
  it('初回も翌日以降も100。同じ日には二度もらえない', () => {
    const a = grantDaily(defaultSave(), day(18));
    expect(a).toMatchObject({ granted: 100, save: { coins: 100, lastGrant: '2026-12-18' } });
    expect(grantDaily(a.save, day(18, 23)).granted).toBe(0);
    expect(grantDaily(a.save, day(19, 0))).toMatchObject({ granted: 100, save: { coins: 200 } });
  });
  it('何日も空いても、まとめてもらえるわけではなく、減りもしない', () => {
    const s = { ...defaultSave(), coins: 40, lastGrant: '2026-11-01' };
    expect(grantDaily(s, day(18)).save.coins).toBe(140);
  });
  it('時計を戻しても増えない', () => {
    const s = { ...defaultSave(), coins: 40, lastGrant: '2026-12-25' }, r = grantDaily(s, day(18));
    expect(r.granted).toBe(0);
    expect(r.save).toMatchObject({ coins: 40, lastGrant: '2026-12-18' });
  });
});

describe('報酬と購入', () => {
  it('同じ事件には一度しか渡さない', () => {
    const a = rewardIncident(defaultSave(), '1|0|rescue|3', 10), b = rewardIncident(a.save, '1|0|rescue|3', 10);
    expect([a.paid, b.paid, b.save.coins]).toEqual([10, 0, 10]);
    expect(rewardIncident(b.save, '1|1|rescue|3', 10).paid).toBe(10);
  });
  it('建設30、強化50、70。4施設で600枚。最大より上は買えない', () => {
    let s = { ...defaultSave(), coins: 600 };
    for (const f of MAP.facilities) {
      expect([0, 1, 2, 3].map((n) => nextPrice(f.id, n))).toEqual([30, 50, 70, null]);
      for (let i = 1; i <= 3; i++) { const r = buyLevel(s, f.id); if (!r.ok) throw new Error(r.reason); expect(r.level).toBe(i); s = r.save; }
      expect(buyLevel({ ...s, coins: 999 }, f.id)).toEqual({ ok: false, reason: 'max' });
    }
    expect(s.coins).toBe(0);
  });
  it('足りなければ買えず、何も変わらない', () => { expect(buyLevel({ ...defaultSave(), coins: 29 }, 'fire')).toEqual({ ok: false, reason: 'coins' }); });
});

describe('セーブデータ', () => {
  it('書いたものを、そのまま読み戻せる', () => {
    const s = defaultSave(), m = mapOf(s);
    s.coins = 55; s.lastGrant = '2026-12-18'; s.session = { startedAt: 1000, endsAt: 2000, restUntil: 3000, visits: [], warned: true, ended: false, extended: false };
    Object.assign(m, { phase: 'RECOVERY', facilities: { fire: 2 }, epoch: 3, seq: 40, open: ['3|1|fire|houseN2'], rewarded: ['3|0|rescue|1'], damage: 35, bossWins: 1, paradeDone: true, gifts: ['ferris'], stats: { rescued: 4, repaired: 5, built: 2 } });
    expect(parseSave(JSON.stringify(s))).toEqual(s);
  });
  it.each([['壊れた文字列', '{oops'], ['null', 'null'], ['配列', '[]'], ['数字', '3'], ['でたらめな中身', '{"version":2,"coins":"x","maps":{"kotokoto":{"phase":"ZZZ","facilities":{"fire":99,"moon":2},"open":["a","1|1|nope|x"]}}}']])('%s でも起動できる', (_, text) => {
    const s = parseSave(text);
    expect(s.version).toBe(SAVE_VERSION);
    expect(mapOf(s).phase).toBe('INTRO');
    expect(mapOf(s).open).toEqual([]);
    expect(Object.keys(mapOf(s).facilities).every((k) => k === 'fire')).toBe(true);
    expect(mapOf(s).facilities.fire ?? 3).toBe(3);
  });
  it('保存が使えなくても落ちない', () => {
    const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() {} };
    expect(loadSave(bad).coins).toBe(0);
    expect(() => createGameStore(bad).getState().checkDaily()).not.toThrow();
  });
});

describe('v1 からの移行', () => {
  it('コイン・日付・音の設定は、そのまま', () => {
    const s = parseSave(v1([]));
    expect(s).toMatchObject({ version: 3, coins: 70, lastGrant: '2026-12-17', sound: { muted: true, bgm: 0.3, se: 0.4 }, session: null });
    expect(mapOf(s)).toMatchObject({ phase: 'INTRO', facilities: {}, gifts: [] });
  });
  it('車両を施設レベルに読み替え、差額を返す', () => {
    // はしご車100+ヘリ200=300 → 消防署Lv3(150)、ショベル100 → 建設Lv2(80)
    const s = parseSave(v1(['fire_ladder', 'fire_heli', 'site_excavator', 'car_bus', 'park_ferris', 'unknown']));
    expect(mapOf(s).facilities).toEqual({ fire: 3, works: 2 });
    expect(s.coins).toBe(70 + 150 + 20);
    expect(mapOf(s).gifts.sort()).toEqual(['bus', 'ferris']);
  });
  it('何度読んでも補償は一度だけ。元のデータの写しを残す', () => {
    const st = memoryStorage({ [SAVE_KEY]: v1(['fire_heli']) });
    const a = loadSave(st), b = loadSave(st), c = loadSave(st);
    expect(a.coins).toBe(70 + 50);
    expect(b).toEqual(a); expect(c).toEqual(a);
    expect(JSON.parse(st.data.get(backupKey(1))!).version).toBe(1);
  });
});
