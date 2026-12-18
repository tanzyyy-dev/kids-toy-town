# アーキテクチャ

## 全体像

```text
maps/kotokoto（配置・施設・事件・ボス）   config/balance（共通の時間と速さ）
                     │
ToyTownSim（src/game/sim.ts）  ← タップ、画面のボタン
  ├ core/phase         フェーズの移り方
  ├ incidents          事件の一覧と状態
  ├ dispatch           担当（車・ヘリ・人）を決めて向かわせる
  ├ facilities         施設のレベル、車とヘリの車庫
  ├ population         街の人
  ├ boss / parade      怪獣の台本 / 勝利パレード
  ├ traffic            車・信号・電車
  ├ repair / events    倒れる物 / 猫と犬
  └ bridge             保存への窓口（core/bind.ts がつなぐ）
        │ 毎フレーム値を読む          │ on() で通知（効果音・粒・曲・画面）
src/game/world（描画）          AudioEngine・Particles・src/ui

core/session + core/clock（遊ぶ時間と休憩） → src/app/App.tsx（街か休憩画面か）
zustand（コイン・施設・事件・時間・音量） ⇄ localStorage
```

- **シミュレーションは React にも Three.js にも依存しません。** そのため、最初から平和な街までの通しプレイを、ブラウザなしで約1秒で再現できます。
- **毎フレーム動く値は React の state に入れません。** 描画側は `useFrame` で値を読み、Object3D に直接書きます。
- 更新は時間ベースです。1フレームを最大1/30秒に分けて進め、処理落ちしても0.2秒より先へは飛びません。
- 休憩中は3Dの街を画面から外します。Three.js も BGM も動きません。

## 描画

- 色・つや・発光を頂点属性（`color`, `aFx`）に入れ、街のほぼ全体を1つのマテリアルで描きます（[materials.ts](../src/game/models/materials.ts)）。
- [kit.ts](../src/game/models/kit.ts) の `Kit` で基本図形を組み合わせ、動かない部品どうしを1つのジオメトリに結合します。`once` が同じ形を使い回します。
- タイヤ、木、信号の灯火、足もとの影、粒は InstancedMesh です。
- 写り込みは Drei の Lightformer でその場で作ります。HDR画像は使いません。
- カメラは OrthographicCamera です。画面の縦横比に合わせて、向きと表示範囲を毎フレーム決めます。縦画面では街を回し、外周を少し切って車を大きく見せます。
- 正面は全モデル共通で +z、地面は y=0 です。

## 車両の経路

1. [maps/kotokoto/layout.ts](../src/game/maps/kotokoto/layout.ts) に、道路の中心線をノードとエッジで定義します。
2. [roadGraph.ts](../src/game/systems/traffic/roadGraph.ts) が、左側通行の車線・曲がり角・立ち寄り先の経路を作ります。
3. 車は区間（`Leg`）の列を持ち、弧長に沿って進みます。前後輪の位置を経路から引いて、車体の向きを決めます。

衝突は物理演算ではなく、次の規則で避けます。

- 前方の車や動物との距離に応じて減速する。
- 交差点は、同じ向きの車か対向の直進どうしだけが同時に入れる。信号があれば、それにも従う。
- サイレン中の車とパレードは信号を無視でき、一般車が道をゆずる。
- 14秒動けない車は、短時間だけ他の車を無視して詰まりを解く。このとき、車どうしが重なって見えることがあります。

## 事件の流れ

`open → queued → going → working → 完了` の順にだけ進みます。

1. 事件のIDは `襲来の回数|通し番号|種類|対象` です。これだけで元の状態を復元でき、支払い済みの印にもなります。
2. `sim.ask(id)` で列に入り、`DispatchSystem` が専門の車・ヘリ、いなければ人を割り当てます。同じ事件を何度押しても1件です。
3. 現場に近い車線が2つあれば、早く着くほうを選びます（`nearestLane`）。
4. 終わると `onSolved` が街を元に戻し、保存側が報酬を1回だけ渡します。

