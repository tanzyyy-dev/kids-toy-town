import { clamp, damp } from '../../../utils/math';
import type { Aircraft } from './aircraft';
import type { AirSystem } from './air';

/** 先頭から遅れる角度と、外がわ・高さへのずれ。V の字に並ぶ */
const SLOT = [[0, 0, 0], [0.28, 1.9, 0.5], [0.28, -1.9, 0.3], [0.56, 3.6, 1], [0.56, -3.4, 0.8]] as const;
const RADIUS = 9.5, HEIGHT = 7.6, TILT = 3.3, TURN = 0.95;

/**
 * 再戦のあいだ、ボスのまわりを飛ぶ編隊。航空ショーと同じく SHOW の状態なので、
 * 滑走路の予約や避難とは関わらない。終わったら remove で必ず片づける。
 */
export class Squad {
  readonly planes: Aircraft[];
  /** 必殺技で、いっせいに急降下する */
  dive = false;
  private t = 0; private a = 2.2; private low = 0;
  constructor(private readonly air: AirSystem) {
    this.planes = air.def.show.team.slice(0, SLOT.length).map((p) => { const a = air.create(p.kind, 'show', p.color); a.set('SHOW'); a.hidden = true; a.gear = 0; return a; });
  }
  /** もう、ボスのそばまで来ているか */
  get ready() { return this.t > 2.4; }
  update(dt: number, cx: number, cz: number) {
    this.t += dt;
    this.low = damp(this.low, this.dive ? 1 : 0, 2.4, dt);
    const turn = TURN * (1 + this.low * 0.8);
    this.a += turn * dt;
    // 遠くの空から、らせんを描いて近づく
    const far = 30 * Math.exp(-this.t * 1.5), r = RADIUS + far - this.low * 2.4;
    this.planes.forEach((p, i) => {
      const [lag, side, up] = SLOT[i]!, a = this.a - lag, q = r + side;
      p.x = cx + Math.cos(a) * q; p.z = cz - Math.sin(a) * q; 
      // 手前では低く、奥では高く飛ぶ。ボスの顔に、ひこうき雲がかからない
      p.y = HEIGHT + up + far * 0.2 + Math.sin(a) * TILT - this.low * 0.6;
      p.heading = a + Math.PI; p.speed = turn * q; p.smoke = true; p.hidden = false;
      p.roll = clamp(-0.5 - this.low * 0.3, -0.9, 0.9); p.pitch = this.low * 0.12;
    });
  }
  remove() { for (const p of this.planes) this.air.remove(p); }
}
