# マップ・施設・事件の足し方

いま遊べるのは「ことことタウン」だけです。マップを選ぶ画面はまだありません。

## データで変えられるもの

型は [maps/types.ts](../src/game/maps/types.ts) の `MapDef` です。共通の処理は、ここから値を読みます。

| 項目 | 内容 |
|---|---|
| `nodes` `edges` `pois` | 道路、信号、車庫と立ち寄り先 |
| `props` `roadSpots` | 倒れる建物と設備、ひびの入る場所 |
| `people` `hero` `cars` | 街の人、襲来のあと立っている人、最初の車 |
| `facilities` | 施設の場所、レベルごとの価格・車・ヘリ・働く人 |
| `incidents` `wreck` `sessionWreck` `trickle` | 事件の担当と時間、襲来で起きること、あとから起きること |
| `boss` | 動く道すじ、再戦の長さ、いたずらの回数 |
| `paradeRing` `paradeFloats` `gifts` | パレードの道と山車、勝ったあとに加わるもの |

## まだコードに残っているもの

2つ目のマップを作るときに、あわせて分けてください。使い道が決まる前の抽象化を避けるため、今は分けていません。

| 場所 | 中身 |
|---|---|
| `world/Landmarks.tsx`、`config/layout.ts` の再エクスポート | 地面・線路・池・噴水など、ことことタウンの景色 |
| `models/facilities.ts` | 4施設の形（`facilityModel(id, level)`） |
| `models/boss.ts`、`world/BossView.tsx` | モコドンの形と動き |
| `systems/boss/encounter.ts` | ボスの台本（順番と動作の種類） |
| `systems/traffic/train.ts` | 電車 |
| `audio/engine.ts` | 場面と曲の対応 |
| `maps/index.ts` の `MAP` | いまのマップを起動時に1つに決めている |

## 施設を足す

1. `maps/<id>/index.ts` の `facilities` に足す。`units[].poi` には、`pois` に作った車庫の名前を書く。
2. `pois` に車庫を、車の台数分足す。パレードや帰庫で車が重ならない間隔にする。
3. `models/facilities.ts` に、レベル1〜3の形を足す。
4. `incidents` のどれかの `facility` を、その施設のIDにする。
5. `npx vitest run` を実行する。**施設が増えると必要なコインも増える**ので、`wreck` の件数も見直す（[GAME_BALANCE.md](GAME_BALANCE.md)）。

## 事件を足す

1. `types.ts` の `IncidentKind` に名前を足す。足りない場所は型エラーで分かる。
2. `incidents` に、担当・作業時間・人数・報酬・勧める順番を書く。
3. `sim.ts` の、事件が起きたときと直ったときの `switch` に、街の変化を足す。
4. `world/Troubles.tsx` に目印と見た目を足す。
5. きっかけの寸劇をつけるなら、`sim.stage` に足す。
6. 施設がなくても人の手で解決できることを、テストで確かめる。

## マップを足す

1. `src/game/maps/<id>/` に `layout.ts` と `index.ts` を作り、`MapDef` を書く。
2. `maps/index.ts` の `MAPS` に加える。保存はマップIDごとに分かれているので、形式は変えなくてよい。
3. 上の「まだコードに残っているもの」を、マップごとに選べるようにする。
4. `MAP` を、起動時に `save.mapId` から選ぶようにする。
5. 選ぶ画面を作る。**コイン・音・遊ぶ時間と休憩は全マップ共通**なので、マップを替えても30分は延びない。

## 配置の約束

- 左側通行。建物の正面は +z、地面は y=0。
- 倒れる向き（`fall`）に、道路や別の建物がないようにする。
- 予定地は、レベル3の建物と車庫が入る広さにする。ボスの `stand` は、施設の車の出口をふさがない交差点にする。
- 画面の手前の建物が、奥の目印を隠さないか、スマートフォンの縦画面で見る。

## できたら確かめること

- `npm run typecheck && npm test` と `npm run test:e2e`
- `npx vitest run play long --disable-console-intercept` の時間と、`maxTravel`（最長の移動）・`maxStuck`（最長の立ち往生）
- `node scripts/screenshots.mjs <出力先>` の17枚を、自分の目で見る
