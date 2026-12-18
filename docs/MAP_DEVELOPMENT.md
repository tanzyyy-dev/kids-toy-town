# マップ・施設・事件の足し方

いま遊べるのは「ことことタウン」（`kotokoto`）と「みなとタウン」（`minato`）です。**そらのタウン・やまのタウンは、まだ作っていません。**

## しくみ

マップは2つに分かれています。

| ファイル | 中身 | 読むとき |
|---|---|---|
| `maps/<id>/index.ts` `layout.ts` | 数字と配置（`MapDef`）。Three.js を使わない | はじめに全部 |
| `maps/<id>/view.tsx` `models.ts` `BossView.tsx` など | 見た目（`MapView`）。形はすべてコードで作る | マップを選んだとき（TOPの絵を描くときにも） |

共通の処理は `MAP`（データ）と `VIEW`（見た目）だけを見ます。共通の処理に `if (map === 'minato')` のような分岐はありません。足りないものがあれば、分岐ではなく、**型に項目を足して**両方のマップに書いてください。

型：[maps/types.ts](../src/game/maps/types.ts) の `MapDef`、[world/mapView.ts](../src/game/world/mapView.ts) の `MapView`

| `MapDef` の項目 | 内容 |
|---|---|
| `tray` `frame` | 台の大きさ、縦画面で必ず見せる範囲 |
| `nodes` `edges` `entries` `pois` | 道路、信号、街の出入り口、車庫と立ち寄り先 |
| `props` `trees` `roadSpots` `walks` | 倒れる建物と設備、飾りの木、ひびの入る場所、人の歩く道 |
| `rail` / `sea` | 電車の線路 / 海・航路・桟橋・船。**どちらも、なければ書かない** |
| `people` `hero` `cars` | 街の人、襲来のあと立っている人、最初の車 |
| `facilities` `police` | 施設の場所、レベルごとの価格・車・船・ヘリ・働く人、いたずら者を追う施設 |
| `incidents` `first` `wreck` `sessionWreck` `trickle` | 事件の担当と時間、はじめに体験する2つ、襲来で起きること、あとから起きること |
| `boss` | 動く道すじ、陸か海か、再戦の長さ、いたずらの回数 |
| `paradeRing` `paradeFloats` `gifts` `giftCars` | パレードの道と山車、勝ったあとに加わるもの |
| `toys` `tour` | さわって遊べるもの、ヘリの見回りの輪 |
| `bgm` `sfx` | 場面ごとの曲、このマップだけで使う効果音 |

| `MapView` の項目 | 内容 |
|---|---|
| `Scene` | 地面と、そのマップだけの景色 |
| `Boss` | ボスの形と動き |
| `facility` `signs` | 施設の形（施設のIDとレベルから）、予定地の看板の絵 |
| `props` | 倒れる物の形。共通の家・木・信号などは書かなくてよい |
| `preview` | TOPのカードに描く、小さな箱庭 |
| `Extra` `rest` `ship` | 施設につく動く飾り、施設の絵に使う船など（必要なときだけ） |

## マップを足す手順

例として、`sora`（そらのタウン）を足すとします。やまのタウンも同じです。

1. **配置を作る**：`src/game/maps/sora/layout.ts` に、道路・施設の予定地・建物・人を書く。施設は4つ、予定地の大きさは既存のマップにそろえる。
2. **データを作る**：`maps/sora/index.ts` に `MapDef` を書く。価格は既存のマップと同じ30・50・70、`wreck` は36件前後、`boss.battle` の数字は既存のマップと同じにする。難しさをそろえるため、最初は変えない。
3. **登録する**：`maps/index.ts` の `MAPS` に1行足す。これで保存・時間・コインは自動で対応する。セーブの版は上げなくてよい。
4. **画面なしで遊べるか確かめる**：`src/tests/port-4.test.ts`・`port-8`・`port-12` をまねて `playThrough(seed, 4, 'sora')` を通す。**見た目を作る前に、最後まで遊べることを確かめる。**
5. **見た目を作る**：`maps/sora/view.tsx` に `MapView` を書き、`world/mapView.ts` の `VIEWS` に1行足す。ボスは `BossView.tsx` に分ける。
6. **TOPの飾り**：`ui/mapArt.tsx` にカードの色と小さな絵、`ui/icons.tsx` の `Boss` に顔を足す。
7. **音**：[AUDIO_GENERATION.md](AUDIO_GENERATION.md) の手順で曲と効果音を作り、`audio/names.ts` の `MAP_SFX` と、`MapDef` の `bgm`・`sfx` に書く。
8. **見る**：`?map=sora&seed=1` で直接開ける。`scripts/screenshots.mjs` に場面を足し、PC・縦画面・横画面で見る。
9. **測る**：`npm run perf -- pc sora`・`phone sora`・`memory sora`・`moves`。

