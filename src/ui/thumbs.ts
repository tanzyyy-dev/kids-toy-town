import * as THREE from 'three';
import { facilityDef } from '../game/maps';
import { MAP } from '../game/maps';
import { lotModel } from '../game/models/facilities';
import { car, mesh } from '../game/models/still';
import { railCarModel } from '../game/models/railway';
import { heliModel } from '../game/models/vehicles';
import { VIEW } from '../game/world/mapView';

/** 施設の絵。街の中とまったく同じ模型 */
function facility(id: string, level: number) {
  const g = new THREE.Group(), def = facilityDef(id), extra = VIEW.rest?.(id, level);
  g.add(mesh(level ? VIEW.facility(id, level) : lotModel(id, def.color, VIEW.signs[id]!)));
  if (extra) g.add(extra);
  return g;
}
function arrival(id: string, level: number) {
  const l = facilityDef(id).levels[level - 1]!;
  if (l.heli) { const h = heliModel(l.heli.color), g = new THREE.Group(); g.add(mesh(h.body), mesh(h.rotor, [0, 1.88, 0]), mesh(h.tail, [0.1, 1.4, -1.95])); return g; }
  const rail = l.rails?.[l.rails.length - 1];
  if (rail) { const m = railCarModel(rail.kind), P = m.parts, g = new THREE.Group(), add = (n: keyof typeof P, to: THREE.Object3D) => { const p = P[n]; if (!p) return to; const o = mesh(p.geo, p.at); to.add(o); return o; }; g.add(mesh(m.body)); add('lamp', g); add('lift', g); if (P.turret) { const b = add('boom', add('turret', g)); b.rotation.x = -0.5; const h = add('hook', b); h.rotation.x = 0.5; h.scale.y = 0.6; } return g; }
  const ship = l.ships?.[l.ships.length - 1];
  return ship ? VIEW.ship!(ship.kind) : car(l.units[l.units.length - 1]!.kind);
}
const cache = new Map<string, string>();
/** 今の施設・次の施設・新しく来る車の絵を、使い捨ての小さなレンダラーで描いて画像にする */
export function facilityThumbs(id: string, level: number): { now: string; next: string; unit: string } {
  const want = [[`f${MAP.id}${id}${level}`, () => facility(id, level), 8.2], [`f${MAP.id}${id}${level + 1}`, () => facility(id, level + 1), 8.2], [`u${MAP.id}${id}${level + 1}`, () => arrival(id, level + 1), 0]] as const;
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
