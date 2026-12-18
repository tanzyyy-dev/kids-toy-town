import { BALANCE } from '../../config/balance';
import { nodeDef, type NodeId } from '../../config/layout';
import { clamp, damp, dampAngle, wrapAngle, type Rng } from '../../../utils/math';
import { findNodePath, neighbors } from '../traffic/roadGraph';
import { elevation } from '../traffic/traffic';

export type AnimalKind = 'cat' | 'dog';
export type AnimalPhase = 'walk' | 'nap' | 'sit' | 'play' | 'leave' | 'gone';
export type AnimalAct = 'none' | 'swipe' | 'love';

export interface AnimalWorld {
  rng: Rng;
  /** 近くの倒せるもの */
  findToppleTarget(x: number, z: number, range: number): { id: string; x: number; z: number } | null;
  topple(id: string): void;
  /** 犬が追いかける車の行き先 */
  chaseNode(): NodeId | null;
  emit(kind: 'meow' | 'bark' | 'love' | 'step' | 'zzz', a: Animal): void;
}

const NAP_HEADING = -0.62;
/** こちらを向くときの向き。横画面と縦画面のカメラの中間 */
const CAMERA_HEADING = 0.85;

/**
 * 巨大な猫と犬。道路のノードを目印に、向きを変えながら歩く。
 * phase は訪問全体の流れ、act はその場の短いしぐさ。
 */
export class Animal {
  x: number; y = 0; z: number;
  heading: number;
  speed = 0;
  phase: AnimalPhase = 'walk';
  act: AnimalAct = 'none';
  actT = 0;
  phaseT = 0;
  age = 0;
  /** 歩幅アニメーションの位相 */
  gait = 0;
  /** 0: 立っている … 1: 寝転がっている */
  lie = 0;
  napped = false;
  mischief = 0;
  private cooldown = 4;
  private swipe: { id: string; x: number; z: number; done: boolean } | null = null;
  private last: NodeId;
  private route: NodeId[] = [];
  private napLength: number;
  private talk = 3;
  private maxAge: number;

  constructor(readonly kind: AnimalKind, entry: NodeId, private readonly world: AnimalWorld) {
    const n = nodeDef(entry);
    this.x = n.x * 1.08; this.z = n.z;
    this.heading = Math.atan2(-n.x, 0);
    this.last = entry;
    this.route = [entry === 'wo' ? 'w' : 'e'];
    this.napLength = world.rng.in(BALANCE.animals.napDuration);
    this.maxAge = BALANCE.animals.duration[kind];
    this.y = elevation(this.x);
  }

  get radius() { return this.kind === 'cat' ? 2.3 : 2; }
  get cruise() { return this.kind === 'cat' ? 2.1 : 3.9; }
  get onTray() { return Math.abs(this.x) < 22; }

  /** なでられた */
  pet() {
    if (this.phase === 'gone') return;
    this.act = 'love'; this.actT = 0; this.swipe = null;
    this.world.emit(this.kind === 'cat' ? 'meow' : 'bark', this);
    this.world.emit('love', this);
  }

  /** 迎えが来るので、その場で待つ */
  sit() { if (this.phase === 'walk' || this.phase === 'nap') { this.phase = 'sit'; this.phaseT = 0; this.act = 'none'; } }

  /** おもちゃをもらった。ひと遊びして、満足して帰る。 */
  giveToy() {
    if (this.phase === 'walk' || this.phase === 'nap' || this.phase === 'sit') { this.phase = 'play'; this.phaseT = 0; this.world.emit('love', this); }
  }

  startLeaving() {
    if (this.phase === 'leave' || this.phase === 'gone') return;
    this.phase = 'leave'; this.phaseT = 0;
    const here = this.route[0] ?? this.last;
    const w = findNodePath(here, 'wo'), e = findNodePath(here, 'eo');
    this.route = this.x < 0 ? w : e;
  }

  private chooseNext(): NodeId {
    const { rng } = this.world;
    const here = this.last;
    if (this.kind === 'dog') {
      const t = this.world.chaseNode();
      if (t && t !== here) {
        const p = findNodePath(here, t);
        if (p[1] && !nodeDef(p[1]).outside) return p[1];
      }
    }
    const opts = neighbors(here);
    const ahead = opts.filter((n) => {
      const d = nodeDef(n);
      return Math.abs(wrapAngle(Math.atan2(d.x - this.x, d.z - this.z) - this.heading)) < 2.2;
    });
    return rng.pick(ahead.length ? ahead : opts);
  }

