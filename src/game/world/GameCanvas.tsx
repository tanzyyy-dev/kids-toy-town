import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { BuildSiteSim } from '../build/sim';
import type { BuildWorkDef, BuildWorkSave } from '../build/types';
import { buildLocalToWorld } from '../build/logic';
import { annex } from '../config/layout';
import { BuildWorld } from '../build/world/BuildWorld';
import type { ToyTownSim } from '../sim';
import { AnimalView } from './AnimalView';
import { BattleLayer } from './BattleLayer';
import { SimContext, useSim } from './context';
import { Facilities } from './Facilities';
import { Jobs } from './Jobs';
import { VIEW } from './mapView';
import { Particles } from './Particles';
import { PeopleLayer } from './PeopleLayer';
import { PropLayer } from './PropLayer';
import { CameraRig, Lights, pan, rotate, setZoom, stopGlide, view } from './Stage';
import { Troubles } from './Troubles';
import { VehicleLayer } from './VehicleLayer';

/** シミュレーションを進め、重い端末では画質を自動で下げる */
function Driver({ onQuality }: { onQuality: (q: number) => void }) {
  const sim = useSim();
  const perf = useRef({ t: 0, n: 0, level: 0, warm: 0 });
  const setDpr = useThree((s) => s.setDpr);
  useFrame(({ gl }, dt) => {
    sim.update(dt);
    const p = perf.current;
    if (__DEBUG_TOOLS__) Object.assign(window, { __gl: gl.info.render, __mem: gl.info.memory });
    p.warm += dt;
    if (p.warm < 4 || dt > 0.5) return;
    p.t += dt; p.n++;
    if (p.t > 4) {
      const fps = p.n / p.t;
      if (fps < 33 && p.level < 2) { p.level++; if (p.level === 1) setDpr(1); onQuality(p.level); }
      p.t = p.n = 0;
    }
  }, -1);
  return null;
}

/** タップした場所にいちばん近い「さわれるもの」（タウン＆建築エリア共通）を選ぶ */
function Touch({
  onTouch,
  build,
}: {
  onTouch: () => void;
  build?: GameCanvasBuild | null;
}) {
  const sim = useSim();
  const { camera, gl, size } = useThree();
  useEffect(() => {
    const el = gl.domElement;
    const v = new THREE.Vector3();
    const ptr = new Map<number, { x: number; y: number }>();
    let start: { x: number; y: number; t: number } | null = null, moved = false, turning = false;
    /** 2本指の、前の位置。ひねりとピンチは、それぞれ少し動かしてから始める（片方だけのつもりの手ぶれで、もう片方が動かないように） */
    let two: { gap: number; angle: number; twist: number; stretch: number; spins: boolean; zooms: boolean } | null = null;

    const pick = (px: number, py: number) => {
      const zoom = (camera as THREE.OrthographicCamera).zoom;
      // 1. 完成作品のギミック判定（最優先。建築パネルではなくギミックを動かす）
      let bestG: string | null = null, bestGS = 1;
      if (build && build.owned) {
        const ws = build.getSave();
        for (const st of build.def.stages) {
          for (const g of st.gimmicks) {
            if (!ws.gimmicks.includes(g.id)) continue;
            const [wx, wz] = buildLocalToWorld(build.def, build.def.site.origin[0] + g.at[0], build.def.site.origin[1] + g.at[2]);
            v.set(wx, g.at[1], wz).project(camera);
            const d = Math.hypot((v.x * 0.5 + 0.5) * size.width - px, (-v.y * 0.5 + 0.5) * size.height - py);
            const sc = d / Math.max(g.r * zoom, 32);
            if (sc < bestGS) { bestGS = sc; bestG = g.id; }
          }
        }
      }

      // 2. 既存タウンの「さわれるもの」（カメラ位置にかかわらず常に有効）
      let bestT: string | null = null, bestTS = 1;
      for (const t of sim.tappables()) {
        v.set(t.x, t.y, t.z).project(camera);
        const d = Math.hypot((v.x * 0.5 + 0.5) * size.width - px, (-v.y * 0.5 + 0.5) * size.height - py);
        const s = d / Math.max(t.r * zoom, 26);
        if (s < bestTS) { bestTS = s; bestT = t.id; }
      }

      // 近い方（重なった場合はギミック優先）を発火
      if (bestG && (!bestT || bestGS <= bestTS)) { build!.sim.tapGimmick(bestG); return; }
      if (bestT) { sim.tap(bestT); return; }

      // 3. 地面へのレイキャスト：建築エリアの土台内なら建築パネルを開く（画面遷移なし）
      v.set((px / size.width) * 2 - 1, -(py / size.height) * 2 + 1, -1).unproject(camera);
      const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
      v.addScaledVector(dir, (0.3 - v.y) / dir.y);
      if (build) {
        const [ox, oz] = build.def.site.offset;
        const { halfX, halfZ } = build.def.site.tray;
        if (Math.abs(v.x - ox) <= halfX + 0.6 && Math.abs(v.z - oz) <= halfZ + 0.6) {
          build.onTapSite();
          return;
        }
      }
      // 何もない地面でも、小さな星で返事をする
      sim.tapGround(v.x, v.z);
    };
    const pos = (e: PointerEvent) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const fingers = () => { const [a, b] = [...ptr.values()] as [{ x: number; y: number }, { x: number; y: number }]; return { gap: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), angle: Math.atan2(b.y - a.y, b.x - a.x) }; };
    const down = (e: PointerEvent) => {
      onTouch();
      stopGlide();
      ptr.set(e.pointerId, pos(e));
      turning = e.pointerType === 'mouse' && (e.button !== 0 || e.shiftKey);
      // マウスを押したまま外へ出ても、動かしつづけられる
      if (turning) { try { el.setPointerCapture(e.pointerId); } catch { /* もう離れている */ } }
      if (ptr.size === 1) { start = { ...pos(e), t: performance.now() }; moved = turning; } else { moved = true; two = ptr.size === 2 ? { ...fingers(), twist: 0, stretch: 0, spins: false, zooms: false } : null; }
    };
    const move = (e: PointerEvent) => {
      const last = ptr.get(e.pointerId);
      if (!last) return;
      const now = pos(e);
      ptr.set(e.pointerId, now);
      if (ptr.size > 1) {
        if (!two || ptr.size > 2) return;
        const f = fingers(), by = Math.log(f.gap / two.gap), turn = Math.atan2(Math.sin(f.angle - two.angle), Math.cos(f.angle - two.angle));
        two.gap = f.gap; two.angle = f.angle; two.stretch += by; two.twist += turn;
        if (two.zooms) setZoom(view.zoom * Math.exp(by)); else two.zooms = Math.abs(two.stretch) > (two.spins ? 0.14 : 0.04);
        // 指が近いほど角度はぶれやすいので、動いた長さで見る
        if (two.spins) rotate(turn); else two.spins = Math.abs(two.twist) > (two.zooms ? 0.24 : 0.12) && Math.abs(two.twist) * f.gap > 14;
        return;
      }
      if (turning) { rotate(-(now.x - last.x) * 0.007); return; }
      if (start && Math.hypot(now.x - start.x, now.y - start.y) > 14) moved = true;
      if (moved) {
        const cam = camera as THREE.OrthographicCamera;
        const r = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), f = new THREE.Vector3(r.z, 0, -r.x);
        const k = new THREE.Vector3(); cam.getWorldDirection(k);
        const a = -(now.x - last.x) / cam.zoom, b = (now.y - last.y) / cam.zoom / Math.max(0.3, -k.y);
        pan(r.x * a + f.x * b, r.z * a + f.z * b);
      }
    };
    const up = (e: PointerEvent) => {
      const had = ptr.delete(e.pointerId);
      if (had && e.type === 'pointerup' && !moved && start && ptr.size === 0) { const p = pos(e); pick(p.x, p.y); }
      two = null;
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); setZoom(view.zoom * Math.exp(-e.deltaY * 0.0016)); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
    const menu = (e: Event) => e.preventDefault();
    el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('contextmenu', menu);
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('pointerleave', up);
      el.removeEventListener('wheel', wheel); el.removeEventListener('contextmenu', menu);
    };
  }, [camera, gl, size, sim, build, onTouch]);
  useEffect(() => {
    if (!__DEBUG_TOOLS__) return;
    // E2Eから「この物は画面のどこ？」を聞けるようにする
    Object.assign(window, { __locate: (id: string) => {
      const t = sim.tappables().find((o) => o.id === id);
      if (!t) return null;
      const v = new THREE.Vector3(t.x, t.y, t.z).project(camera);
      return { x: (v.x * 0.5 + 0.5) * size.width, y: (-v.y * 0.5 + 0.5) * size.height };
    } });
  }, [camera, size, sim]);
  return null;
}

