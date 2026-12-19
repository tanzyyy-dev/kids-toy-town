import type { SfxName } from '../../audio/names';
import { clamp01, damp, lerp } from '../../utils/math';
import { findBlock } from './index';
import { LANES } from './paths';
import type { BlockDef, BuildWorkDef, BuildWorkSave } from './types';

export type JobState = 'idle' | 'delivering' | 'unloading' | 'crane_to_pickup' | 'crane_lift' | 'crane_swing' | 'crane_lower' | 'snap';

export interface BuildSimEvent {
  type: 'sfx';
  name: SfxName;
  rate?: number;
  volume?: number;
}
export interface BuildFxEvent {
  type: 'fx';
  kind: 'star' | 'confetti' | 'puff' | 'water' | 'firework';
  x: number;
  y: number;
  z: number;
  n: number;
}
export interface BuildNewsEvent {
  type: 'arrived' | 'progress' | 'almost' | 'stage_complete';
  stage: number;
  pct?: number;
}
export type BuildEvent = BuildSimEvent | BuildFxEvent | BuildNewsEvent;

export interface BuildBridge {
  /** 現在の作品セーブ状態を読む */
  get(): BuildWorkSave;
  /** 1ブロック設置を永続化する。完成した段階番号を返す */
  place(blockId: string): { placed: boolean; completedStage: number | null };
  /** 演出完了を記録 */
  markCelebrated(stage: number): void;
}

export interface TruckState {
  visible: boolean;
  x: number;
  z: number;
  heading: number;
  cargo: string[];
  phase: 'away' | 'in' | 'unload' | 'out';
  t: number;
}

export interface CraneState {
  /** 旋回角（ラジアン） */
  yaw: number;
  /** トロリー距離 */
  reach: number;
  /** フック高さ（ワールドY） */
  hookY: number;
  /** 現在つかんでいるブロック */
  blockId: string | null;
  blockRotY: number;
}

export interface WorkerState {
  id: number;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  heading: number;
  bob: number;
  cheer: number;
}

const DELIVER_SEC = 2.6;
const UNLOAD_SEC = 0.85;
const DRIVE_OUT_SEC = 2.6;
const TO_PICKUP_SEC = 0.45;
const LIFT_SEC = 0.45;
const SWING_SEC = 0.72;
const LOWER_SEC = 0.52;
const SNAP_SEC = 0.18;
const TIDY_AFTER = 3;
const TIDY_SEC = 1.4;
const MAX_TRUCK_LOAD = 10;
const LIFT_HEIGHT = 9.5;

/**
 * ブロック建築現場のシミュレーション。
 * React / Three.js に依存せず、Vitest から高速にテストできる。
 */
export class BuildSiteSim {
  state: JobState = 'idle';
  stateT = 0;
  time = 0;
  speed = 1;
  paused = false;

  /** トラックで運んできて、荷降ろし場でクレーン待ちのブロックID */
  pallet: string[] = [];
  /** いまクレーンが作業中のブロックID */
  activeId: string | null = null;
  /** 設置直後のぷっくり弾みアニメーション（blockId -> 残り時間 0..0.45） */
  bounces = new Map<string, number>();

  /** 段階完成のお祝い状態 */
  celebrating: { stage: number; t: number; duration: number } | null = null;

  /** 大完成のあとの片づけ。0: 工事中 … 1: クレーンも資材置き場もない、作品を眺める場所 */
  tidy = 0;

  /** 完成作品のインタラクティブなギミック状態 */
  gimmick = {
    // 城
    gateOpen: false,
    gateAngle: 0,
    drawbridgeDown: true,
    drawbridgeAngle: 0,
    lightsPulse: 0,
    fountainBoost: 0,
    paradeOn: false,
    paradeT: 0,
    friendsT: 0,
    flagBoost: 0,
    grandGateOpen: false,
    grandGateAngle: 0,
    // 船
    shipHornPulse: 0,
    shipFlagsBoost: 0,
    shipSteamBoost: 0,
    shipLightsPulse: 0,
    shipPoolBoost: 0,
    shipParadeOn: false,
    shipParadeT: 0,
    // 宇宙
    rocketCountdown: 0,
    rocketSteamBoost: 0,
    gantryOpen: false,
    gantryAngle: 0,
    controlLightsPulse: 0,
    dishBoost: 0,
    roverBoost: 0,
    roverT: 0,
    // 恐竜
    dinoBabyPulse: 0,
    dinoGateOpen: false,
    dinoGateAngle: 0,
    dinoBigPulse: 0,
    dinoPondPulse: 0,
    dinoLongneckPulse: 0,
    waterfallBoost: 0,
    dinoTramOn: true,
    dinoTramT: 0,
  };

