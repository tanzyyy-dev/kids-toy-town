import * as THREE from 'three';
import type { VehicleKind } from '../game/config/vehicles';
import { facilityDef } from '../game/maps';
import { towerCraneModel } from '../game/models/buildings';
import { facilityModel, lotModel } from '../game/models/facilities';
import { plastic } from '../game/models/materials';
import { heliModel, vehicleModel, wheelGeometry } from '../game/models/vehicles';

const mesh = (g: THREE.BufferGeometry, p: readonly number[] = [0, 0, 0]) => { const m = new THREE.Mesh(g, plastic); m.position.set(p[0]!, p[1]!, p[2]!); return m; };
const PARENT: Record<string, string> = { boom: 'turret', tip: 'boom', hook: 'boom', arm: 'boom', bucket: 'arm' };

function car(kind: VehicleKind) {
  const v = vehicleModel(kind, '#ffffff'), g = new THREE.Group(), made: Record<string, THREE.Mesh> = {};
  g.add(mesh(v.body));
  for (const [x, y, z, r] of v.wheels) { const w = mesh(wheelGeometry(), [x, y, z]); w.scale.setScalar(r); g.add(w); }
  for (const [n, p] of Object.entries(v.parts)) made[n] = mesh(p.geo, p.pivot);
  for (const [n, m] of Object.entries(made)) (made[PARENT[n] ?? ''] ?? g).add(m);
  if (kind === 'excavator') { made.boom!.rotation.x = -0.85; made.arm!.rotation.x = 1.9; made.bucket!.rotation.x = 0.5; }
  else if (made.boom) made.boom.rotation.x = -0.45;
  if (made.hook) { made.hook.rotation.x = 0.45; made.hook.scale.y = 0.7; }
  if (made.tip) made.tip.position.z = 0.9;
  return g;
}
/** 施設の絵。街の中とまったく同じ模型 */
function facility(id: string, level: number) {
  const g = new THREE.Group(), def = facilityDef(id);
  g.add(mesh(level ? facilityModel(id, level) : lotModel(id, def.color)));
  if (id === 'works' && level >= 3) { const c = towerCraneModel(), t = new THREE.Group(); t.add(mesh(c.mast), mesh(c.jib, [0, 7.5, 0])); t.position.set(3.4, 0, -2.2); t.scale.setScalar(0.8); g.add(t); }
  return g;
}
function arrival(id: string, level: number) {
  const l = facilityDef(id).levels[level - 1]!;
  if (l.heli) { const h = heliModel(l.heli.color), g = new THREE.Group(); g.add(mesh(h.body), mesh(h.rotor, [0, 1.88, 0]), mesh(h.tail, [0.1, 1.4, -1.95])); return g; }
  return car(l.units[l.units.length - 1]!.kind);
}
const cache = new Map<string, string>();
/** 今の施設・次の施設・新しく来る車の絵を、使い捨ての小さなレンダラーで描いて画像にする */
export function facilityThumbs(id: string, level: number): { now: string; next: string; unit: string } {
  const want = [[`f${id}${level}`, () => facility(id, level), 8.2], [`f${id}${level + 1}`, () => facility(id, level + 1), 8.2], [`u${id}${level + 1}`, () => arrival(id, level + 1), 0]] as const;
  try {
    if (want.some(([k]) => !cache.has(k))) {
      const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      gl.setSize(360, 320, false); gl.toneMapping = THREE.NeutralToneMapping;
      for (const [key, make, fixed] of want) {
        if (cache.has(key)) continue;
        const scene = new THREE.Scene(), o = make();
        scene.add(new THREE.HemisphereLight('#ffffff', '#ffe2c0', 2.4), o);
        const sun = new THREE.DirectionalLight('#fff3df', 2.6); sun.position.set(-2, 4, 4); scene.add(sun);
        const s = new THREE.Box3().setFromObject(o).getBoundingSphere(new THREE.Sphere());
        // 施設どうしは同じ縮尺。大きくなったことが、絵を見くらべて分かる
        const r = fixed || s.radius * 0.98, cam = new THREE.OrthographicCamera(-r * 0.78, r * 0.78, r * 0.69, -r * 0.69, 0.1, 80);
        const c = fixed ? new THREE.Vector3(0, 2.5, 0) : s.center;
        if (!fixed) cam.zoom = 0.8; else cam.zoom = 1.2;
        cam.position.copy(c).add(new THREE.Vector3(20, 15, 30)); cam.lookAt(c); cam.updateProjectionMatrix();
        gl.render(scene, cam); cache.set(key, gl.domElement.toDataURL('image/png'));
      }
      gl.dispose(); gl.forceContextLoss();
    }
  } catch { /* 絵が作れなくても、名前と値段で進める */ }
  return { now: cache.get(want[0][0]) ?? '', next: cache.get(want[1][0]) ?? '', unit: cache.get(want[2][0]) ?? '' };
}