小さな事件は `sim.stage(kind)` から始めます。猫・犬・いたずら者が現場に着き、いたずらをした瞬間に初めて `raise` で事件になります。寸劇の途中は保存しないので、閉じても何も壊れません。

襲来では、**壊れる物をすべて保存してから**演出を始めます。途中で閉じても、同じ壊れ方から再開します。

## 永続化と時間

保存は `kotokoto-town:save`（version 2）です。形式と移行は [SAVE_MIGRATION.md](SAVE_MIGRATION.md)、30分と休憩のしくみは [SESSION_MANAGEMENT.md](SESSION_MANAGEMENT.md) にあります。`store.mutate` は、書く直前に最新の記録を読み直します。

## 音

最初のタップまで `AudioContext` を作らず、音声ファイルも読みません。曲は `sim.mood` に合わせて切り替わり、初めて必要になったときに読み込みます。BGMのMP3には1周分の前後に余白があり、`loopStart` / `loopEnd` で折り返すので、MP3特有の無音による途切れが出ません。

## パフォーマンス

対策：ジオメトリとマテリアルの共有、インスタンス化、DPRの上限1.75、非表示タブでの描画と音の停止、音声と施設の画面の遅延読み込み。4秒間の平均が33fpsを下回ると、まずDPRを1に、それでも足りなければ影を切ります。

実測（2026-12-18、MacBook Air M5、ヘッドレス Chromium 159、`npm run perf`）。version 1 との比較：

| 項目 | 目標 | version 1 | version 2 |
|---|---|---:|---:|
| 街が見えるまで（PC 1440×900、DPR 2） | 3秒以内 | 0.29秒 | 0.28秒 |
| 街が見えるまで（スマートフォン相当） | 3秒以内 | 1.99秒 | 2.00秒 |
| フレームレート（どちらの画面も） | PC 60 / スマホ 30以上 | 60fps | 全場面で60fps |
| フレーム時間 p95 | - | 16.8ms | 16.8ms |
| 初回ロード（gzip換算） | 5MB以下 | 372KB | 397KB |
| 音声（最初のタップのあとに読む） | - | 1.8MB | 3.2MB |
| `dist` 全体 | - | 3.2MB | 4.6MB |
| ドローコール | - | 155〜240 | 141〜283 |
| 三角形（影を含む） | - | 39万〜49万 | 37万〜76万 |
| JSヒープ（開始時 → 街の時間で120分） | 増え続けない | 10.0 → 12.0MB | 10.7 → 15.3MB（30分で14.6MB） |

- 測った場面：初回の街、襲来、事件が多い街、全員で復興中、全施設が最大、複数のヘリ、再戦、パレード、施設の画面。
- 休憩中のメインスレッド使用率は0.1%で、3Dの画面（canvas）はありません。遊んでいるときは8〜15%です。
- 「スマートフォン相当」は 390×844・DPR 3・CPU 4倍減速・10Mbps です。同じMacのGPUを使うため、**実機の性能を示すものではありません。** 三角形は最大で約1.5倍に増えたので、古い端末では差が出る可能性があります。実機での確認はまだです。

## 機能を足すとき

施設・事件・ボス・マップは [MAP_DEVELOPMENT.md](MAP_DEVELOPMENT.md) を見てください。

| 足すもの | 変える場所 |
|---|---|
| 車種 | `config/vehicles.ts` と `models/vehicles.ts` |
| 建物・倒れる物 | `maps/kotokoto/layout.ts`、`models/buildings.ts`、`world/PropLayer.tsx` |
| 動物 | `systems/events/animal.ts`、`models/animals.ts`、`world/AnimalView.tsx` |
| 効果音 | [AUDIO_GENERATION.md](AUDIO_GENERATION.md) の手順のあと、`sim` から `this.sfx(名前)` |
