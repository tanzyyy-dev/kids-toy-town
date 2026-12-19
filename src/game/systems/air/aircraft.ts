import { AIRCRAFT_SPECS, type AircraftKind } from '../../config/vehicles';
import { clamp, damp, dampAngle, smooth, wrapAngle } from '../../../utils/math';
import type { Course, Pose3 } from './course';

/**
 * SERVICING: 駐機して、荷物や点検の世話を受けている / PARKED: 出発の順番を待っている / PUSHBACK: うしろへ押し出される
 * TAXI_OUT: 滑走路へ / HOLD: 滑走路の手前で待つ / LINEUP: 滑走路に入る / TAKEOFF: 離陸 / CLIMB: 上昇 / CRUISE: 空をまわる
 * APPROACH: 降りてくる / LANDING: 着地して減速 / TAXI_IN: 駐機場へ / RETREAT: 襲来で、急いで駐機場へ帰る
 * LEAVE: 安全な空へ離れていく / AWAY: 遠くの空で待っている（見えない） / SHOW: 航空ショー
 */
export type AirState = 'SERVICING' | 'PARKED' | 'PUSHBACK' | 'TAXI_OUT' | 'HOLD' | 'LINEUP' | 'TAKEOFF' | 'CLIMB' | 'CRUISE' | 'APPROACH' | 'LANDING' | 'TAXI_IN' | 'RETREAT' | 'LEAVE' | 'AWAY' | 'SHOW';
export type AirRole = 'civil' | 'show';

/** 1機の飛行機。位置は道の上だけを進む。どこへ行くかは AirSystem が決める。 */
export class Aircraft {
  x = 0; y = 0; z = 0; heading = 0; pitch = 0; roll = 0;
  speed = 0; s = 0;
  state: AirState = 'PARKED';
  course: Course | null = null;
  /** うしろ向きに進んでいる（押し出し） */
  back = false;
  /** 使っている、または向かっている駐機場の番号 */
  stand: number | null = null;
  /** いまの状態になってからの時間と、駐機している秒数 */
  t = 0; wait = 0;
  /** 道の上の目印：速く走り出すところ、着地するところ、滑走路を出るところ */
  mark = { roll: 0, gate: 0, touch: 0, exit: 0 };
  /** 車輪の出ぐあい 1: 出ている 0: しまった */
  gear = 1;
  /** タイヤやプロペラの回った量 */
  wheel = 0; prop = 0; spin = 0;
  stuck = 0; ghost = 0; hop = 0;
  /** すぐ前で道をふさいでいる飛行機と、動けないので通りぬけている飛行機 */
  behind: Aircraft | null = null; pass: Aircraft | null = null;
  /** こわれていて、飛べない */
  broken = false;
  hidden = false;
  /** 航跡を引いているか */
  smoke = false;

  constructor(readonly id: number, readonly kind: AircraftKind, readonly role: AirRole, readonly color: string) {}
  get spec() { return AIRCRAFT_SPECS[this.kind]; }
  get parked() { return this.state === 'PARKED' || this.state === 'SERVICING'; }
  get flying() { return this.y > 0.05; }
  /** 地面の上を、自分で動いているか */
  get rolling() { return !this.hidden && !this.flying && !this.parked && this.state !== 'SHOW'; }

  set(s: AirState) { this.state = s; this.t = 0; this.stuck = 0; this.behind = null; }
  follow(c: Course, state: AirState, back = false) { this.course = c; this.s = 0; this.back = back; this.set(state); }
  /** 演出なしで、そこに置く */
  place(p: Pose3) { this.x = p.x; this.y = p.y; this.z = p.z; this.heading = p.heading; this.pitch = -p.pitch; this.roll = 0; }

  /** 高い空では、機体ごとに少しずつちがう高さを飛ぶ */
  private lift(y: number) { return this.role === 'civil' && this.state !== 'SHOW' ? (this.id % 5) * 1.1 * smooth((y - 9.5) / 3.5) : 0; }
  /** 道の上を ds だけ進み、向きと傾きをなめらかに合わせる */
  advance(ds: number, dt: number) {
    const c = this.course;
    if (!c) return;
    this.s = Math.min(c.length, this.s + ds);
    const p = c.sample(this.s), want = p.heading + (this.back ? Math.PI : 0), turn = wrapAngle(want - this.heading);
    this.x = p.x; this.y = p.y + this.lift(p.y); this.z = p.z;
    this.heading = dampAngle(this.heading, want, this.y > 0.05 ? 5 : 4.5, dt);
    this.pitch = damp(this.pitch, -p.pitch * 0.75, 4, dt);
    // 空では、まがる方へ機体をかたむける
    this.roll = damp(this.roll, this.y > 1 ? clamp(-turn * 2.4, -0.6, 0.6) : 0, 2.6, dt);
    if (this.y < 0.05) this.wheel += (this.back ? -ds : ds) / 0.24;
  }
}
