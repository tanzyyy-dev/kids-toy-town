import { BALANCE } from '../../config/balance';
import { EDGES, nodeDef, type NodeId } from '../../config/layout';
import { MAP } from '../../maps';
import type { Rng } from '../../../utils/math';
import type { Unit } from '../facilities/facilities';
import type { PeopleSystem, Person } from '../population/people';
import { nearestWalk, type Pt } from '../population/walkways';
import { findNodePath } from '../traffic/roadGraph';
import { elevation } from '../traffic/traffic';

const len = (way: readonly Pt[]) => way.reduce((a, p, i) => (i ? a + Math.hypot(p.x - way[i - 1]!.x, p.z - way[i - 1]!.z) : 0), 0);

/** 街の外から、道路を通って (x, z) の前まで駆けこむ道。いちばん近い入口を選ぶ */
export function dashWay(x: number, z: number, reach: number): Pt[] {
  let near = { a: '' as NodeId, b: '' as NodeId, x: 0, z: 0, d: Infinity };
  for (const [a, b] of EDGES) {
    const A = nodeDef(a), B = nodeDef(b);
    if (A.outside || B.outside) continue;
    const dx = B.x - A.x, dz = B.z - A.z, t = Math.min(1, Math.max(0, ((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz)));
    const px = A.x + dx * t, pz = A.z + dz * t, d = Math.hypot(px - x, pz - z);
    if (d < near.d) near = { a, b, x: px, z: pz, d };
  }
  let best: Pt[] = [];
  for (const id of MAP.entries) for (const end of [near.a, near.b]) {
    const way: Pt[] = findNodePath(id, end).map((n) => ({ x: nodeDef(n).x, z: nodeDef(n).z }));
    way[0] = { x: way[0]!.x * 1.08, z: way[0]!.z };
    way.push({ x: near.x, z: near.z });
    if (!best.length || len(way) < len(best)) best = way;
  }
  // 道から届かないときは、手が届くところまで近づく
  if (near.d > reach) { const k = (near.d - reach) / near.d; best.push({ x: near.x + (x - near.x) * k, z: near.z + (z - near.z) * k }); }
  return best;
}

export interface RascalHooks {
  /** いたずらの瞬間。できなければ false */
  act(r: Rascal): boolean;
  /** 近くにいて、追いかけられる警官とパトカー */
  police(r: Rascal): { officer: Person | null; unit: Unit | null };
  pursue(unit: Unit, side: 1 | -1): void;
  emit(kind: 'peek' | 'laugh' | 'whistle' | 'dodge' | 'startled' | 'puff', at: Pt): void;
}
export type RascalJob = { kind: 'fire' | 'rescue'; target: string; x: number; z: number };

/**
 * いたずら者。ぬき足さし足で来て、いたずらをして、走って逃げる。
 * 警官が近くにいれば追いかけるが、かならず逃げ切る。だれもつかまらず、けがもしない。
 */
export class Rascal {
  readonly body: Person;
  stage: 'come' | 'sneak' | 'act' | 'flee' | 'gone' = 'come';
  t = 0;
  officer: Person | null = null;
  private side: 1 | -1;
  private repath = 0;
  private dodged = false;

  constructor(readonly job: RascalJob, private readonly people: PeopleSystem, private readonly rng: Rng, private readonly hooks: RascalHooks) {
    this.side = job.x < 0 ? -1 : 1;
    this.body = people.addGuest({ ...this.gate(), shirt: '#f4f1ea', pants: '#4a4668', hair: '#4a4668' }, '#4a4668');
    const w = nearestWalk(job.x, job.z);
    this.run({ x: w.x, z: w.z }, BALANCE.pranks.come, () => this.sneak());
  }
  /** 出入りする、街の外の点 */
  private gate(): Pt { const n = nodeDef(MAP.entries[this.side < 0 ? 0 : 1]); return { x: n.x, z: n.z }; }
  private to(s: Rascal['stage']) { this.stage = s; this.t = 0; }
  private run(to: Pt, speed: number, then: () => void) { this.people.walkTo(this.body, to, true, then); this.body.speed = speed; }
  private sneak() {
    this.to('sneak');
    this.hooks.emit('peek', this.body);
    const { x, z } = this.job, d = Math.hypot(this.body.x - x, this.body.z - z) || 1, reach = this.job.kind === 'fire' ? 2.5 : 0.9;
    const k = Math.min(1, reach / d);
    this.run({ x: x + (this.body.x - x) * k, z: z + (this.body.z - z) * k }, BALANCE.pranks.sneak, () => {
      this.to('act');
      this.people.work(this.body, this.job.kind === 'fire' ? 'torch' : 'boo', this.job);
    });
  }
  /** 逃げる。hit は、いたずらをしたあとかどうか */
  flee(hit = false) {
    if (this.stage === 'flee' || this.stage === 'gone') return;
    this.to('flee');
    this.side = this.body.x < 0 ? -1 : 1;
    this.run(this.gate(), BALANCE.pranks.flee, () => this.to('gone'));
    if (!hit) return;
    const p = this.hooks.police(this);
    if (p.unit) this.hooks.pursue(p.unit, this.side);
    if (p.officer) { this.officer = p.officer; p.officer.task = 'chase'; p.officer.hop = 1; this.hooks.emit('whistle', p.officer); }
  }
  /** 見つかった（タップされた）。びっくりして、何もせずに逃げる。いたずらの前なら true */
  caughtLooking(): boolean {
    const before = this.stage !== 'flee' && this.stage !== 'gone';
    this.body.hop = 1;
    this.hooks.emit('startled', this.body);
    this.flee();
    return before;
  }

  update(dt: number) {
    const b = this.body;
    this.t += dt;
    b.y = elevation(b.x, b.z);
    if (this.stage === 'act' && this.t > (this.job.kind === 'fire' ? 1.3 : 0.5)) {
      const ok = this.hooks.act(this);
      if (ok) { b.hop = 1; this.hooks.emit('laugh', b); }
      this.flee(ok);
    }
    if (this.stage === 'flee' && this.rng.chance(dt * 5)) this.hooks.emit('puff', b);
    this.chase(dt);
  }
  private chase(dt: number) {
    const o = this.officer, b = this.body;
    if (!o) return;
    if (o.task !== 'chase') { this.officer = null; return; }
    if (this.stage === 'gone' || Math.abs(b.x) > 18) {
      // 逃げられた。手をふり上げて見送り、持ち場へ帰る
      this.officer = null;
      this.people.work(o, 'guide', { x: b.x, z: b.z });
      o.path = []; o.then = null;
      this.people.later(o, 1.8, () => { if (o.task === 'chase') { this.people.release(o); this.people.goHome(o); } });
      return;
    }
    const d = Math.hypot(o.x - b.x, o.z - b.z);
    if (d < 1.7 && !this.dodged) { this.dodged = true; b.hop = 1; o.hop = 1; this.hooks.emit('dodge', b); }
    this.repath -= dt;
    if (this.repath < 0) { this.repath = 0.35; this.people.walkTo(o, { x: b.x, z: b.z }, true); }
    // あと少しのところで、いつも届かない
    o.speed = d < 2.4 ? BALANCE.pranks.flee * 0.55 : BALANCE.pranks.officer;
  }
}
