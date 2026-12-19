import type { ComponentType } from 'react';
import type * as THREE from 'three';
import type { IncidentKind, PropKind } from '../maps/types';
import type { SignIcon } from '../models/facilities';
import type { Facility } from '../systems/facilities/facilities';
import type { ShipKind } from '../config/vehicles';

/** 倒れるものの見た目。half は、倒れるときの軸までの距離 */
export interface PropLook {
  half: number;
  geo: (variant: number) => THREE.BufferGeometry;
  /** こわれているあいだの形。なければ、かたむくだけ */
  broken?: (variant: number) => THREE.BufferGeometry;
  /** 立っているときの高さ。なければ地面 */
  y?: number;
  /** 倒れきったときの角度（ラジアン）。なければ、ぱたんと横になる */
  lean?: number;
  /** 倒れたときに沈む深さ */
  sink?: number;
  /** 水に浮いて、ゆらゆらする */
  afloat?: boolean;
  shade?: boolean;
  /** 火が乗る高さ。なければ、2階建ての屋根 */
  flame?: number;
}
/**
 * マップの見た目。maps/<id>/view.tsx が default で渡す。
 * そのマップへ入るときに初めて読みこむので、ほかのマップの形は通信にもメモリにも乗らない。
 */
export interface MapView {
  /** 地面と、そのマップだけの景色 */
  Scene: ComponentType;
  Boss: ComponentType;
  facility: (id: string, level: number) => THREE.BufferGeometry;
  signs: Record<string, SignIcon>;
  /** 共通の家・店・木・信号のほかに、このマップで使うもの */
  props?: Partial<Record<PropKind, PropLook>>;
  /** 道路のひびと、ちがう形にする場所（線路など）。なければ、道路のひび */
  crack?: (spot: number) => THREE.BufferGeometry | null;
  /** 「おてつだい」の、始める前に置いてあるものと、できあがったもの */
  jobs: Partial<Record<IncidentKind, { before: () => THREE.BufferGeometry; after: () => THREE.BufferGeometry }>>;
  /** 施設に付く、動く飾り。rest は、施設の絵に使う止まった形 */
  Extra?: ComponentType<{ f: Facility }>;
  rest?: (id: string, level: number) => THREE.Object3D | null;
  /** マップ選択の箱に飾る、小さな模型 */
  preview: () => THREE.Object3D;
  /** 施設に来る船の絵 */
  ship?: (kind: ShipKind) => THREE.Object3D;
}
const VIEWS: Record<string, () => Promise<{ default: MapView }>> = {
  kotokoto: () => import('../maps/kotokoto/view'),
  minato: () => import('../maps/minato/view'),
  sora: () => import('../maps/sora/view'),
  yama: () => import('../maps/yama/view'),
};
export const loadView = async (id: string) => (await VIEWS[id]!()).default;
/** いま描いているマップの見た目。画面を作る直前に入れ替える */
export let VIEW: MapView;
export function showView(v: MapView) { VIEW = v; }
