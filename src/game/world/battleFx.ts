import * as THREE from 'three';

/** 再戦の演出だけで使う材質と、まとめて描く入れ物。どれも1回の描画で、たくさんの粒を出す */
const FADE = { transparent: true, depthWrite: false, toneMapped: false } as const;
/** 粒ごとに透けかたを変えられるようにする */
function fading(m: THREE.MeshBasicMaterial, soft: boolean) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAlpha;\nvarying float vA;\nvarying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aAlpha; vU = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;\nvarying vec2 vU;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${soft ? 'float d = clamp(1.0 - length(vU - 0.5) * 2.0, 0.0, 1.0); gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0), smoothstep(0.55, 1.0, d) * 0.8); gl_FragColor.a *= vA * d * d * (3.0 - 2.0 * d);' : 'gl_FragColor.a *= vA;'}`);
  };
  m.customProgramCacheKey = () => (soft ? 'battle-glow' : 'battle-fade');
  return m;
}
export const fxMaterials = {
  solid: new THREE.MeshBasicMaterial({ toneMapped: false }),
  fade: fading(new THREE.MeshBasicMaterial({ ...FADE, side: THREE.DoubleSide }), false),
  glow: fading(new THREE.MeshBasicMaterial(FADE), true),
  /** 空中に広がる輪。地面で切れて見えないように、手前に描く */
  halo: fading(new THREE.MeshBasicMaterial({ ...FADE, depthTest: false }), false),
  puff: new THREE.MeshLambertMaterial(),
};
export const releaseBattleFx = () => Object.values(fxMaterials).forEach((m) => m.dispose());

const M = new THREE.Matrix4(), C = new THREE.Color(), P = new THREE.Vector3(), S = new THREE.Vector3(), ID = new THREE.Quaternion();
/** 毎フレーム、はじめから詰めなおす InstancedMesh。あふれた分は描かない */
export class Pool {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private readonly alpha: THREE.InstancedBufferAttribute | null = null;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, readonly max: number, fade = false, order = 0) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.count = 0; this.mesh.renderOrder = order;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, C.set('#fff')); this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    if (fade) { this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); this.alpha.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aAlpha', this.alpha); }
  }
  put(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: THREE.ColorRepresentation, o: { q?: THREE.Quaternion; a?: number; hot?: number } = {}) {
    if (this.n >= this.max || sx <= 0) return;
    this.mesh.setMatrixAt(this.n, M.compose(P.set(x, y, z), o.q ?? ID, S.set(sx, sy, sz)));
    C.set(color); if (o.hot) C.multiplyScalar(o.hot);
    this.mesh.setColorAt(this.n, C);
    if (this.alpha) this.alpha.setX(this.n, o.a ?? 1);
    this.n++;
  }
  flush() {
    const m = this.mesh;
    m.count = this.n; m.visible = this.n > 0;
    if (this.n) { m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true; if (this.alpha) this.alpha.needsUpdate = true; }
    this.n = 0;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
/** 種から決まる、でたらめな数 0〜1。爆発の形を、毎フレーム同じに保つ */
export const noise = (seed: number, i: number) => { const v = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453; return v - Math.floor(v); };
