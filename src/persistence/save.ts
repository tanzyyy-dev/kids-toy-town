import { BALANCE } from '../game/config/balance';
import { defaultBuildsSave, parseBuilds } from '../game/build/logic';
import type { BuildsSave } from '../game/build/types';
import { isPhase, type Phase } from '../game/core/phase';
import { parseSession, type SessionData } from '../game/core/session';
import { DEFAULT_MAP, MAPS } from '../game/maps';
import { migrateUpgrades } from './migrations/v1';
import { migrateMaps } from './migrations/v2';

export const SAVE_KEY = 'kotokoto-town:save';
/** 旧版のセーブデータの写し。版ごとに、移行のときに一度だけ残す */
export const backupKey = (version: number) => `kotokoto-town:save-v${Math.max(1, version)}`;
export const SAVE_VERSION = 3;

export interface SoundSettings { muted: boolean; bgm: number; se: number; /** 音声ガイド。0 なら話さない */ voice: number }
export type RaidKind = 'normal' | 'metal';
/** マップごとの進み具合 */
export interface MapSave {
  /** 選んで遊んだことがある */
  played: boolean;
  phase: Phase;
  facilities: Record<string, number>;
  /** 壊れた回数。事件の通し番号が、襲来をまたいで重ならないようにする */
  epoch: number;
  seq: number;
  /** 終わっていない事件。「epoch|番号|種類|対象」 */
  open: string[];
  /** 途中の作業 [事件, 進み具合 0〜1]。はなれているあいだは進まず、戻ると続きから */
  work: (readonly [string, number])[];
  /** コインを渡し終えた事件。同じ事件に二度渡さない */
  rewarded: string[];
  /** 今回の復興で、最初に壊れていた数。街の活気の戻り方に使う */
  damage: number;
  bossWins: number;
  paradeDone: boolean;
  /** 休憩が明けたので、ボスがもう1回だけ遊びに来る。来たら消える */
  back: boolean;
  /** ボスが、この街で待っている。訪ねると現れて暴れる。休憩やセッションをまたいでも消えない */
  raid: RaidKind | null;
  /** いまの被害と、これからの再戦が、メタルボスのもの */
  metal: boolean;
  /** 暴れている途中で中断したとき、まだ壊していないもの */
  left: string[];
  /** もらう権利はあるのに、まだ渡していないコイン [目印, 枚数]。この街へ戻ったときに渡す */
  due: (readonly [string, number])[];
  /** 平和なときの、次の「おてつだい」までの秒数 */
  jobIn: number;
  gifts: string[];
  stats: { rescued: number; repaired: number; built: number };
}
export interface SaveData {
  version: number;
  coins: number;
  /** 端末のローカル日付 YYYY-MM-DD。null は未付与 */
  lastGrant: string | null;
  sound: SoundSettings;
  /** 最後に遊んだマップ。終わりの襲来は、ここだけに来る */
  mapId: string;
  maps: Record<string, MapSave>;
  /** マップを変えても共通 */
  session: SessionData | null;
  /** ブロック建築システム（解放状態・作品ごとの進捗） */
  builds: BuildsSave;
}
export type SaveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const defaultMapSave = (): MapSave => ({
  played: false, phase: 'INTRO', facilities: {}, epoch: 0, seq: 0, open: [], work: [], rewarded: [], damage: 0, bossWins: 0, paradeDone: false, back: false, raid: null, metal: false, left: [], due: [], jobIn: 0, gifts: [],
  stats: { rescued: 0, repaired: 0, built: 0 },
});
export const defaultSave = (): SaveData => ({
  version: SAVE_VERSION, coins: 0, lastGrant: null, sound: { muted: false, bgm: 0.6, se: 0.8, voice: 0.9 },
  mapId: DEFAULT_MAP, maps: Object.fromEntries(Object.keys(MAPS).map((id) => [id, defaultMapSave()])), session: null,
  builds: defaultBuildsSave(),
});
export const mapOf = (s: SaveData): MapSave => s.maps[s.mapId]!;

type Dict = Record<string, unknown>;
const dict = (v: unknown): Dict => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Dict) : {});
const volume = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const strings = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : []);

