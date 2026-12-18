# AGENTS.md

「ことことタウン」の開発を引き継ぐコーディングエージェント向けの指示です。

## 守ること

- 合言葉は **「何もしなくても楽しい。何かするともっと楽しい。」** 機能の数より、眺める楽しさを優先する。
- 対象は未就学児。怖い・急かす・責める・損をさせる表現は入れない。動物は敵ではない。火事や災害は描かない。
- 広告・課金・外部通信・解析・アカウント・連続ログイン報酬を足さない。
- 見た目はすべてコードで作る。外部の画像・3Dモデル・テクスチャ・フォントは使わない。
- 物理演算、バックエンド、実行時のAIは使わない。
- 画面の文字は最小限にし、ひらがなを中心にする（「おうちの かたへ」の中は大人向け）。
- 既存の玩具の名称・ロゴ・デザインを真似しない。

## コマンド

```bash
npm run dev         # http://localhost:5173/?debug&seed=1
npm run typecheck
npm test
npm run test:e2e
npm run build && npm run build:e2e && npm run perf
```

`npm run perf -- fps` は、ほかの重い処理と同時に動かさないこと。

## 設計の約束

詳しくは [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

- `src/game/sim.ts` と `src/game/systems/` に、React や Three.js を import しない。
- 毎フレーム変わる値を React の state や zustand に入れない。
- 乱数は `Rng` を使う（粒の散り方など、見た目だけのものは除く）。
- 時間・価格・配置は `src/game/config/` に置く。
- 新しいイベントは、終わったら必ず `director.finish()` を呼ぶ。
- 新しいマテリアルを足す前に、共有の `plastic` で描けないか考える。
- モデルの正面は +z、地面は y=0。左側通行。
- 配置を変えたら、建物が倒れる向きに道路や別の建物がないか確かめる。

## 確認のしかた

テストの成功だけで、見た目が良いと判断しない。PC・縦画面・横画面のスクリーンショットを実際に見る。

`?debug` を付けると、イベント・時刻・コインを操作できる。開発版とE2E版では `window.__town`（シミュレーション）、`__view`（カメラ）、`__game`（保存データ）も使える。本番ビルドには入らない。

## 注意

- `src/audio/manifest.ts` は生成ファイル。手で直さない。
- Playwright は、開発環境に入っていたブラウザに合わせて 1.65.1 に固定している。上げるときは `npx playwright install` が必要。
- 同じプロジェクトで `vite preview` を2つ同時に起動できないため、E2Eは `scripts/serve.mjs` を使う。
- 購入ボタンはコイン不足のとき `aria-disabled` になる。Playwright で押すには `force: true` が必要。
- `main` への push は、そのまま GitHub Pages への公開になる。
- push・公開・リモート設定の変更は、所有者の許可を得てから行う。
- モデルの重み、`.audio-work/`、ローカルの絶対パス、個人情報をコミットしない。
