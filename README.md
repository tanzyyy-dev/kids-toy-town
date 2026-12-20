# ことことワールド

<img src="public/icon-512.png" width="96" alt="">

**こわれた街を、みんなでなおす。平和になった街を、のんびり眺める。**

**[ブラウザで遊ぶ](https://tanzyyy-dev.github.io/kids-toy-town/)**

ブラウザで遊ぶ、小さなおもちゃの街です。いたずら好きの怪獣や大ダコ、大きな鳥やゴリラが来て、街はめちゃくちゃに。転んだ人を助け、家や桟橋、滑走路や線路を直し、消防署や救助センターを建てて、働く車や船、飛行機、列車といっしょに追い返します。タップだけで、文字が読めなくても遊べます。

![マップを選ぶ画面](docs/screenshots/20-top.jpg)

きょうの気分で、どの街でも選べます。難しさは同じで、進み具合は別々に残ります。

| ことことタウン | みなとタウン | そらタウン | やまタウン |
|---|---|---|---|
| ![平和になった街](docs/screenshots/11-peaceful.jpg) | ![平和になった港](docs/screenshots/32-port-peaceful.jpg) | ![平和になった空港](docs/screenshots/55-sora-peaceful.jpg) | ![平和になった山の町](docs/screenshots/76-yama-peaceful.jpg) |
| ![怪獣モコドンとの再戦](docs/screenshots/09-battle.jpg) | ![大ダコのタコポンとの再戦](docs/screenshots/30-port-battle.jpg) | ![大きな鳥のソラポッポとの再戦](docs/screenshots/52-sora-battle.jpg) | ![ゴリラのヤマゴロンとの再戦](docs/screenshots/73-yama-battle.jpg) |
| ![勝利のパレード](docs/screenshots/10-parade.jpg) | ![海と陸のパレード](docs/screenshots/31-sea-parade.jpg) | ![航空ショー](docs/screenshots/54-airshow.jpg) | ![鉄道のパレード](docs/screenshots/75-yama-parade.jpg) |

| 人を助けて、直す | 消防艇が火を消す | スマートフォン |
|---|---|---|
| ![救助](docs/screenshots/04-rescue.jpg) | ![消防艇](docs/screenshots/28-fireboat.jpg) | <img src="docs/screenshots/35-port-phone.jpg" width="180" alt="スマートフォン表示"> |

## 遊び方

1. **えらぶ**：ことことタウン、みなとタウン、そらタウン、やまタウンのどれかをタップ。遊んでいる途中でも、左下の地図のボタンで、いつでも行き来できます。
2. **たすける・なおす**：光っている人や物をタップ。1件で10コインもらえます。
3. **たてる**：コインで4つの施設を建てて、3段階まで育てます。施設ごとに、働く車・船・ヘリ・線路の作業車が増えます。
4. **おいかえす**：全部育つと、怪獣や大ダコ、大きな鳥やゴリラとの再戦。育てた車や船、飛行機や列車が、放水やビームで撃ち合います。最後は「ひっさつわざ！」。ボタンを押さなくても、必ず勝てます。
5. **いたずらを見つける**：猫や犬が物を倒して逃げたり、小さなタコが海から手をのばしたり、小鳥がつついたり、子ゴリラが走ってきたり。いたずらの前にタップすれば、逃げていって20コインもらえます。
6. **眺める**：パレードを最後まで見ると100コイン。そのあとは平和な街。小さな事件は、働く車や船が自分で解決します。おまつりの準備や花の植えつけなど、平和なときだけの「おてつだい」も起こります。4つの街をクリアするまでは、休憩が明けると、ボスがもう1回遊びに来ます。
7. **ブロック建築（v6.1〜v6.6）**：基本4タウンをすべてクリアすると、どの街の隣にも新しい土地を増やせます。モード切り替えなしで街と建築現場を自由に見渡し、隣の土地や進捗サインを直接タップしてブロックを買えます（完成するまで何ができるかはお楽しみ。くわしくは [docs/BUILD_SYSTEM.md](docs/BUILD_SYSTEM.md)）。
8. **きんきゅうニュース（v6.8）**：4つの街をすべてクリアすると、30分のあいだに、ボスが時間をずらしてそれぞれの街へまた遊びに来ます。どの街がいつかは、毎回ちがいます。ほかの街で遊んでいても知らせが届き、「たすけに いく！」でまっすぐ向かえます。「あとで いく」を選んでも、困ることはありません。ときどき、ぴかぴかの「メタル」のボスが来ることもあります。

街は、指1本で動かし、2本指で拡大したり、ひねって回したりできます（パソコンはドラッグ・ホイール・右ドラッグ）。画面のボタンでも、回す・元に戻すができます。

### ホーム画面に置く

スマートフォンやタブレットのブラウザで「ホーム画面に追加」を選ぶと、専用のアイコンで、アプリのように開けます。通信できないときは遊べません。

iPhone と iPad では、ホーム画面から開くと記録がブラウザとは別になり、最初からになることがあります。ブラウザの記録は消えないので、続きは今までどおりブラウザで遊べます。

### 遊びすぎないために

最初にマップを選んでから30分で終わり、60分の休憩に入ります。マップを替えても、時間は延びません。育てた街とコインは残ります。休憩の画面にある「おうちの かたへ」から、おとなの方が1回だけ30分のばせます。端末の時計を変えるなどの方法で飛ばせるため、確実な制限ではありません（[くわしく](docs/SESSION_MANAGEMENT.md)）。

広告・課金・アカウント・外部通信・データ収集はありません。記録は端末の localStorage だけに保存します。

## 開発

必要なもの：Node.js 22 以上（開発時に使ったのは 26）

```bash
npm install
npm run dev          # 開発サーバー。URLに ?debug を付けると、場面・時間・コインなどを手動で変えられる（docs/DEBUG.md）
npm run build        # 型チェックして dist/ に書き出す
npm run preview      # ビルド結果を確認する
npm test             # ユニットテスト（最初から平和な街までの通しプレイを含む）
npx playwright install chromium webkit   # E2Eの初回だけ
npm run test:e2e     # 本番用とE2E用をビルドして、PC・タブレット・スマホで確認
npm run perf         # 表示時間・fps・メモリの実測（先に build と build:e2e。引数は scripts/perf.mjs の先頭に説明）
```

## 公開する

`main` に push すると、[GitHub Actions](.github/workflows/pages.yml) がユニットテストとビルドを行い、成功したときだけ GitHub Pages に公開します。

ほかの場所に置くこともできます。`npm run build` でできる `dist/` を、そのまま静的ホスティング（GitHub Pages、Cloudflare Pages、Netlify など）に置けば動きます。パスは相対指定なので、サブディレクトリでも動きます。サーバー側の処理や環境変数は不要です。

## 技術

React / TypeScript / Vite / Three.js / React Three Fiber / Drei / zustand / Web Audio API / Vitest / Playwright

3Dモデル・テクスチャ・アイコンは、すべてコードで生成しています。外部の画像や3Dモデルは使っていません。

## 音声

音楽・効果音と、文字が読めない子どものための音声ガイドがあります。どれも設定で別々に音量を変えられます。音声は開発時にローカルのAIモデルで生成し、MP3として同梱しています。ゲームの実行時にAIは使いません。作り方は [docs/AUDIO_GENERATION.md](docs/AUDIO_GENERATION.md) にあります。

## ドキュメント

- [ブロック建築システム](docs/BUILD_SYSTEM.md)
- [ゲームデザイン](docs/GAME_DESIGN.md)
- [ゲームバランス](docs/GAME_BALANCE.md)
- [遊ぶ時間と休憩](docs/SESSION_MANAGEMENT.md)
- [アーキテクチャ](docs/ARCHITECTURE.md)
- [航空交通のしくみ](docs/AIR_TRAFFIC.md)
- [鉄道とロープウェイのしくみ](docs/RAILWAY.md)
- [マップ・施設・事件の足し方](docs/MAP_DEVELOPMENT.md)
- [セーブデータと移行](docs/SAVE_MIGRATION.md)
- [音声の生成](docs/AUDIO_GENERATION.md)
- [デバッグモード](docs/DEBUG.md)
- [開発を引き継ぐエージェント向け](AGENTS.md)

## ライセンス

- **このリポジトリのコードとドキュメント**：[MIT License](LICENSE) です。`public/audio` の音声は対象外で、下記の条件に従います。
- **依存ライブラリ**：実行時の依存は MIT / Apache-2.0 / BSD-3-Clause / ISC です。
- **音楽**（`public/audio/bgm`）：[ACE Music](https://acemusic.ai) v1 Flash で生成したAI音声です。
- **声**（`public/audio/voice`）：[Irodori-TTS](https://huggingface.co/Aratako/Irodori-TTS-v5-Small) v5（MIT License）で生成したAI音声です。実在の人の声ではありません。
- **効果音**（`public/audio/se`）：Stability AI の Stable Audio 3 Small-SFX で生成したAI音声です（Powered by Stability AI）。

音声は、生成に使ったモデルの利用規約に従ってください。とくに、音楽と効果音は、ほかの生成AIモデルの学習には使えません。モデルの重みは同梱していません。
