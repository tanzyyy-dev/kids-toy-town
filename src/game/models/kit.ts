import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** 夜になると光る窓 / いつも光るランプ */
export type Glow = 'none' | 'night' | 'always';
export interface Opt {
  at?: readonly [number, number, number];
  rot?: readonly [number, number, number];
  scale?: readonly [number, number, number] | number;
  glow?: Glow;
  /** 0: つるつる … 1: マット */
  rough?: number;
}

const tmp = new THREE.Color();
const unit = new Map<string, THREE.BufferGeometry>();
const cached = (key: string, make: () => THREE.BufferGeometry) => {
  let g = unit.get(key);
  if (!g) unit.set(key, (g = make()));
  return g;
};

/**
 * 基本図形を積み木のように組み合わせ、最後に1つのジオメトリへまとめる。
 * 色・つや・発光はすべて頂点属性に入るので、街じゅうを1つのマテリアルで描ける。
 */
export class Kit {
  private parts: THREE.BufferGeometry[] = [];

  add(src: THREE.BufferGeometry, color: string, o: Opt = {}): this {
    const g = src.index ? src.toNonIndexed() : src.clone();
    g.deleteAttribute('uv');
    const s = o.scale ?? 1;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...(o.at ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))),
      typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
    );
    g.applyMatrix4(m);
    const n = g.getAttribute('position').count;
    tmp.set(color);
    const col = new Float32Array(n * 3), fx = new Float32Array(n * 2);
    const glow = o.glow === 'always' ? 2 : o.glow === 'night' ? 1 : 0;
    for (let i = 0; i < n; i++) {
      col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
      fx[i * 2] = glow; fx[i * 2 + 1] = o.rough ?? 0.42;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aFx', new THREE.BufferAttribute(fx, 2));
    this.parts.push(g);
    return this;
  }

  /** 角丸の箱。at は中心 */
  box(w: number, h: number, d: number, color: string, at: Opt['at'], r = 0.08, o: Opt = {}): this {
    const rr = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
    // 角の丸みが見えない小さな部品は、ただの箱にして軽くする
    if (rr <= 0.03) return this.cube(w, h, d, color, at, o);
    const seg = rr > 0.1 ? 2 : 1;
    return this.add(cached(`b${w},${h},${d},${rr}`, () => new RoundedBoxGeometry(w, h, d, seg, rr)), color, { ...o, at });
  }
  /** 角ばった小さな箱。数が多い細かい部品用（12ポリゴン） */
  cube(w: number, h: number, d: number, color: string, at: Opt['at'], o: Opt = {}): this {
    return this.add(cached('cube', () => new THREE.BoxGeometry(1, 1, 1)), color, { ...o, at, scale: [w, h, d] });
  }
  /** 地面に描く、厚みのない四角 */
  flat(w: number, d: number, color: string, x: number, y: number, z: number, ry = 0, rough = 0.8): this {
    return this.add(cached('flat', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), color, { at: [x, y, z], rot: [0, ry, 0], scale: [w, 1, d], rough });
  }
  cyl(rt: number, rb: number, h: number, color: string, at: Opt['at'], o: Opt & { seg?: number } = {}): this {
    const r = Math.max(rt, rb), seg = o.seg ?? (r < 0.1 ? 8 : r < 0.3 ? 13 : 18);
    return this.add(cached(`c${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), color, { ...o, at });
  }
  ball(r: number, color: string, at: Opt['at'], o: Opt & { lo?: boolean } = {}): this {
    const k = r < 0.1 ? [6, 4] : o.lo || r < 0.16 ? [9, 6] : r < 0.6 ? [14, 10] : [20, 14];
    const s = o.scale ?? 1;
    const sc = typeof s === 'number' ? ([r * s, r * s, r * s] as const) : ([r * s[0], r * s[1], r * s[2]] as const);
    return this.add(cached(`s${k}`, () => new THREE.SphereGeometry(1, k[0], k[1])), color, { ...o, at, scale: sc });
  }
  capsule(r: number, len: number, color: string, at: Opt['at'], o: Opt = {}): this {
    return this.add(cached(`p${r},${len}`, () => new THREE.CapsuleGeometry(r, len, r < 0.12 ? 2 : 4, r < 0.12 ? 8 : 13)), color, { ...o, at });
  }
  torus(r: number, t: number, color: string, at: Opt['at'], o: Opt & { arc?: number } = {}): this {
    const arc = o.arc ?? Math.PI * 2;
    return this.add(cached(`t${r},${t},${arc}`, () => new THREE.TorusGeometry(r, t, t < 0.06 ? 5 : 7, Math.max(6, Math.round((r < 0.3 ? 14 : r < 1.2 ? 22 : 34) * arc / 6.28)), arc)), color, { ...o, at });
  }
  /** 平面図（x, z）を押し出した板。角丸の地面や道路に使う */
  slab(shape: THREE.Shape, h: number, color: string, y: number, o: Opt & { bevel?: number } = {}): this {
    const b = o.bevel ?? 0;
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: h - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 10,
    });
    g.rotateX(-Math.PI / 2);
    return this.add(g, color, { ...o, at: [0, y + b, 0] });
  }
  kit(other: Kit, o: Opt = {}): this {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...(o.at ?? [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))),
      typeof o.scale === 'number' ? new THREE.Vector3(o.scale, o.scale, o.scale) : new THREE.Vector3(...(o.scale ?? [1, 1, 1])),
    );
    for (const p of other.parts) this.parts.push(p.clone().applyMatrix4(m));
    return this;
  }
  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts, false)!;
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    g.computeBoundingSphere();
    return g;
  }
}

/** 角丸の長方形（x, z 平面。slab が z を反転するので上下対称の形だけに使う） */
export function roundRect(w: number, h: number, r: number, cx = 0, cz = 0): THREE.Shape {
  const s = new THREE.Shape();
  const x = cx - w / 2, y = -cz - h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** 同じ形は一度だけ作って使い回す */
const models = new Map<string, unknown>();
export function once<T>(key: string, make: () => T): T {
  if (!models.has(key)) models.set(key, make());
  return models.get(key) as T;
}

/** マップを離れるとき、作った形をすべて手放す。次に要るときは、また作る */
export function releaseModels() {
  const free = (v: unknown): void => {
    if (v instanceof THREE.BufferGeometry) v.dispose();
    else if (Array.isArray(v)) v.forEach(free);
    else if (v && typeof v === 'object') Object.values(v).forEach(free);
  };
  models.forEach(free); models.clear();
  unit.forEach(free); unit.clear();
}
