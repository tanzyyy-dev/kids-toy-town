# AGENTS.md

「ことことワールド」（Kotokoto World）の開発を引き継ぐコーディングエージェント向けの指示です。

「ことことタウン」は、最初のマップ（`kotokoto`）の名前。ゲーム全体の名前と取りちがえない。リポジトリ名・公開URL・localStorage のキー（`kotokoto-town:…`）は旧名のまま変えない。変えると進み具合が失われる。

## 守ること

- 合言葉は **「自分で平和にした街を眺める。」** 機能の数より、次にすることの分かりやすさと、眺める楽しさを優先する。
- 勧めることは、いつも1つだけ（`sim.goal()`）。はじめての順番「たすける → なおす → たてる」を崩さない。
- 対象は未就学児。怖い・急かす・責める・損をさせる表現は入れない。動物は敵ではない。怪獣はいたずら好きなだけで、だれも傷つけない。火は丸くゆっくり描き、人を巻きこまず、点滅させない。いたずら者はとぼけた顔で、警官から必ず逃げ切る。
- 広告・課金・外部通信・解析・アカウント・連続ログイン報酬を足さない。
- 見た目はすべてコードで作る。外部の画像・3Dモデル・テクスチャ・フォントは使わない。
- 物理演算、バックエンド、実行時のAIは使わない。
- 画面の文字は最小限にし、ひらがなを中心にする（「おうちの かたへ」の中は大人向け）。
- **マップに優劣をつけない。** 難しさ・価格・報酬はそろえ、どのマップもはじめから選べるようにする。まだ遊べないマップは画面に出さない。
- 既存の玩具の名称・ロゴ・デザインを真似しない。

## コマンド

```bash
npm run dev         # http://localhost:5173/?debug&seed=1（&map=minato・&map=sora・&map=yama を付けると、TOPを通らずに始まる）
npm run typecheck
npm test                                          # 一部だけなら npx vitest run play session
npm run test:e2e
npm run build && npm run build:e2e                # 次の2つの前に必要
npm run perf -- pc sora                           # pc / phone / moves / memory。マップを省くと、ことことタウン
node scripts/screenshots.mjs <出力先>             # 主要な87場面を撮る（約6分。2つ目の引数で絞れる。例：23-,24-）
```

`perf` の `pc`・`phone`・`moves` は、ほかの重い処理と同時に動かさないこと。

## 設計の約束

