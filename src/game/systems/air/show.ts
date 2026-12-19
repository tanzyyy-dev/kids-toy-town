import type { AirPoint } from '../../maps/types';
import { clamp, clamp01, dampAngle, wrapAngle } from '../../../utils/math';
import type { Aircraft } from './aircraft';
import type { AirSystem } from './air';
import { Course, type P3 } from './course';

const at = ([x, y, z]: AirPoint): P3 => ({ x, y, z });
/** 旅客機が飛び立つ間隔と、編隊が来るまで（秒） */
const EVERY = 2.5, TEAM_AT = 5;
/** 並んで待つ間隔と、地面を走る速さ。うしろの機ほど遠くから走るので、その分だけ早く動きだす */
const QUEUE = 5.3, TAXI = 3.4;
/** 編隊のなかの位置 [うしろ, 横, 高さ]。V の字に並ぶ */
const SLOT = [[0, 0, 0], [2.3, 2.6, -0.3], [2.3, -2.6, -0.3], [4.6, 5.2, -0.6], [4.6, -5.2, -0.6]] as const;

/**
 * 勝利の航空ショー。旅客機が1機ずつ飛び立って空の輪に加わり、小さな編隊が航跡を引いて宙返りをする。
 * ふだんの離着陸は全部止めて、この台本だけで動かす。
 */
export class AirShow {
  t = 0;
  readonly team: Aircraft[];
  private readonly liners: Aircraft[];
  private readonly out: { course: Course; roll: number; delay: number; v: number }[];
  private readonly route: Course;
  private readonly ring: Course;
  private readonly speed: number;

  constructor(private readonly air: AirSystem, length: number) {
    const D = air.def, [cx, cy, cz, rx, rz] = D.show.ring;
    this.liners = air.civil;
    this.ring = Course.through(Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return { x: cx - Math.cos(a) * rx, y: cy + Math.sin(a * 2) * 0.5, z: cz - Math.sin(a) * rz }; }), true);
    const start = this.ring.sample(0), climb = D.climb.map(at).filter((p) => p.y < 3.2);
    this.out = this.liners.map((a, i) => {
      const x = D.hold[0] - i * QUEUE, c = Course.through([{ x, y: 0, z: D.taxi }, ...climb, { x: start.x - 1, y: cy * 0.72, z: climb[climb.length - 1]!.z - 4 }, start]);
      const z = (D.runway[1] + D.runway[3]) / 2;
      Object.assign(a, { hidden: false, broken: false, stand: null, back: false, gear: 1, speed: 0, s: 0, course: c });
      a.set('SHOW'); a.place({ ...c.sample(0), heading: Math.PI / 2 });
      return { course: c, roll: c.find((p) => Math.abs(p.z - z) < 0.15), delay: 1.2 + i * (EVERY - QUEUE / TAXI), v: 0 };
    });
    air.runway = air.lander = null;
    this.route = Course.through(D.show.route.map(at)).withLoop(D.show.loop.x, D.show.loop.r);
    this.team = D.show.team.map((p) => { const a = air.create(p.kind, 'show', p.color); a.set('SHOW'); a.hidden = true; a.gear = 0; return a; });
    // 宙返りも、最後の通りすぎも、パレードの長さに収める
    this.speed = this.route.length / Math.max(12, length - TEAM_AT - 2);
  }

  update(dt: number) {
    this.t += dt;
    this.liners.forEach((a, i) => {
      const o = this.out[i]!, go = this.t > o.delay;
      const want = !go ? 0 : a.s < o.roll ? TAXI : 8.4;
      o.v = want > o.v ? Math.min(want, o.v + 2.6 * dt) : want;
      a.s += o.v * dt; a.speed = o.v;
      const far = a.s - o.course.length, p = far < 0 ? o.course.sample(a.s) : this.ring.sample(far % this.ring.length);
      this.pose(a, p, dt); a.smoke = p.y > 2.5;
      if (p.y < 0.05) a.wheel += (o.v * dt) / 0.24;
    });
    const s = (this.t - TEAM_AT) * this.speed;
    this.team.forEach((a, i) => {
      const [back, side, up] = SLOT[i % SLOT.length]!, d = s - back;
      a.hidden = d < 0 || d >= this.route.length; a.speed = this.speed; a.smoke = !a.hidden;
      if (a.hidden) return;
      const p = this.route.sample(d), k = Math.cos(p.heading), n = Math.sin(p.heading);
      a.x = p.x + k * side; a.y = p.y + up; a.z = p.z - n * side; a.heading = p.heading; a.pitch = -p.pitch;
      const q = this.route.sample(Math.min(this.route.length, d + 3));
      a.roll = Math.abs(p.pitch) > 0.5 ? a.roll * 0.9 : clamp(-wrapAngle(q.heading - p.heading) * 1.3, -0.8, 0.8);
    });
  }
  private pose(a: Aircraft, p: { x: number; y: number; z: number; heading: number; pitch: number }, dt: number) {
    const turn = wrapAngle(p.heading - a.heading);
    a.x = p.x; a.y = p.y; a.z = p.z;
    a.heading = dampAngle(a.heading, p.heading, 6, dt); a.pitch += (-p.pitch * 0.75 - a.pitch) * Math.min(1, dt * 4);
    a.roll += ((p.y > 1 ? clamp(-turn * 2.4, -0.5, 0.5) : 0) - a.roll) * Math.min(1, dt * 3);
    a.gear = clamp01(1 - (p.y - 2) / 2);
  }
  end() { for (const a of this.team) this.air.remove(a); for (const a of this.liners) a.smoke = false; }
}
