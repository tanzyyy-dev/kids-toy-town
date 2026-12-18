import * as THREE from 'three';
import { plastic } from '../game/models/materials';
import { releaseModels } from '../game/models/kit';
import { loadView } from '../game/world/mapView';

const cache = new Map<string, string>();
const rest = () => new Promise<void>((r) => setTimeout(r, 60));
/**
 * マップ選択の絵。街とまったく同じ模型を少しだけ並べて、1枚の絵に描いてすぐ片づける。
 * 3Dの画面は、同時に2つ以上作らない。alive が false になったら（マップを選んだら）、そこでやめる。
 */
export async function dioramas(ids: readonly string[], done: (id: string, url: string) => void, alive: () => boolean) {
  for (const id of ids) if (cache.has(id)) done(id, cache.get(id)!);
  const left = ids.filter((id) => !cache.has(id));
  if (!left.length) return;
  for (const id of left) {
    const view = await loadView(id);
    await rest();
    if (!alive()) return;
    const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    try {
      gl.setSize(640, 440, false); gl.toneMapping = THREE.NeutralToneMapping; gl.shadowMap.enabled = true;
      const scene = new THREE.Scene(), o = view.preview(), sun = new THREE.DirectionalLight('#fff3df', 2.5), cam = new THREE.OrthographicCamera(-8.6, 8.6, 5.91, -5.91, 0.1, 80);
      o.traverse((m) => { m.castShadow = m.receiveShadow = true; });
      sun.position.set(-7, 14, 9); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11 }); sun.shadow.normalBias = 0.04;
      scene.add(new THREE.HemisphereLight('#ffffff', '#ffe2c0', 2.1), sun, o);
      cam.position.set(20, 19, 30); cam.lookAt(0, 1.5, 0);
      gl.render(scene, cam);
      const url = gl.domElement.toDataURL('image/webp', 0.9);
      cache.set(id, url); done(id, url);
    } finally { gl.dispose(); gl.forceContextLoss(); releaseModels(); plastic.dispose(); }
    await rest();
  }
}