  truck: TruckState;
  crane: CraneState;
  workers: WorkerState[];

  private listeners = new Set<(e: BuildEvent) => void>();
  private craneStart = { yaw: 0, reach: 3, hookY: 5, rotY: 0 };
  private craneTarget = { yaw: 0, reach: 3, hookY: 5, rotY: 0 };
  private lastAnnouncedPct = 0;
  private arrivedOnce = false;
  private readonly liftHeight: number;

  constructor(readonly def: BuildWorkDef, readonly bridge: BuildBridge) {
    const s = def.site;
    this.liftHeight = s.theme === 'space' ? 12.2 : LIFT_HEIGHT;
    this.truck = { visible: false, x: s.truckEnter[0], z: s.truckEnter[1], heading: Math.PI / 2, cargo: [], phase: 'away', t: 0 };
    const initAngle = Math.atan2(s.unloadAt[0] - s.craneAt[0], s.unloadAt[1] - s.craneAt[1]);
    this.crane = { yaw: initAngle, reach: 4.5, hookY: 5.2, blockId: null, blockRotY: 0 };
    this.workers = s.workers.map(([x, z], i) => ({ id: i, x, z, homeX: x, homeZ: z, heading: Math.PI / 4, bob: i * 1.4, cheer: 0 }));

    // 起動時に未再生の完成演出があれば後で手動/自動確認できるよう、ここでは進行率だけ記録
    const ws = bridge.get();
    if (this.finished(ws)) this.tidy = 1; // もう大完成しているなら、はじめから片づいている
    const curBlocks = def.stages[ws.stage]?.blocks ?? [];
    const placedSet = new Set(ws.placed);
    this.lastAnnouncedPct = curBlocks.length > 0 ? Math.floor((curBlocks.filter((b) => placedSet.has(b.id)).length / curBlocks.length) * 100) : 0;
  }

  on(fn: (e: BuildEvent) => void) {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }
  private emit(e: BuildEvent) { for (const fn of this.listeners) fn(e); }

  private finished(ws = this.bridge.get()) { return ws.completedStages.includes(this.def.stages.length - 1); }
  /** 大完成したら、最後の作業とお祝いの始まりを見せてから、ひと息で片づける */
  private tidyUp(dt: number) {
    const done = this.finished();
    if (!done) { this.tidy = 0; return; }
    if (this.tidy >= 1 || this.state !== 'idle' || this.truck.visible || (this.celebrating && this.celebrating.t < TIDY_AFTER)) return;
    if (this.tidy === 0) {
      const { craneAt, unloadAt } = this.def.site;
      for (const [x, z] of [craneAt, unloadAt]) this.emit({ type: 'fx', kind: 'puff', x, y: 0.8, z, n: 12 });
      this.emit({ type: 'sfx', name: 'repair', volume: 0.6 });
      for (const w of this.workers) w.cheer = 1;
    }
    this.tidy = Math.min(1, this.tidy + dt / TIDY_SEC);
  }

