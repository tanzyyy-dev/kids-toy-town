import { MAP } from '../../maps';
import type { IncidentDef, IncidentKind } from '../../maps/types';

/** open: 頼まれるのを待っている / queued: 手があくのを待っている / going: 向かっている / working: 作業中 */
export type IncidentState = 'open' | 'queued' | 'going' | 'working' | 'done';
export interface Incident {
  /** 「epoch|番号|種類|対象」。報酬を二重に渡さないための目印にもなる */
  id: string;
  kind: IncidentKind;
  target: string;
  def: IncidentDef;
  x: number; y: number; z: number;
  state: IncidentState;
  progress: number;
  /** いまの状態になってからの時間 */
  t: number;
  /** 起きてからの時間 */
  age: number;
  /** 完了に必要な秒数。担当が決まったときに入る */
  duration: number;
  people: number[];
  unit: string | null;
  /** だれが頼んだか。画面の反応の大きさに使う */
  by: 'user' | 'auto' | null;
  /** 保存しない、その場かぎりの事件（猫・渋滞・再戦中など） */
  temp: boolean;
}

/** このマップで起きる事件の決まり。ないものを聞くのは、プログラムの間違い */
export const incidentDef = (k: IncidentKind) => {
  const d = MAP.incidents[k];
  if (!d) throw new Error(`no incident ${k} in ${MAP.id}`);
  return d;
};
export const parseIncidentId = (id: string) => {
  const [epoch, seq, kind, target] = id.split('|');
  return { epoch: Number(epoch), seq: Number(seq), kind: kind as IncidentKind, target: target! };
};

/** 番号の頭の文字。m: メタルボスの被害（報酬が2倍） / w: 再戦のいたずら。「w1.0」は、1回目の1つ目 */
const tagOf = (id: string) => id.split('|')[1] ?? '';
export const isMetal = (id: string) => tagOf(id).startsWith('m');
export const isRaid = (id: string) => /^m?w/.test(tagOf(id));
/** 報酬を渡した記録に使う目印。再戦のいたずらは、やり直すと相手が変わるので、何回目の何番目かだけで見分ける */
export const claimKey = (id: string) => (isRaid(id) ? id.split('|').slice(0, 2).join('|') : id);

/** 事件の一覧と状態。だれが直すかは DispatchSystem が決める。 */
export class IncidentSystem {
  readonly all = new Map<string, Incident>();
  get list() { return [...this.all.values()]; }
  get open() { return this.list.filter((i) => i.state === 'open'); }
  /** 保存の対象になる、終わっていない事件 */
  get pending() { return this.list.filter((i) => !i.temp); }

  add(id: string, at: { x: number; y?: number; z: number }, temp = false): Incident | null {
    const p = parseIncidentId(id);
    // 同じ物に、事件を重ねない
    if (this.all.has(id) || this.find(p.kind, p.target)) return null;
    const i: Incident = { id, kind: p.kind, target: p.target, def: incidentDef(p.kind), x: at.x, y: at.y ?? 0, z: at.z, state: 'open', progress: 0, t: 0, age: 0, duration: 0, people: [], unit: null, by: null, temp };
    this.all.set(id, i);
    return i;
  }
  find(kind: IncidentKind, target: string) { return this.list.find((i) => i.kind === kind && i.target === target); }
  /** 同じ場所に起きている事件（種類を問わない） */
  at(target: string) { return this.list.find((i) => i.target === target && i.def.on !== 'person' && i.def.on !== 'float' && i.def.on !== 'road' && i.def.on !== 'plane'); }
  set(i: Incident, s: IncidentState) { i.state = s; i.t = 0; }
  request(id: string, by: 'user' | 'auto'): boolean {
    const i = this.all.get(id);
    if (!i || i.state !== 'open') return false;
    i.by = by;
    this.set(i, 'queued');
    return true;
  }
  remove(i: Incident) { i.state = 'done'; this.all.delete(i.id); }
  update(dt: number) { for (const i of this.all.values()) { i.t += dt; i.age += dt; } }
}