function Ready({ onReady }: { onReady: () => void }) {
  const n = useRef(0);
  useFrame(() => { if (++n.current === 2) onReady(); });
  return null;
}

export interface GameCanvasBuild {
  sim: BuildSiteSim;
  def: BuildWorkDef;
  owned: boolean;
  getSave: () => BuildWorkSave;
  onTapSite: () => void;
}

export function GameCanvas({
  sim,
  build,
  onTouch,
  onReady,
}: {
  sim: ToyTownSim;
  build?: GameCanvasBuild | null;
  onTouch: () => void;
  onReady: () => void;
}) {
  const [quality, setQuality] = useState(0);
  const [visible, setVisible] = useState(!document.hidden);
  useEffect(() => {
    const f = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, []);
  view.buildDef = build?.def ?? null;
  useEffect(() => {
    const s = build?.def.site;
    // 街とのすきま（2.1）も、ひとつづきの地面として渡る
    annex.area = s ? { x0: s.offset[0] - s.tray.halfX - 2.1, x1: s.offset[0] + s.tray.halfX, z0: s.offset[1] - s.tray.halfZ, z1: s.offset[1] + s.tray.halfZ } : null;
  }, [build?.def]);
  useEffect(() => {
    return () => { annex.area = null; view.buildDef = null; view.anchor = null; view.glide = null; view.auto = false; view.panX = 0; view.panZ = 0; view.zoom = 1; view.yaw = 0; };
  }, []);
  return (
    <Canvas
      orthographic dpr={[1, 1.75]} shadows="percentage" frameloop={visible ? 'always' : 'never'}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.02 }}
      events={undefined} style={{ touchAction: 'none' }} aria-label="おもちゃの まち" role="img"
    >
      <SimContext.Provider value={sim}>
        <CameraRig />
        <Driver onQuality={setQuality} />
        <Touch onTouch={onTouch} build={build} />
        <Lights shadows={quality < 2} buildDef={build?.def ?? null} />
        <VIEW.Scene /><Facilities /><PropLayer /><Jobs /><VehicleLayer /><PeopleLayer /><AnimalView /><VIEW.Boss /><BattleLayer /><Troubles /><Particles />
        {build && <BuildWorld sim={build.sim} def={build.def} owned={build.owned} getSave={build.getSave} />}
        <Ready onReady={onReady} />
      </SimContext.Provider>
    </Canvas>
  );
}