function parseMap(id: string, v: unknown): MapSave {
  const d = dict(v), def = MAPS[id]!, base = defaultMapSave(), st = dict(d.stats), lv = dict(d.facilities);
  const facilities: Record<string, number> = {};
  for (const f of def.facilities) { const n = Math.min(count(lv[f.id]), f.levels.length); if (n) facilities[f.id] = n; }
  const open = strings(d.open).filter((s) => { const p = s.split('|'); return p.length === 4 && Object.hasOwn(def.incidents, p[2]!); });
  const work = (Array.isArray(d.work) ? d.work : []).flatMap((w): [string, number][] => (Array.isArray(w) && open.includes(w[0] as string) ? [[w[0] as string, volume(w[1], 0)]] : []));
  const due = (Array.isArray(d.due) ? d.due : []).flatMap((w): [string, number][] => (Array.isArray(w) && typeof w[0] === 'string' && count(w[1]) ? [[w[0], count(w[1])]] : []));
  return {
    played: d.played === true, work,
    phase: isPhase(d.phase) ? d.phase : base.phase, facilities, epoch: count(d.epoch), seq: count(d.seq), open, rewarded: strings(d.rewarded),
    damage: count(d.damage), bossWins: count(d.bossWins), paradeDone: d.paradeDone === true, back: d.back === true, raid: d.raid === 'metal' || d.raid === 'normal' ? d.raid : null, metal: d.metal === true, left: strings(d.left).filter((x) => open.includes(x)), due, jobIn: count(d.jobIn), gifts: strings(d.gifts).filter((g) => def.gifts.includes(g)),
    stats: { rescued: count(st.rescued), repaired: count(st.repaired), built: count(st.built) },
  };
}

/** 読めない項目だけを初期値に戻す。全部だめでも必ず遊べる状態を返す。旧版はここで移行する。 */
export function parseSave(raw: string | null): SaveData {
  const base = defaultSave();
  if (!raw) return base;
  let d: Dict;
  try { d = dict(JSON.parse(raw)); } catch { return base; }
  const sound = dict(d.sound);
  const lastGrant = typeof d.lastGrant === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.lastGrant) ? d.lastGrant : null;
  const coinsOk = typeof d.coins === 'number' && Number.isFinite(d.coins) && d.coins >= 0;
  const out: SaveData = {
    ...base,
    coins: coinsOk ? Math.floor(d.coins as number) : lastGrant ? BALANCE.economy.initialCoins : 0,
    lastGrant,
    sound: { muted: sound.muted === true, bgm: volume(sound.bgm, base.sound.bgm), se: volume(sound.se, base.sound.se), voice: volume(sound.voice, base.sound.voice) },
  };
  if (count(d.version) < 2) {
    const m = migrateUpgrades(d.upgrades);
    out.coins += m.refund;
    out.maps[DEFAULT_MAP] = { ...defaultMapSave(), played: true, facilities: m.facilities, gifts: m.gifts };
    return out;
  }
  const maps = count(d.version) < 3 ? migrateMaps(d.maps) : dict(d.maps);
  for (const id of Object.keys(MAPS)) if (maps[id] !== undefined) out.maps[id] = parseMap(id, maps[id]);
  if (typeof d.mapId === 'string' && out.maps[d.mapId]) out.mapId = d.mapId;
  out.session = parseSession(d.session);
  out.builds = parseBuilds(d.builds);
  return out;
}

/** プライベートモードなどで localStorage が使えなくても、落とさない */
export function browserStorage(): SaveStorage | null {
  try { return window.localStorage; } catch { return null; }
}
export function loadSave(storage: SaveStorage | null): SaveData {
  try {
    const raw = storage?.getItem(SAVE_KEY) ?? null;
    const save = parseSave(raw);
    if (raw && storage) {
      let version = 0;
      try { version = count(dict(JSON.parse(raw)).version); } catch { /* 壊れたデータも写しは残す */ }
      if (version < SAVE_VERSION) {
        if (!storage.getItem(backupKey(version))) storage.setItem(backupKey(version), raw);
        storage.setItem(SAVE_KEY, JSON.stringify(save));
      }
    }
    return save;
  } catch { return defaultSave(); }
}
export function writeSave(storage: SaveStorage | null, data: SaveData) {
  try { storage?.setItem(SAVE_KEY, JSON.stringify(data)); } catch { /* 保存できなくても遊べる */ }
}
