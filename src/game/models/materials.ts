import * as THREE from 'three';

/** 0: 昼 … 1: 夜。窓やヘッドライトの明るさに使う */
export const nightUniform = { value: 0 };

/**
 * 街じゅうで共有する、つやのあるプラスチック。
 * 色は頂点カラー、つやと発光は aFx 属性（x: 発光の種類, y: 粗さ）から読む。
 */
const shiny = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, envMapIntensity: 0.75 });
export const plastic = shiny();
type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
const patch = (s: Shader) => {
  s.uniforms.uNight = nightUniform;
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 aFx;\nvarying vec2 vFx;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx = aFx;');
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vFx;\nuniform float uNight;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFx.y;')
    .replace('#include <emissivemap_fragment>', `
      float isLamp = step(1.5, vFx.x);
      float isWindow = step(0.5, vFx.x) * (1.0 - isLamp);
      totalEmissiveRadiance += vColor.rgb * isLamp * (0.35 + uNight * 0.9);
      totalEmissiveRadiance += vec3(1.0, 0.78, 0.38) * isWindow * uNight * 0.95;
    `);
};
plastic.onBeforeCompile = patch;

/** ボスの体だけの材質。攻撃が当たったとき、ふわっと明るくする（ほかの物まで光らせないために分ける） */
export const bossGlow = { value: 0 };
/** メタルボス。k: 0 いつもの体 … 1 ぴかぴかの銀色。t: 光のすじが、ゆっくり体を流れる時間 */
export const bossMetal = { k: { value: 0 }, t: { value: 0 } };
export const bossPlastic = shiny();
bossPlastic.onBeforeCompile = (s) => {
  patch(s);
  s.uniforms.uHit = bossGlow; s.uniforms.uMetal = bossMetal.k; s.uniforms.uShine = bossMetal.t;
  // 色のちがいは、銀の明るさのちがいとして残す。顔や模様が分からなくならないように
  s.fragmentShader = s.fragmentShader
    .replace('float roughnessFactor = vFx.y;', 'float roughnessFactor = mix(vFx.y, 0.2, uMetal);')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.82, uMetal);')
    .replace('#include <color_fragment>', '#include <color_fragment>\n{ float g = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.94, 1.04) * smoothstep(-0.06, 0.62, g) * 1.15, uMetal); }')
    .replace('#include <opaque_fragment>', `{ vec3 n = normalize(normal); float rim = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.2);
      float band = smoothstep(0.965, 1.0, sin((vViewPosition.y + vViewPosition.x * 0.6) * 0.55 + uShine * 1.5));
      outgoingLight += uMetal * (vec3(0.5, 0.68, 0.95) * rim * 0.55 + vec3(0.9, 0.96, 1.0) * band * 0.5); }
#include <opaque_fragment>`);
  s.fragmentShader = s.fragmentShader.replace('uniform float uNight;', 'uniform float uNight;\nuniform float uHit;\nuniform float uMetal;\nuniform float uShine;').replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(1.0, 0.93, 0.72), uHit);\n#include <opaque_fragment>');
};
bossPlastic.customProgramCacheKey = () => 'boss';

/** 紙ふぶきや星。色はインスタンスカラーだけで決まる */
export const particleMaterial = new THREE.MeshStandardMaterial({ roughness: 0.5, emissiveIntensity: 0.25, emissive: '#ffffff' });

/** 足もとの、やわらかい影 */
function blobTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 3, 32, 32, 31);
  // alphaMap は緑の値を読むので、明るさで濃さを表す
  for (let i = 0; i <= 8; i++) { const v = Math.round(255 * (1 - i / 8) ** 1.5); r.addColorStop(i / 8, `rgb(${v},${v},${v})`); }
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
let blob: THREE.MeshBasicMaterial | null = null;
export const blobMaterial = () => (blob ??= new THREE.MeshBasicMaterial({
  color: '#24424a', alphaMap: blobTexture(), transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
}));
/** 共有の材質から、消えた画面とのつながりを切る。材質そのものは、次の画面でもそのまま使える */
export function releaseMaterials() { plastic.dispose(); bossPlastic.dispose(); particleMaterial.dispose(); blob?.alphaMap?.dispose(); blob?.dispose(); blob = null; }
