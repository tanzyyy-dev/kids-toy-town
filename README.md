# ことことタウン

**こわれた街を、みんなでなおす。平和になった街を、のんびり眺める。**

**[ブラウザで遊ぶ](https://tanzyyy-dev.github.io/kids-toy-town/)**

ブラウザで遊ぶ、小さなおもちゃの街です。いたずら好きの怪獣が来て、街はめちゃくちゃに。転んだ人を助け、家を直し、消防署や病院を建てて、働く車といっしょに怪獣を追い返します。タップだけで、文字が読めなくても遊べます。

![平和になった街](docs/screenshots/11-peaceful.jpg)

| 怪獣が来た | 人を助けて、直す | 働く車が助けに行く |
|---|---|---|
| ![襲来](docs/screenshots/02-invasion.jpg) | ![救助](docs/screenshots/04-rescue.jpg) | ![消防車](docs/screenshots/07-vehicle.jpg) |

| 怪獣を追い返す | 勝利のパレード | スマートフォン |
|---|---|---|
| ![再戦](docs/screenshots/09-battle.jpg) | ![パレード](docs/screenshots/10-parade.jpg) | <img src="docs/screenshots/13-phone.jpg" width="180" alt="スマートフォン表示"> |

## 遊び方

1. **たすける・なおす**：光っている人や物をタップ。1件で10コインもらえます。
2. **たてる**：コインで4つの施設（消防署・病院・建設会社・警察署）を建てて、3段階まで育てます。施設ごとに働く車やヘリが増えます。
3. **おいかえす**：全部育つと、怪獣との再戦。みんなの力で、必ず勝てます。
4. **いたずらを見つける**：猫や犬が物を倒して逃げたり、いたずら者が火をつけて逃げたり。途中でタップすれば防げます。
5. **眺める**：パレードのあとは平和な街。小さな事件は、働く車が自分で解決します。

### 遊びすぎないために

1回30分で終わり、60分の休憩に入ります。育てた街とコインは残ります。端末の時計を変えるなどの方法で飛ばせるため、確実な制限ではありません（[くわしく](docs/SESSION_MANAGEMENT.md)）。

広告・課金・アカウント・外部通信・データ収集はありません。記録は端末の localStorage だけに保存します。

## 開発

必要なもの：Node.js 22 以上（開発時に使ったのは 26）

```bash
npm install
npm run dev          # 開発サーバー。URLに ?debug を付けると場面や時刻を手動で変えられる
npm run build        # 型チェックして dist/ に書き出す
npm run preview      # ビルド結果を確認する
npm test             # ユニットテスト（最初から平和な街までの通しプレイを含む）
npx playwright install chromium webkit   # E2Eの初回だけ
npm run test:e2e     # 本番用とE2E用をビルドして、PC・タブレット・スマホで確認
npm run perf         # 表示時間・fps・メモリの実測（先に build と build:e2e）
```

## 公開する

`main` に push すると、[GitHub Actions](.github/workflows/pages.yml) がユニットテストとビルドを行い、成功したときだけ GitHub Pages に公開します。

ほかの場所に置くこともできます。`npm run build` でできる `dist/` を、そのまま静的ホスティング（GitHub Pages、Cloudflare Pages、Netlify など）に置けば動きます。パスは相対指定なので、サブディレクトリでも動きます。サーバー側の処理や環境変数は不要です。

## 技術

React / TypeScript / Vite / Three.js / React Three Fiber / Drei / zustand / Web Audio API / Vitest / Playwright

3Dモデル・テクスチャ・アイコンは、すべてコードで生成しています。外部の画像や3Dモデルは使っていません。

## 音声

音声は開発時にローカルのAIモデルで生成し、MP3として同梱しています。ゲームの実行時にAIは使いません。作り方は [docs/AUDIO_GENERATION.md](docs/AUDIO_GENERATION.md) にあります。

## ドキュメント

- [ゲームデザイン](docs/GAME_DESIGN.md)
- [ゲームバランス](docs/GAME_BALANCE.md)
- [遊ぶ時間と休憩](docs/SESSION_MANAGEMENT.md)
- [アーキテクチャ](docs/ARCHITECTURE.md)
- [マップ・施設・事件の足し方](docs/MAP_DEVELOPMENT.md)
- [セーブデータと移行](docs/SAVE_MIGRATION.md)
- [音声の生成](docs/AUDIO_GENERATION.md)
- [開発を引き継ぐエージェント向け](AGENTS.md)

## ライセンス

- **このリポジトリのコードとドキュメント**：[MIT License](LICENSE) です。`public/audio` の音声は対象外で、下記の条件に従います。
- **依存ライブラリ**：実行時の依存は MIT / Apache-2.0 / BSD-3-Clause / ISC です。
- **音楽**（`public/audio/bgm`）：[ACE Music](https://acemusic.ai) v1 Flash で生成したAI音声です。
- **効果音**（`public/audio/se`）：Stability AI の Stable Audio 3 Small-SFX で生成したAI音声です（Powered by Stability AI）。

音声は、生成に使ったモデルの利用規約に従ってください。とくに、ほかの生成AIモデルの学習には使えません。モデルの重みは同梱していません。