  private angleTo(x: number, z: number) {
    const [cx, cz] = this.def.site.craneAt;
    return Math.atan2(x - cx, z - cz);
  }
  private distTo(x: number, z: number) {
    const [cx, cz] = this.def.site.craneAt;
    return Math.hypot(x - cx, z - cz);
  }
  private lerpAngle(a: number, b: number, t: number) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }

  /** ギミックを操作する（タップ時） */
  tapGimmick(id: string): boolean {
    const ws = this.bridge.get();
    if (!ws.gimmicks.includes(id)) return false;
    const gDef = this.def.stages.flatMap((s) => s.gimmicks).find((g) => g.id === id);
    if (gDef) this.emit({ type: 'sfx', name: gDef.sfx, rate: 0.95 + Math.random() * 0.1, volume: 0.75 });

    const [ox, oz] = this.def.site.origin;
    switch (id) {
      case 'inner-gate':
        this.gimmick.gateOpen = !this.gimmick.gateOpen;
        this.emit({ type: 'fx', kind: 'star', x: ox, y: 1.5, z: oz + 2.0, n: 6 });
        break;
      case 'flags':
        this.gimmick.flagBoost = 1;
        this.emit({ type: 'fx', kind: 'star', x: ox, y: 6.2, z: oz - 0.35, n: 8 });
        break;
      case 'drawbridge':
        this.gimmick.drawbridgeDown = !this.gimmick.drawbridgeDown;
        this.emit({ type: 'fx', kind: 'puff', x: ox, y: 0.5, z: oz + 4.9, n: 5 });
        break;
      case 'lights':
        this.gimmick.lightsPulse = 1;
        this.emit({ type: 'fx', kind: 'star', x: ox - 4.3, y: 3.8, z: oz + 3.6, n: 8 });
        this.emit({ type: 'fx', kind: 'star', x: ox + 4.3, y: 3.8, z: oz + 3.6, n: 8 });
        break;
      case 'friends':
        for (const w of this.workers) w.cheer = 1;
        this.emit({ type: 'fx', kind: 'confetti', x: ox + 2.8, y: 2.0, z: oz + 1.2, n: 12 });
        break;
      case 'fountain':
        this.gimmick.fountainBoost = 1;
        this.emit({ type: 'fx', kind: 'water', x: ox, y: 2.2, z: oz + 6.2, n: 18 });
        break;
      case 'grand-gate':
        this.gimmick.grandGateOpen = !this.gimmick.grandGateOpen;
        this.emit({ type: 'fx', kind: 'star', x: ox, y: 2.2, z: oz + 3.9, n: 10 });
        break;
      case 'parade':
        this.gimmick.paradeOn = !this.gimmick.paradeOn;
        for (const w of this.workers) w.cheer = 1;
        this.emit({ type: 'fx', kind: 'confetti', x: ox, y: 2.5, z: oz + LANES.castle.cz, n: 24 });
        break;
      // みなとタウン：豪華客船
      case 'ship-horn':
        this.gimmick.shipHornPulse = 1;
        this.gimmick.shipSteamBoost = Math.max(this.gimmick.shipSteamBoost, 0.7);
        this.emit({ type: 'fx', kind: 'puff', x: ox - 0.7, y: 4.2, z: oz, n: 10 });
        break;
      case 'ship-flags':
        this.gimmick.shipFlagsBoost = 1;
        this.emit({ type: 'fx', kind: 'star', x: ox + 1.8, y: 4.4, z: oz, n: 8 });
        break;
      case 'ship-steam':
        this.gimmick.shipSteamBoost = 1;
        this.emit({ type: 'fx', kind: 'puff', x: ox - 0.9, y: 5.6, z: oz, n: 10 });
        this.emit({ type: 'fx', kind: 'puff', x: ox + 1.0, y: 5.6, z: oz, n: 10 });
        break;
      case 'ship-lights':
        this.gimmick.shipLightsPulse = 1;
        this.emit({ type: 'fx', kind: 'star', x: ox, y: 2.2, z: oz + 2.3, n: 10 });
        break;
      case 'ship-pool':
        this.gimmick.shipPoolBoost = 1;
        this.emit({ type: 'fx', kind: 'water', x: ox - 3.6, y: 3.8, z: oz, n: 16 });
        break;
      case 'ship-parade':
        this.gimmick.shipParadeOn = !this.gimmick.shipParadeOn;
        for (const w of this.workers) w.cheer = 1;
        this.emit({ type: 'fx', kind: 'confetti', x: ox, y: 2.5, z: oz + LANES.ship.cz, n: 22 });
        break;
      // そらタウン：ロケットと宇宙基地
      case 'rocket-countdown':
        this.gimmick.rocketCountdown = 1;
        this.gimmick.rocketSteamBoost = 1;
        this.emit({ type: 'fx', kind: 'puff', x: ox - 2.2, y: 1.2, z: oz, n: 14 });
        this.emit({ type: 'fx', kind: 'star', x: ox - 2.2, y: 9.2, z: oz, n: 10 });
        break;
      case 'rocket-steam':
        this.gimmick.rocketSteamBoost = 1;
        this.emit({ type: 'fx', kind: 'puff', x: ox - 2.2, y: 1.0, z: oz + 1.0, n: 12 });
        break;
      case 'gantry-arm':
        this.gimmick.gantryOpen = !this.gimmick.gantryOpen;
        this.emit({ type: 'fx', kind: 'star', x: ox + 0.5, y: 5.0, z: oz, n: 8 });
        break;
      case 'control-lights':
        this.gimmick.controlLightsPulse = 1;
        this.emit({ type: 'fx', kind: 'star', x: ox + 3.2, y: 2.8, z: oz + 2.4, n: 10 });
        break;
      case 'radar-dish':
        this.gimmick.dishBoost = 1;
        this.emit({ type: 'fx', kind: 'star', x: ox + 3.8, y: 4.4, z: oz - 3.0, n: 10 });
        break;
      case 'mars-rover':
        this.gimmick.roverBoost = 1;
        for (const w of this.workers) w.cheer = 0.8;
        this.emit({ type: 'fx', kind: 'confetti', x: ox + LANES.space.cx, y: 1.6, z: oz + LANES.space.cz, n: 12 });
        break;
      // やまタウン：恐竜パーク
      case 'dino-baby':
        this.gimmick.dinoBabyPulse = 1;
        this.emit({ type: 'fx', kind: 'star', x: ox - 1.5, y: 2.2, z: oz + 0.2, n: 8 });
        break;
      case 'park-gate':
        this.gimmick.dinoGateOpen = !this.gimmick.dinoGateOpen;
        this.emit({ type: 'fx', kind: 'star', x: ox, y: 2.4, z: oz + 4.4, n: 8 });
        break;
      case 'dino-big':
        this.gimmick.dinoBigPulse = 1;
        this.emit({ type: 'fx', kind: 'star', x: ox + 2.0, y: 3.4, z: oz - 0.6, n: 10 });
        break;
      case 'dino-pond':
        this.gimmick.dinoPondPulse = 1;
        this.emit({ type: 'fx', kind: 'water', x: ox - 2.6, y: 1.0, z: oz + 2.6, n: 14 });
        break;
      case 'dino-longneck':
        this.gimmick.dinoLongneckPulse = 1;
        for (const w of this.workers) w.cheer = 1;
        this.emit({ type: 'fx', kind: 'confetti', x: ox, y: 6.2, z: oz - 1.8, n: 14 });
        break;
      case 'waterfall':
        this.gimmick.waterfallBoost = 1;
        this.emit({ type: 'fx', kind: 'water', x: ox - 4.2, y: 3.0, z: oz - 3.6, n: 18 });
        break;
      case 'tour-tram':
        this.gimmick.dinoTramOn = !this.gimmick.dinoTramOn;
        for (const w of this.workers) w.cheer = 0.8;
        this.emit({ type: 'fx', kind: 'star', x: ox + LANES.dino.cx, y: 1.6, z: oz + LANES.dino.cz, n: 10 });
        break;
    }
    return true;
  }

  /** デバッグ用：指定段階の完成演出を再生する */
  replayCelebration(stage: number) {
    const s = this.def.stages[stage];
    if (!s) return;
    this.celebrating = { stage, t: 0, duration: s.celebration.fireworks ? 9.0 : 5.5 };
    for (const w of this.workers) w.cheer = 1;
    const [ox, oz] = this.def.site.origin;
    this.emit({ type: 'fx', kind: 'confetti', x: ox, y: 5.5, z: oz, n: s.celebration.confetti });
    if (s.celebration.fireworks) {
      this.gimmick.paradeOn = true;
      this.gimmick.shipParadeOn = true;
      this.gimmick.rocketCountdown = 1;
      this.gimmick.dinoTramOn = true;
      this.emit({ type: 'sfx', name: 'fanfare', volume: 0.7 });
      this.emit({ type: 'sfx', name: 'firework', volume: 0.65 });
      this.emit({ type: 'fx', kind: 'firework', x: ox - 3.5, y: 8.5, z: oz - 2.0, n: 28 });
      this.emit({ type: 'fx', kind: 'firework', x: ox + 3.5, y: 9.0, z: oz - 2.0, n: 28 });
    } else {
      this.emit({ type: 'sfx', name: 'builddone', volume: 0.7 });
      this.emit({ type: 'sfx', name: 'cheer', volume: 0.65 });
    }
  }

  /** 次のブロックキューを整理する（すでに設置済み・荷降ろし済み・作業中のものを除外） */
  private pendingForTruck(): string[] {
    const ws = this.bridge.get();
    const placedSet = new Set(ws.placed);
    const busySet = new Set([...this.pallet, ...this.truck.cargo, ...(this.activeId ? [this.activeId] : [])]);
    return ws.queue.filter((id) => !placedSet.has(id) && !busySet.has(id));
  }

  private getActiveBlock(): BlockDef | undefined {
    return this.activeId ? findBlock(this.def, this.activeId) : undefined;
  }

  private startCraneToPickup(nextId: string) {
    this.activeId = nextId;
    this.crane.blockId = null;
    this.state = 'crane_to_pickup';
    this.stateT = 0;
    const [ux, uz] = this.def.site.unloadAt;
    this.craneStart = { yaw: this.crane.yaw, reach: this.crane.reach, hookY: this.crane.hookY, rotY: 0 };
    this.craneTarget = { yaw: this.angleTo(ux, uz), reach: this.distTo(ux, uz), hookY: 1.4, rotY: 0 };
  }

  update(rawDt: number) {
    const clamped = Math.min(rawDt, 0.2);
    if (clamped <= 0) return;

    // ギミック・弾みはポーズ中でなければ常に滑らかに進める
    const dt = clamped * (this.paused ? 0 : this.speed);
    if (dt <= 0) return;

    this.time += dt;

    // 設置直後の弾みタイマー
    for (const [id, rem] of this.bounces) {
      if (rem - dt <= 0) this.bounces.delete(id);
      else this.bounces.set(id, rem - dt);
    }

    // 完成演出タイマー
    if (this.celebrating) {
      this.celebrating.t += clamped;
      if (this.celebrating.stage === 2 && this.celebrating.t < 7.0) {
        const prevTick = Math.floor((this.celebrating.t - clamped) * 0.7);
        const curTick = Math.floor(this.celebrating.t * 0.7);
        if (curTick > prevTick) {
          const [ox, oz] = this.def.site.origin;
          const offX = Math.sin(curTick * 2.1) * 5.2;
          const offZ = Math.cos(curTick * 1.7) * 3.0 - 1.5;
          this.emit({ type: 'sfx', name: 'firework', rate: 0.9 + (curTick % 3) * 0.1, volume: 0.45 });
          this.emit({ type: 'fx', kind: 'firework', x: ox + offX, y: 8.2 + (curTick % 2) * 1.8, z: oz + offZ, n: 22 });
        }
      }
      if (this.celebrating.t >= this.celebrating.duration) {
        this.bridge.markCelebrated(this.celebrating.stage);
        this.celebrating = null;
      }
    }

    this.tidyUp(dt);

    // ギミック補間
    const gm = this.gimmick;
    gm.gateAngle = damp(gm.gateAngle, gm.gateOpen ? 1.25 : 0, 5, dt);
    gm.drawbridgeAngle = damp(gm.drawbridgeAngle, gm.drawbridgeDown ? 0 : 1.15, 4, dt);
    gm.grandGateAngle = damp(gm.grandGateAngle, gm.grandGateOpen ? 1.25 : 0, 5, dt);
    gm.flagBoost = Math.max(0, gm.flagBoost - dt * 0.5);
    gm.lightsPulse = Math.max(0, gm.lightsPulse - dt * 0.6);
    gm.fountainBoost = Math.max(0, gm.fountainBoost - dt * 0.4);
    gm.friendsT += dt;
    if (gm.paradeOn) gm.paradeT += dt;
    // 船
    gm.shipHornPulse = Math.max(0, gm.shipHornPulse - dt * 0.5);
    gm.shipFlagsBoost = Math.max(0, gm.shipFlagsBoost - dt * 0.45);
    gm.shipSteamBoost = Math.max(0, gm.shipSteamBoost - dt * 0.35);
    gm.shipLightsPulse = Math.max(0, gm.shipLightsPulse - dt * 0.55);
    gm.shipPoolBoost = Math.max(0, gm.shipPoolBoost - dt * 0.4);
    if (gm.shipParadeOn) gm.shipParadeT += dt;
    // 宇宙
    gm.rocketCountdown = Math.max(0, gm.rocketCountdown - dt * 0.25);
    gm.rocketSteamBoost = Math.max(0, gm.rocketSteamBoost - dt * 0.32);
    gm.gantryAngle = damp(gm.gantryAngle, gm.gantryOpen ? 0.95 : 0, 4, dt);
    gm.controlLightsPulse = Math.max(0, gm.controlLightsPulse - dt * 0.5);
    gm.dishBoost = Math.max(0, gm.dishBoost - dt * 0.35);
    gm.roverBoost = Math.max(0, gm.roverBoost - dt * 0.35);
    gm.roverT += dt * (1 + gm.roverBoost * 1.4);
    // 恐竜
    gm.dinoBabyPulse = Math.max(0, gm.dinoBabyPulse - dt * 0.55);
    gm.dinoGateAngle = damp(gm.dinoGateAngle, gm.dinoGateOpen ? 1.2 : 0, 5, dt);
    gm.dinoBigPulse = Math.max(0, gm.dinoBigPulse - dt * 0.45);
    gm.dinoPondPulse = Math.max(0, gm.dinoPondPulse - dt * 0.5);
    gm.dinoLongneckPulse = Math.max(0, gm.dinoLongneckPulse - dt * 0.4);
    gm.waterfallBoost = Math.max(0, gm.waterfallBoost - dt * 0.38);
    if (gm.dinoTramOn) gm.dinoTramT += dt;

    // 作業員の動き
    for (const w of this.workers) {
      w.bob += dt * (w.cheer > 0 ? 11 : this.state === 'idle' ? 2.5 : 5.5);
      w.cheer = Math.max(0, w.cheer - dt * 0.45);
      const targetAngle = this.activeId || this.tidy > 0
        ? Math.atan2(this.def.site.origin[0] - w.x, this.def.site.origin[1] - w.z)
        : Math.atan2(this.def.site.unloadAt[0] - w.x, this.def.site.unloadAt[1] - w.z);
      w.heading = this.lerpAngle(w.heading, targetAngle, Math.min(1, dt * 4));
    }

    // トラック退場アニメーション（クレーン作業と並列で走れる）
    if (this.truck.phase === 'out') {
      this.truck.t += dt;
      const u = clamp01(this.truck.t / DRIVE_OUT_SEC);
      const ease = u * u;
      const s = this.def.site;
      this.truck.x = lerp(s.unloadAt[0], s.truckExit[0], ease);
      this.truck.z = lerp(s.unloadAt[1], s.truckExit[1], ease);
      // 向きは変えず、来た道をバックで車庫へ戻る
      if (u >= 1) {
        this.truck.phase = 'away';
        this.truck.visible = false;
      }
    }

    // メインの建築ステートマシン（大きな dt でも安全に1ステップずつ進める）
    let budget = dt;
    let guard = 0;
    while (budget > 0 && guard++ < 8) {
      budget = this.stepMachine(budget);
    }
  }

  private stepMachine(dt: number): number {
    const s = this.def.site;
    this.stateT += dt;

    switch (this.state) {
      case 'idle': {
        // まずパレットに残っているブロックがあればすぐクレーン作業へ
        if (this.pallet.length > 0) {
          const next = this.pallet.shift()!;
          this.startCraneToPickup(next);
          return 0;
        }
        // トラックがまだ退場中なら一瞬待ってから次の便へ
        if (this.truck.phase === 'out') return 0;

        // キューに未搬入のブロックがあればトラックを呼ぶ
        const pending = this.pendingForTruck();
        if (pending.length > 0) {
          const load = pending.slice(0, MAX_TRUCK_LOAD);
          this.truck.visible = true;
          this.truck.phase = 'in';
          this.truck.t = 0;
          this.truck.cargo = load;
          this.truck.x = s.truckEnter[0];
          this.truck.z = s.truckEnter[1];
          this.truck.heading = Math.atan2(s.unloadAt[0] - s.truckEnter[0], s.unloadAt[1] - s.truckEnter[1]);
          this.state = 'delivering';
          this.stateT = 0;
          this.emit({ type: 'sfx', name: 'engine', rate: 0.95, volume: 0.45 });
        } else {
          // 待機中はクレーンをゆっくり休ませる
          this.crane.hookY = damp(this.crane.hookY, 5.2, 2.5, dt);
        }
        return 0;
      }

      case 'delivering': {
        const u = clamp01(this.stateT / DELIVER_SEC);
        const ease = 1 - (1 - u) * (1 - u);
        this.truck.x = lerp(s.truckEnter[0], s.unloadAt[0], ease);
        this.truck.z = lerp(s.truckEnter[1], s.unloadAt[1], ease);
        this.truck.heading = Math.atan2(s.unloadAt[0] - s.truckEnter[0], s.unloadAt[1] - s.truckEnter[1]);
        if (this.stateT >= DELIVER_SEC) {
          const rem = this.stateT - DELIVER_SEC;
          this.truck.phase = 'unload';
          this.truck.t = 0;
          this.state = 'unloading';
          this.stateT = 0;
          this.emit({ type: 'sfx', name: 'horn', rate: 1.05, volume: 0.45 });
          this.emit({ type: 'fx', kind: 'puff', x: s.unloadAt[0], y: 0.4, z: s.unloadAt[1], n: 5 });
          if (!this.arrivedOnce) {
            this.arrivedOnce = true;
            this.emit({ type: 'arrived', stage: this.bridge.get().stage });
          }
          return rem;
        }
        return 0;
      }

      case 'unloading': {
        if (this.stateT >= UNLOAD_SEC) {
          const rem = this.stateT - UNLOAD_SEC;
          this.pallet.push(...this.truck.cargo);
          this.truck.cargo = [];
          this.truck.phase = 'out';
          this.truck.t = 0;
          this.emit({ type: 'sfx', name: 'blocksnap', rate: 0.85, volume: 0.55 });
          if (this.pallet.length > 0) {
            this.startCraneToPickup(this.pallet.shift()!);
          } else {
            this.state = 'idle';
            this.stateT = 0;
          }
          return rem;
        }
        return 0;
      }

      case 'crane_to_pickup': {
        const u = clamp01(this.stateT / TO_PICKUP_SEC);
        const e = u * u * (3 - 2 * u);
        this.crane.yaw = this.lerpAngle(this.craneStart.yaw, this.craneTarget.yaw, e);
        this.crane.reach = lerp(this.craneStart.reach, this.craneTarget.reach, e);
        this.crane.hookY = lerp(this.craneStart.hookY, this.craneTarget.hookY, e);
        if (this.stateT >= TO_PICKUP_SEC) {
          const rem = this.stateT - TO_PICKUP_SEC;
          this.crane.blockId = this.activeId;
          this.crane.blockRotY = 0;
          this.craneStart = { yaw: this.crane.yaw, reach: this.crane.reach, hookY: this.crane.hookY, rotY: 0 };
          this.craneTarget = { yaw: this.crane.yaw, reach: this.crane.reach, hookY: this.liftHeight, rotY: 0 };
          this.state = 'crane_lift';
          this.stateT = 0;
          this.emit({ type: 'sfx', name: 'winch', rate: 1.05, volume: 0.25 });
          return rem;
        }
        return 0;
      }

      case 'crane_lift': {
        const b = this.getActiveBlock();
        if (!b) { this.activeId = null; this.crane.blockId = null; this.state = 'idle'; this.stateT = 0; return 0; }
        const u = clamp01(this.stateT / LIFT_SEC);
        const e = 1 - (1 - u) * (1 - u);
        const liftY = Math.max(this.liftHeight, b.pos[1] + 2.4);
        this.crane.hookY = lerp(this.craneStart.hookY, liftY, e);
        if (this.stateT >= LIFT_SEC) {
          const rem = this.stateT - LIFT_SEC;
          const tx = s.origin[0] + b.pos[0], tz = s.origin[1] + b.pos[2];
          this.craneStart = { yaw: this.crane.yaw, reach: this.crane.reach, hookY: this.crane.hookY, rotY: 0 };
          this.craneTarget = { yaw: this.angleTo(tx, tz), reach: this.distTo(tx, tz), hookY: Math.max(this.liftHeight, b.pos[1] + 2.2), rotY: b.rotY };
          this.state = 'crane_swing';
          this.stateT = 0;
          return rem;
        }
        return 0;
      }

      case 'crane_swing': {
        const b = this.getActiveBlock();
        if (!b) { this.activeId = null; this.crane.blockId = null; this.state = 'idle'; this.stateT = 0; return 0; }
        const u = clamp01(this.stateT / SWING_SEC);
        const e = u * u * (3 - 2 * u);
        this.crane.yaw = this.lerpAngle(this.craneStart.yaw, this.craneTarget.yaw, e);
        this.crane.reach = lerp(this.craneStart.reach, this.craneTarget.reach, e);
        this.crane.hookY = lerp(this.craneStart.hookY, this.craneTarget.hookY, e);
        this.crane.blockRotY = lerp(this.craneStart.rotY, this.craneTarget.rotY, e);
        if (this.stateT >= SWING_SEC) {
          const rem = this.stateT - SWING_SEC;
          this.craneStart = { yaw: this.crane.yaw, reach: this.crane.reach, hookY: this.crane.hookY, rotY: b.rotY };
          this.craneTarget = { yaw: this.crane.yaw, reach: this.crane.reach, hookY: b.pos[1] + 0.08, rotY: b.rotY };
          this.state = 'crane_lower';
          this.stateT = 0;
          return rem;
        }
        return 0;
      }

      case 'crane_lower': {
        const b = this.getActiveBlock();
        if (!b) { this.activeId = null; this.crane.blockId = null; this.state = 'idle'; this.stateT = 0; return 0; }
        const u = clamp01(this.stateT / LOWER_SEC);
        const e = u * u;
        this.crane.hookY = lerp(this.craneStart.hookY, this.craneTarget.hookY, e);
        this.crane.blockRotY = b.rotY;
        if (this.stateT >= LOWER_SEC) {
          const rem = this.stateT - LOWER_SEC;
          this.finishBlock(b);
          this.state = 'snap';
          this.stateT = 0;
          return rem;
        }
        return 0;
      }

      case 'snap': {
        if (this.stateT >= SNAP_SEC) {
          const rem = this.stateT - SNAP_SEC;
          this.activeId = null;
          if (this.pallet.length > 0) {
            this.startCraneToPickup(this.pallet.shift()!);
          } else {
            this.state = 'idle';
            this.stateT = 0;
          }
          return rem;
        }
        return 0;
      }
    }
  }

  private finishBlock(b: BlockDef) {
    const res = this.bridge.place(b.id);
    this.crane.blockId = null;
    if (!res.placed) return;

    const [ox, oz] = this.def.site.origin;
    const x = ox + b.pos[0], y = b.pos[1] + b.scale[1] * 0.6, z = oz + b.pos[2];
    this.bounces.set(b.id, 0.42);
    this.emit({ type: 'sfx', name: 'blocksnap', rate: 0.96 + Math.random() * 0.12, volume: 0.68 });
    this.emit({ type: 'fx', kind: 'star', x, y, z, n: 4 });
    for (const w of this.workers) w.cheer = Math.max(w.cheer, 0.25);

    const ws = this.bridge.get();
    const curStage = ws.stage;
    const stageList = this.def.stages[curStage]?.blocks ?? [];
    const placedSet = new Set(ws.placed);
    const pct = stageList.length > 0 ? Math.floor((stageList.filter((x) => placedSet.has(x.id)).length / stageList.length) * 100) : 0;

    if (res.completedStage !== null) {
      this.replayCelebration(res.completedStage);
      this.emit({ type: 'stage_complete', stage: res.completedStage, pct: 100 });
      this.lastAnnouncedPct = 0;
    } else if (this.lastAnnouncedPct < 50 && pct >= 50) {
      this.lastAnnouncedPct = 50;
      this.emit({ type: 'progress', stage: curStage, pct });
    } else if (this.lastAnnouncedPct < 85 && pct >= 85 && pct < 100) {
      this.lastAnnouncedPct = 85;
      this.emit({ type: 'almost', stage: curStage, pct });
    }
  }
}
