# アーキテクチャ

## 全体像

```text
config（配置・価格・時間）
        │
ToyTownSim（src/game/sim.ts）  ← タップ、パワーアップ
  ├ TrafficSystem   車両・信号・交差点
  ├ TrainSystem     電車・踏切
  ├ EventDirector   イベントの進行
  ├ Animal          猫・犬
  ├ PropSystem      倒れる物と修復
  └ Helicopter
        │ 毎フレーム値を読む          │ on() で通知（効果音・粒・曲の切り替え）
src/game/world（描画）          AudioEngine・Particles

zustand（コイン・解放状況・音量） ⇄ localStorage
        └ src/ui
```

- **シミュレーションは React にも Three.js にも依存しません。** そのため、ブラウザなしで20分間の放置をテストできます。
- **毎フレーム動く値は React の state に入れません。** 描画側は `useFrame` で値を読み、Object3D に直接書きます。React が再描画するのは、車の増減・解放・UIの操作のときだけです。
- 更新は時間ベースです。1フレームを最大1/30秒に分けて進め、処理落ちしても0.2秒より先へは飛びません。

## 描画

- 色・つや・発光を頂点属性（`color`, `aFx`）に入れ、街のほぼ全体を1つのマテリアルで描きます（[materials.ts](../src/game/models/materials.ts)）。
- [kit.ts](../src/game/models/kit.ts) の `Kit` で基本図形を組み合わせ、動かない部品どうしを1つのジオメトリに結合します。`once` が同じ形を使い回します。
- タイヤ、木、信号の灯火、足もとの影、粒は InstancedMesh です。
- 写り込みは Drei の Lightformer でその場で作ります。HDR画像は使いません。
- カメラは OrthographicCamera です。画面の縦横比に合わせて、向きと表示範囲を毎フレーム決めます。縦画面では街を回し、外周を少し切って車を大きく見せます。
- 正面は全モデル共通で +z、地面は y=0 です。

## 車両の経路

1. [layout.ts](../src/game/config/layout.ts) に、道路の中心線をノードとエッジで定義します。
2. [roadGraph.ts](../src/game/systems/traffic/roadGraph.ts) が、左側通行の車線・曲がり角・立ち寄り先の経路を作ります。
3. 車は区間（`Leg`）の列を持ち、弧長に沿って進みます。前後輪の位置を経路から引いて、車体の向きを決めます。

衝突は物理演算ではなく、次の規則で避けます。

- 前方の車や動物との距離に応じて減速する。
- 交差点は、同じ向きの車か対向の直進どうしだけが同時に入れる。信号があれば、それにも従う。
- サイレン中の車とパレードは信号を無視でき、一般車が道をゆずる。
- 14秒動けない車は、短時間だけ他の車を無視して詰まりを解く。このとき、車どうしが重なって見えることがあります。

## イベントと修復

`EventDirector` が大・小の枠を管理し、`ToyTownSim.startEvent` が中身を始めます。終わったら必ず `director.finish(kind)` を呼びます。呼び忘れると、その枠のイベントが二度と起きません。

倒れる物の状態は `standing → falling → fallen → waiting → repairing → standing` の順にだけ進みます。信号機が1本でも倒れている交差点は、信号なしとして扱います。

## 永続化

キーは `kotokoto-town:save`、現在のスキーマは version 1 です。[save.ts](../src/persistence/save.ts) の `parseSave` は項目ごとに検証し、壊れた項目だけを初期値に戻します。形式を変えるときは `SAVE_VERSION` を上げ、`parseSave` に移行処理を足してください。localStorage が使えない環境でも遊べますが、記録は残りません。

## 音

最初のタップまで `AudioContext` を作らず、音声ファイルも読みません。BGMのMP3には1周分の前後に余白があり、`loopStart` / `loopEnd` で折り返すので、MP3特有の無音による途切れが出ません。

## パフォーマンス

対策：ジオメトリとマテリアルの共有、インスタンス化、DPRの上限1.75、非表示タブでの描画と音の停止、音声とショップの遅延読み込み。4秒間の平均が33fpsを下回ると、まずDPRを1に、それでも足りなければ影を切ります。

実測（2026-12-18、MacBook Air M5、ヘッドレス Chromium 159）：

| 項目 | 目標 | PC 1440×900（DPR 2） | スマートフォン相当 390×844（DPR 3、CPU 4倍減速、10Mbps） |
|---|---|---:|---:|
| 街が見えるまで | 3秒以内 | 0.29秒 | 1.99秒 |
| フレームレート | PC 60 / スマホ 30以上 | 60.2fps | 60.1fps |
| フレーム時間 p95 | - | 16.7ms | 16.8ms |

- 初回ロード：372KB（gzip換算。目標は5MB以下。音声1.8MBは最初のタップ以降に読む）
- 描画：1フレームあたりドローコール155〜240、三角形 約39万〜49万（影を含む）
- メモリ（GC後のJSヒープ）：開始時 10.0MB、ゲーム内15分 11.4MB、60分 11.4MB、120分 12.0MB

スマートフォンの欄は、同じMacでCPUを4倍遅くした模擬環境です。GPUは遅くしていないため、**実機の性能を示すものではありません。** 実機での確認はまだです。

## 機能を足すとき

| 足すもの | 変える場所 |
|---|---|
| 車種 | `config/vehicles.ts` と `models/vehicles.ts` |
| 建物・倒れる物 | `config/layout.ts` の `STATIC_PROPS`、`models/buildings.ts`、`world/PropLayer.tsx` |
| 立ち寄り先 | `config/layout.ts` の `POIS` |
| パワーアップ | `config/upgrades.ts`、`sim.ts` の `applyUpgrade`、`world/Landmarks.tsx`、`ui/upgradeModels.ts` |
| イベント | `config/balance.ts`、`systems/events/director.ts`、`sim.ts` の `startEvent` |
| 動物 | `systems/events/animal.ts`、`models/animals.ts`、`world/AnimalView.tsx` |
