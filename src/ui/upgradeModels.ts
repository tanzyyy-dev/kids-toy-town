import * as THREE from 'three';
import type { UpgradeId } from '../game/config/upgrades';
import { castleModel, excavatorModel, ferrisModel, towerCraneModel } from '../game/models/buildings';
import { plastic } from '../game/models/materials';
import { heliModel, vehicleModel, wheelGeometry } from '../game/models/vehicles';
import type { VehicleKind } from '../game/config/vehicles';

const mesh = (g: THREE.BufferGeometry, p: readonly number[] = [0, 0, 0], r: readonly number[] = [0, 0, 0]) => {
  const m = new THREE.Mesh(g, plastic);
  m.position.set(p[0]!, p[1]!, p[2]!); m.rotation.set(r[0]!, r[1]!, r[2]!);
  return m;
};
function car(kind: VehicleKind, color: string) {
  const v = vehicleModel(kind, color), g = new THREE.Group();
  g.add(mesh(v.body));
  for (const [x, y, z, r] of v.wheels) { const w = mesh(wheelGeometry(), [x, y, z]); w.scale.setScalar(r); g.add(w); }
  const made: Record<string, THREE.Mesh> = {};
  for (const [n, p] of Object.entries(v.parts)) made[n] = mesh(p.geo, p.pivot);
  for (const [n, m] of Object.entries(made)) (n === 'boom' ? made.turret! : n === 'tip' ? made.boom! : g).add(m);
  if (made.boom) made.boom.rotation.x = -0.45;
  if (made.tip) made.tip.position.z = 0.9;
  return g;
}

/** お店の絵と3Dプレビューで使う模型。街の中とまったく同じジオメトリ */
export function upgradeObject(id: UpgradeId): THREE.Object3D {
  const g = new THREE.Group();
  switch (id) {
    case 'car_bus': g.add(car('bus', '#ff7043')); break;
    case 'car_icecream': g.add(car('icecream', '#fff4f8')); break;
    case 'fire_ladder': g.add(car('ladder', '#ffffff')); break;
    case 'park_playground': g.add(mesh(castleModel())); break;
    case 'site_excavator': {
      const e = excavatorModel();
      const top = mesh(e.top, [0, 0.66, 0]), boom = mesh(e.boom, [0.22, 0.5, 0.45], [-0.75, 0, 0]), arm = mesh(e.arm, [0, 0, 1.56], [1.75, 0, 0]);
      arm.add(mesh(e.bucket, [0, 0, 1.25], [0.4, 0, 0])); boom.add(arm); top.add(boom); g.add(mesh(e.base), top); break;
    }
    case 'site_crane': { const c = towerCraneModel(); const jib = mesh(c.jib, [0, 7.5, 0]); jib.add(mesh(c.load, [0, -1.4, 3.6])); g.add(mesh(c.mast), jib); break; }
    case 'fire_heli': { const h = heliModel(); g.add(mesh(h.body), mesh(h.rotor, [0, 1.88, 0]), mesh(h.tail, [0.1, 1.4, -1.95])); break; }
    case 'park_ferris': {
      const f = ferrisModel(); g.add(mesh(f.stand), mesh(f.wheel, [0, 4, 0]));
      f.gondolas.forEach((p, i) => { const a = (i / 8) * Math.PI * 2; g.add(mesh(p, [Math.cos(a) * f.R, 4 + Math.sin(a) * f.R, 0])); });
    }
  }
  // 大きさをそろえて、まんなかに置く
  const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), r = box.getBoundingSphere(new THREE.Sphere()).radius;
  g.position.copy(c).multiplyScalar(-1);
  const out = new THREE.Group(); out.add(g); out.scale.setScalar(1 / r);
  return out;
}

export function addLights(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight('#ffffff', '#ffe2c0', 2.4));
  const d = new THREE.DirectionalLight('#fff3df', 2.6); d.position.set(-2, 4, 4); scene.add(d);
}

let thumbs: Record<string, string> | null = null;
/** カードの絵は、使い捨ての小さなレンダラーで一度だけ描いて画像にする */
export function renderThumbs(ids: readonly UpgradeId[]): Record<string, string> {
  if (thumbs) return thumbs;
  const out: Record<string, string> = {};
  try {
    const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    gl.setSize(192, 168, false); gl.toneMapping = THREE.NeutralToneMapping;
    const cam = new THREE.OrthographicCamera(-1.02, 1.02, 0.9, -0.9, 0.1, 20);
    cam.position.set(4, 3.2, 5); cam.lookAt(0, 0, 0);
    for (const id of ids) {
      const scene = new THREE.Scene(); addLights(scene); scene.add(upgradeObject(id));
      gl.render(scene, cam); out[id] = gl.domElement.toDataURL('image/png');
    }
    gl.dispose(); gl.forceContextLoss();
  } catch { /* 絵が作れなくても、名前と値段で選べる */ }
  return (thumbs = out);
}