詳しくは [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。数字の理由は [GAME_BALANCE.md](docs/GAME_BALANCE.md)、マップや施設の足し方は [MAP_DEVELOPMENT.md](docs/MAP_DEVELOPMENT.md)。

- `src/game/sim.ts` と `src/game/systems/` に、React や Three.js を import しない。
- 毎フレーム変わる値を React の state や zustand に入れない。
- 乱数は `Rng` を使う（粒の散り方など、見た目だけのものは除く）。
- 共通の時間や速さは `src/game/config/`、価格・配置・事件・ボスなどマップごとの値は `src/game/maps/<id>/` に置く。共通の処理に、施設名・座標・マップIDの分岐を直接書かない。
- 見た目もマップごとに `maps/<id>/view.tsx` に置き、`VIEW`（`world/mapView.ts`）から使う。共通の部品から `maps/<id>` を import しない。
- 動いている街は、いつも1つだけ。`MAP` は動いている間に差し替わるので、値をモジュールの先頭で計算して持たない（必要なら `perMap` を使う）。
- 船は `SeaSystem` に任せる。水の範囲（`sea.water`）から出さない。
- 飛行機は `AirSystem` に任せる。滑走路は1機ずつ、駐機場は降りる前に予約する。滑走路と誘導路は、逆向きの一方通行のまま保つ（[AIR_TRAFFIC.md](docs/AIR_TRAFFIC.md)）。
- 列車・踏切・ロープウェイは `RailwaySystem` と `RopewaySystem` に任せる。列車は輪を一方通行、区間は1つずつ予約する。脱線やゴンドラの落下は描かない（[RAILWAY.md](docs/RAILWAY.md)）。
- 坂の高さ（`MAP.ground`）は描画だけで使う。経路や距離は平らなまま計算する。
- `wreck` に、`rescue` 以外の人の事件を入れない。助けに行く人がいなくなる。
- 現在時刻は `clock.now()` だけを使う。遊ぶ時間と休憩は絶対時刻で計算する。
- 全マップをクリアしたあとのボスの再襲来は、予定を `session.visits`（`core/visits.ts`）に持ち、`store.settleVisits` だけで街に反映する。いない街は記録だけを変え、動かさない。緊急ニュースは `claimAlert` で1つの襲来に1回だけ。30分の終わりの襲来とは別のもの（[SESSION_MANAGEMENT.md](docs/SESSION_MANAGEMENT.md#ワールドの再襲来)）。
- いない街へのボスは、待っている印（`raid`）を付けるだけ。壊すのは、訪ねて現れてから。途中で離れたら、残り（`left`）から続ける。
- 報酬や勝利は、演出の終わりではなく、決まった瞬間に保存する（頼んだ作業は `sim.request()`、勝利は `sim.win()`）。事件でないごほうびは `bridge.bonus(目印, 枚数)` で1回だけ。再戦・パレード中の移動の制限（`sim.locked`）で、保存の漏れをかくさない（[ARCHITECTURE.md](docs/ARCHITECTURE.md#報酬と状態の保存)）。
- メタルボスは `systems/boss/metal.ts` と `economy.metal` の数字だけで変える。はじめての襲来と、30分の終わりの襲来には出さない。
- 30分の延長（`store.extend`）は、休憩画面の「おうちの かたへ」だけから。1回の休憩につき1回を崩さない。
- カメラは `view.yaw` で回す。街は回さない。画面のボタンは `.ui` の中に置き、2本指を使う場所に `touch-action: manipulation` を書かない。
- フェーズの移り方は `core/phase.ts` だけで決める。
- 声は `VoiceGuide`（`audio/voice.ts`）に任せる。`sim` からは `news` で出来事だけを伝える。時間だけで鳴る声や、休憩中に繰り返す声を足さない（[AUDIO_GENERATION.md](docs/AUDIO_GENERATION.md)）。
- セーブは `store.mutate` を通す（ほかのタブの変更を消さないため）。報酬は事件のIDごとに1回だけ。
- 平和なときの「おてつだい」（`on: 'job'`）は、うれしい仕事だけにする。1件ずつ、頼まれなければ静かに引き上げ、損をさせない。
- ブロック建築は `src/game/build/` にまとめる。作品のデータは `works/`、走る飾りのコースは `paths.ts`、まわりの景観は `decor.ts`（完成前の `base` に、作品の正体が分かる物を置かない）。完成前に、作品の名前や正体を画面や声で出さない。`Town.tsx` でセーブ全体を購読しない（[BUILD_SYSTEM.md](docs/BUILD_SYSTEM.md)）。
- 再戦の撃ち合いは `systems/boss/battle.ts` に任せる。ボスの体力は `encounter.power` の1つだけで、攻撃が当たったとき（`land()`）にだけ減らす。見せかけの体力を別に持たない。マップごとの違いは `boss.battle` の `body`・`counter`・`finale`、武器は `config/battle.ts` の `ARMS` に書く。反撃は見た目だけで、街・コイン・勝敗に影響させない。
- 小さな事件は `sim.stage(kind)`（寸劇つき）で起こす。`raise` は、いたずらの瞬間と怪獣だけが使う。
- CSSのクラス名は、ボタンの種類（`rescue` `repair` `build` `boss` `attack` `special`）とぶつけない。
- どの事件も、施設がなくても人の手で解決できるようにする。進めなくなる条件を作らない。
- 新しいマテリアルを足す前に、共有の `plastic` で描けないか考える。
- モデルの正面は +z、地面は y=0。左側通行。
- 配置を変えたら、建物が倒れる向きに道路や別の建物がないか確かめる。

## 確認のしかた

テストの成功だけで、見た目が良いと判断しない。PC・縦画面・横画面のスクリーンショットを実際に見る。

`?debug` を付けると、フェーズ・事件・施設・時刻・コインを操作でき、休憩の解除や全マップのクリアもできる（[DEBUG.md](docs/DEBUG.md)）。パネルは `App` に置き、街がいる操作は `DebugTown`、セーブへの操作は `state/debug.ts` に書く。開発版とE2E版では `window.__town`（シミュレーション）、`__view`（カメラ）、`__game`（保存データ）、`__debug`（`level` / `maxAll` / `at(分)`）、`__go(マップID か null)`、`__audio`、`__clock` も使える。本番ビルドには入らない。

## 注意

- アイコンは `npm run icons` で書き出す。手で直さない。絵を変えたら `?v=` を上げる（`scripts/icons.mjs`）。
- `src/audio/manifest.ts` は生成ファイル。手で直さない。
- Playwright は、開発環境に入っていたブラウザに合わせて 1.65.1 に固定している。上げるときは `npx playwright install` が必要。
- 同じプロジェクトで `vite preview` を2つ同時に起動できないため、E2Eは `scripts/serve.mjs` を使う。
- 購入ボタンはコイン不足のとき `aria-disabled` になる。Playwright で押すには `force: true` が必要。
- Playwright の `waitForSelector` は要素をつかんだまま放さない。メモリを測るときに使うと、片づけ漏れに見える。
- `main` への push は、そのまま GitHub Pages への公開になる。
- push・公開・リモート設定の変更は、所有者の許可を得てから行う。
- モデルの重み、`.audio-work/`、ローカルの絶対パス、個人情報をコミットしない。