  update(dt: number) {
    if (this.phase === 'gone') return;
    this.age += dt; this.phaseT += dt; this.actT += dt; this.cooldown -= dt; this.talk -= dt;
    let want = this.phase === 'leave' ? this.cruise * 1.25 : this.cruise;

    if (this.talk < 0) {
      this.talk = this.world.rng.range(7, 13);
      if (this.phase === 'nap') this.world.emit('zzz', this);
      else this.world.emit(this.kind === 'cat' ? 'meow' : 'bark', this);
    }
    if (this.phase === 'nap') {
      want = 0;
      // 寝顔とおなかがカメラから見える向きに、くるっと回る
      if (this.act === 'none') this.heading = dampAngle(this.heading, NAP_HEADING, 2.2, dt);
      if (this.phaseT > this.napLength) { this.phase = 'walk'; this.phaseT = 0; }
    }
    if (this.phase === 'play') {
      want = 0;
      if (this.phaseT > 4) this.startLeaving();
    }
    if (this.phase === 'sit') want = 0;
    if (this.act === 'love' || this.phase === 'play' || this.phase === 'sit') this.heading = dampAngle(this.heading, CAMERA_HEADING, 5, dt);
    if (this.act === 'love') { want = 0; if (this.actT > 2.2) this.act = 'none'; }
    if (this.act === 'swipe') { want = 0; this.updateSwipe(dt); }
    else if (this.phase === 'walk' && this.act === 'none') this.maybeMischief();
    if (this.age > this.maxAge && this.phase === 'walk' && this.act === 'none') this.startLeaving();

    this.lie = damp(this.lie, this.phase === 'nap' && this.act !== 'love' ? 1 : 0, 3, dt);
    // 起き上がりきるまでは歩かない
    if (this.lie > 0.15) want = 0;
    this.move(want, dt);
  }

  private move(want: number, dt: number) {
    if (want > 0) {
      let next = this.route[0];
      if (!next) { next = this.phase === 'leave' ? (this.x < 0 ? 'wo' : 'eo') : this.chooseNext(); this.route.push(next); }
      const n = nodeDef(next);
      const dx = n.x - this.x, dz = n.z - this.z;
      const diff = wrapAngle(Math.atan2(dx, dz) - this.heading);
      // 大きく曲がるときは、ほぼその場で向きを変えるので道からはみ出さない
      want *= clamp(1.15 - Math.abs(diff) * 0.75, 0.12, 1);
      this.heading += clamp(diff, -2.6 * dt, 2.6 * dt);
      if (Math.hypot(dx, dz) < 1.1) {
        this.last = this.route.shift()!;
        if (nodeDef(this.last).outside && this.phase === 'leave') { this.phase = 'gone'; return; }
      }
      // 猫は、道のまんなかでごろん
      if (this.kind === 'cat' && !this.napped && this.phase === 'walk' && this.age > 8) {
        const d1 = Math.hypot(dx, dz);
        const p = nodeDef(this.last);
        const d0 = Math.hypot(p.x - this.x, p.z - this.z);
        if (Math.abs(d0 - d1) < 1.2 && this.onTray) { this.phase = 'nap'; this.phaseT = 0; this.napped = true; want = 0; this.talk = 2; }
      }
    }
    this.speed = damp(this.speed, want, 6, dt);
    this.x += Math.sin(this.heading) * this.speed * dt;
    this.z += Math.cos(this.heading) * this.speed * dt;
    this.y = elevation(this.x);
    this.gait += this.speed * dt * (this.kind === 'cat' ? 1.55 : 1.7);
  }

  private maybeMischief() {
    const E = BALANCE.animals;
    if (this.mischief >= E.mischiefMax || this.cooldown > 0 || !this.onTray) return;
    const t = this.world.findToppleTarget(this.x, this.z, E.mischiefRange);
    if (!t) { this.cooldown = 0.4; return; }
    this.swipe = { ...t, done: false };
    this.act = 'swipe'; this.actT = 0;
    this.cooldown = E.mischiefCooldown;
    this.mischief++;
  }

  private updateSwipe(dt: number) {
    const s = this.swipe;
    if (!s) { this.act = 'none'; return; }
    this.heading = dampAngle(this.heading, Math.atan2(s.x - this.x, s.z - this.z), 5, dt);
    if (!s.done && this.actT > 1.05) { s.done = true; this.world.topple(s.id); }
    if (this.actT > 2) { this.act = 'none'; this.swipe = null; }
  }
}
