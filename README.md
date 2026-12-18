# ことことタウン

**何もしなくても楽しい。何かするともっと楽しい。**

**[ブラウザで遊ぶ](https://tanzyyy-dev.github.io/kids-toy-town/)**

ブラウザで眺める、小さなおもちゃの街です。車が走り、信号が変わり、電車がまわり、ときどき巨大な猫が道路で昼寝をします。小さな子どもから大人まで、文字が読めなくても遊べます。

![街の全景](docs/screenshots/town.jpg)

| 巨大な猫の昼寝 | 夜の街 | スマートフォン |
|---|---|---|
| ![猫](docs/screenshots/cat.jpg) | ![夜](docs/screenshots/night.jpg) | <img src="docs/screenshots/phone.jpg" width="200" alt="スマートフォン表示"> |

## できること

- **眺める**：車・電車・工事・消防が、操作なしで動き続けます。昼・夕方・夜も移り変わります。
- **さわる**：車はクラクション、消防署は出動、信号は切り替え。街にあるほとんどの物が、タップに返事をします。
- **ハプニング**：巨大な猫や犬が遊びに来て、家や信号をころんと倒します。パレードも通ります。
- **なおす**：倒れた物をタップすると、修復車が駆けつけます。放っておいても自動で直ります。
- **パワーアップ**：1日1回もらえる100コインで、観覧車や消防ヘリなど8種類を街に迎えられます。

広告・課金・アカウント・外部通信・データ収集はありません。記録は端末の localStorage だけに保存します。

## 開発

必要なもの：Node.js 22 以上（開発時に使ったのは 26）

```bash
npm install
npm run dev          # 開発サーバー。URLに ?debug を付けるとイベントを手動で起こせる
npm run build        # 型チェックして dist/ に書き出す
npm run preview      # ビルド結果を確認する
npm test             # ユニットテスト（放置テストを含む）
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
- [アーキテクチャ](docs/ARCHITECTURE.md)
- [音声の生成](docs/AUDIO_GENERATION.md)
- [開発を引き継ぐエージェント向け](AGENTS.md)

## ライセンス

- **このリポジトリのコードとドキュメント**：[MIT License](LICENSE) です。`public/audio` の音声は対象外で、下記の条件に従います。
- **依存ライブラリ**：実行時の依存は MIT / Apache-2.0 / BSD-3-Clause / ISC です。
- **音楽**（`public/audio/bgm`）：[ACE Music](https://acemusic.ai) v1 Flash で生成したAI音声です。
- **効果音**（`public/audio/se`）：Stability AI の Stable Audio 3 Small-SFX で生成したAI音声です（Powered by Stability AI）。

音声は、生成に使ったモデルの利用規約に従ってください。とくに、ほかの生成AIモデルの学習には使えません。モデルの重みは同梱していません。