空を飛ぶ乗り物や、山道・ロープウェイのように、いまの `traffic` と `sea` で表せない動きが要るときは、`systems/sea/` と同じ形で `systems/<名前>/` を作り、`MapDef` に省略できる項目（`sea?` のような）を足します。書かなかったマップには影響しません。

TOPのカードは、3枚目から並びが変わります。**3枚以上の見え方はまだ確かめていません。**

## 海を作るとき

- `water` は、船が入れる四角の集まり。船の中心はこの外へ出ない。桟橋と防波堤の分は、はじめから抜いておく。
- `ring` は一方向に回る輪。海上パレードも同じ輪を使うので、岸と桟橋から船の幅以上はなす。
- `berths` の `heading` は岸に平行に。`in` の最初と `out` の最後は、`ring` の点にする。
- `?debug` の「航路」で、航路と桟橋を線で見られる。
- `src/tests/port.test.ts` の「10分間、陸に上がらず、重なり続けず、止まったままにならない」を、新しいマップでも通す。

## 施設を足す

1. `maps/<id>/index.ts` の `facilities` に足す。`units[].poi` には `pois` の車庫、`ships[].berth` には桟橋の名前を書く。
2. `pois` に車庫を、車の台数分足す。パレードや帰庫で車が重ならない間隔にする。
3. `maps/<id>/models.ts` の `facilityModel` に、レベル1〜3の形を足す。
4. `incidents` のどれかの `facility` を、その施設のIDにする。
5. `npx vitest run` を実行する。**施設が増えると必要なコインも増える**ので、`wreck` の件数も見直す（[GAME_BALANCE.md](GAME_BALANCE.md)）。

## 事件を足す

1. `types.ts` の `IncidentKind` に名前を足す。
2. `incidents` に、`on`（何に起きるか）・担当・作業時間・人数・報酬・勧める順番を書く。壊れ方と直り方は `on` で決まるので、たいていは `sim.ts` を変えなくてよい。
3. 新しい `on` が要るときだけ、`sim.ts` の、事件が起きたときと直ったときの `switch` と、`world/Troubles.tsx` の目印の高さを足す。
4. 襲来のあとに起きる事件なら、`prank` に寸劇の役者（`dash` `rascal` `squirt`）を書く。
5. 施設がなくても人の手で解決できることを、テストで確かめる（`port.test.ts` は、書かれた事件を全部ためす）。

## 配置の約束

- 左側通行。建物の正面は +z、地面は y=0。
- 倒れる向き（`fall`）に、道路や別の建物がないようにする。台の外へはみ出す場所では、`props` の `lean` で倒れる角度を浅くする。
- 予定地は、レベル3の建物と車庫が入る広さにする。ボスの `stand` は、施設の車の出口をふさがない場所にする。
- 画面の手前の建物が、奥の目印を隠さないか、スマートフォンの縦画面で見る。

## できたら確かめること

- `npm run typecheck && npm test` と `npm run test:e2e`
- `npx vitest run play port long --disable-console-intercept` の時間と、`maxTravel`（最長の移動）・`maxStuck`（最長の立ち往生）。**既存のマップとの差が1割以内**か
- `node scripts/screenshots.mjs <出力先>` の画像を、自分の目で見る
