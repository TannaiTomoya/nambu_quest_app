# 南部もぐり｜洋野町の海底探索ゲーム

[本番](https://nambu-moguri.com/) ・ [制作の背景](https://nambu-moguri.com/about/) ・ [初代タイムアタック](https://nambu-moguri.com/classic)

岩手県洋野町の潜水文化、海を支える仕事と地域の人に出会うブラウザゲーム。遊びと地域学習のための創作で、潜水の実技教材ではありません。

## すぐに試す

Node.js 22.12 以上を推奨。リポジトリ直下で実行します。

```bash
npm ci
npm test
npm run build
python3 -m http.server 8080 --directory prototype
# http://localhost:8080/
```

`npm run build` で Three.js と Leaflet を使う海底探索、まち歩き、交流クエスト用の地図を個別の ES モジュールにまとめ、地図の CSS・画像・ライセンスとともに `prototype/dist/` に生成します。生成物は Git の管理外です。`npm run dev` では事前ビルド後に Pages Functions も起動します。

## 遊び方

- 「冒険をはじめる」から海底の観察、港の点検、沈船の調査を選択。左右長押しで移動して、金色の範囲に針が入ったら調査。PC では矢印キーとスペース。35、40、45秒の各海域で、正確さ、連続成功、残り時間が得点になります。WebGL 2 が使えない場合は Canvas 2D で同じ判定を使います。
- 船上の送気パズルでは、ホースを回転させてポンプと六号を接続。初代の装備準備、連打、宝箱、帰還動画も「遊び方」から遊べます。
- 「まち歩き」は種市駅南側、ウニーク、種市海浜公園、宿戸のヒロノットの4地点。現地スタンプは任意です。全3海域と図鑑9問の達成に加え、地域の活動を1つ自己チェックすると「洋野の語り部」になります。
- 「洋野とつながる」では週替わりの六号の便り（毎週月曜、日本時間、全4通）、地元の人の記事、催し、体験、学校の情報へ進めます。ヒロノットはスパルタキャンプの会場として紹介しています。募集状況は町の発信をご確認ください。登録、応募、特典発行をゲームでは受け付けません。

## 洋野町スパルタキャンプで使う

- [合宿中の町巡り](https://nambu-moguri.com/#camp) は宿戸の[ヒロノット](https://hirono-nigiwai.com/shisetsu#access)で出発準備。「暮らし」「食と仕事」「人のつながり」からテーマを決めます。種市駅前・ウニーク・種市海浜公園から好きな順で2地点以上を選び、ヒロノットで30秒の発表か一人での振り返りをすると達成です。出発地点で別のテーマを選び直せます。
- 宿戸と種市は離れています。移動時間、天候、帰りの交通、開館情報を確認してください。交流は相手が希望するときに限り、受け入れの事前合意や施設の公認はありません。来訪・測位・購入・撮影は不要です。会場で[ひろのの栞](https://hirono-shiori.jp/)や[町の公園案内](https://www.town.hirono.iwate.jp/doc/2022041400012/)を使っても達成できます。
- [合宿のあと](https://nambu-moguri.com/#aftercamp) は既に修了した人も直接開始できます。任意の起点日から7日後に町の人の記事を紹介、30日後に[町の催し](https://portal.town.hirono.iwate.jp/event/)に仲間を誘い、90日後に次の交流日を相談。合宿で考えた試作品を希望者に見てもらう卒業制作も用意しています。3つの約束と月替わり課題（日本時間、年12題を繰り返し）は自己申告です。
- 3回の終日予定を端末内で生成し、任意で .ics 形式でダウンロードできます。通知は取り込み先で設定します。起点の変更は既に取り込んだ予定を更新しません。文例は手元にコピーするだけで、ゲームからメールや招待を送る機能はありません。

### 話のきっかけと「またね絵はがき」

- 3地点 × 3テーマ × 2枚の話題から選びます。自分の体験を少し話し、相手が希望したときだけ1問。お礼を伝えたら仲間に交代し、次の質問は仲間同士で。対話と資料は同じ報酬です。質問例と案内役は創作です。
- 自分が地点の課題を達成すると、6枚のかけらを入れ替える絵はがきパズルに挑めます。QRチームでは自分が解いた地点が対象です。修了生は「合宿のあと」の記事の謎からも解放できます。駅前、海の幸、海辺の3枚で「洋野の絵はがき作家」に。絵は創作で、保存するPNGに自分やチームの情報は入りません。
- 絵はがきごとに違う再会の提案が届きます。洋野町で会うかオンラインを選び、次の候補日を1件だけ保存できます。誘い文をコピーし、必要なら7・30・90日後の予定とは別に終日予定1件を保存できます。予約や自動送信はありません。取り込み済みの予定はカレンダー側で変更してください。
- 再会したら「おかえりミッション」を開き、前回と今で印象に残ったものを1枚ずつ選んで見比べます。ひとりでも遊べます。達成は自己申告で、3地点の消印が揃うと「三つの景色の語り部」に。来訪証明や特典はありません。
- 個人手帳にパズル解放・完成・おかえりの各印と再会候補（対象地、日付、現地かオンラインか）を端末内の数値で保存します。個人の約束、会話、連絡先、個人モードで選んだ札は班や計測には送りません。候補は変更・削除でき、おかえり達成時にも消えます。共用端末ではご注意ください。
- 記事の謎は[ひろのの栞「この町を駆け巡る」](https://hirono-shiori.jp/yomimono/この町を駆け巡る/)、[同「宝の海」へ](https://hirono-shiori.jp/yomimono/「宝の海」へ/)、[洋野町「種市海浜公園」](https://www.town.hirono.iwate.jp/doc/2022041400012/)を参照しています。

### 交流クエストのルートマップ

- 読み込み時はヒロノット起点の下見です。「現在地を確認」で1回だけ測位し、「到着を自動検知」で画面を開いている間の位置更新を開始できます。出発地を含む4地点への直線距離と、道路上の参考距離を表示します。行き先を選ぶと青線が切り替わります。青い点は周辺で測位できたときの位置です。全域・種市・宿戸のボタンで表示範囲を切り替えられます。
- 青線は [OpenStreetMap の加工データと経路計算の詳細](docs/walking.md) を参照してください。道路に接続できない区間は線で補わず、起終点と道路の間は別に表示します。地図データ範囲外、道路から100m超、通行可能な接続が見つからない場合などは経路を表示しません。Google マップを選んだ場合は目的の施設名のみを渡します。歩道や道路の状況は現地優先で、避難経路には使えません。宿戸と種市の移動には [JR八戸線の宿戸駅](https://timetables.jreast.co.jp/timetable/list0840.html)・[種市駅](https://timetables.jreast.co.jp/timetable/list0970.html) の時刻表も確認してください。
- 自動検知は停止ボタン、別画面への移動、ページ非表示で終了します。復帰しても測位は自動再開しません。到着したら架空の案内役が現れて該当地点のミッションへ移ります。位置情報が使えない場合や天候が悪い場合も、行程から各地点を選び、資料で進められます。
- 各端末で遊ぶ「チームで協力」を選ぶと、対話・資料のあとに3地点×3テーマの協力パズルに挑戦できます。聞き手は物語の3語を読み上げ、解き手が対応する札を順に押します。1台で交代するか、2台で同じテーマと地点を選んで、双方に同じ答えを入力します。2地点の協力印を集めてヒロノットで発表するとチームクリアです。通常モードで取った印は協力印に数えません。テーマ変更を確定すると両方の町巡りの印と発表結果がリセットされます。このモードは各端末で進みます。リアルタイムで共有する場合は以下のQRチームを利用してください。

### QRチームで遊ぶ

1. [町巡り](https://nambu-moguri.com/#camp)で「QRでチームを作る」から代表のニックネームとテーマを決めます。仲間はスマホのカメラでQRを読み、申請後に本人の確認コードを代表と照合します。招待は10分間有効で、再発行すると以前の招待と申請は無効になります。
2. 承認された全員がチームの進捗、協力印・現地スタンプ、挑戦中の地点、発表状況を確認できます。仲間が同じ地点の聞き手と解き手に分かれ、各自で解答しましょう。班で2地点以上、2人以上の参加者全員が1つ以上達成してヒロノットで発表を終えるとクリアです。
3. 「位置を共有する」は初期状態でオフです。オンにすると表示中の最新の緯度・経度を小数第4位に丸め、同じチームだけに地図のピンとして送ります。座標の共有をオフにしていても、現地印や挑戦中の地点は仲間に見えます。位置は停止・非表示・画面移動・切断で消え、通信できない場合でも最新更新から最長60秒で非表示になります。自動再開しません。
4. 手帳からは、本人が「班に見せる」で確認した定型の絵と消印だけを共有します。退出と除外では本人の共有情報が、解散と作成から12時間の期限ではチームの情報すべてが削除されます。代表の譲渡はありません。非表示からの復帰時は再認証し、同じタブの再読み込みにも対応します。復帰にはブラウザのCookieとセッションストレージが必要です。

### 修了後の再会班

1. [合宿のあと](https://nambu-moguri.com/#aftercamp)で「また会おう、再会班」を開き、ニックネームで作成。別の10分招待QRかリンクで集まり、代表が確認コードを照合して1台ずつ承認します。町巡りの名簿・位置は引き継ぎません。別の班を作るときは「追加で再会班を作る」を使います。
2. 町巡り班・再会班とも、完成した絵はがきを1枚ずつ選択して共有・取下げできます。消印が変わったら「消印を更新」で反映してください。絵と消印は個人手帳の自己申告で、取得の証明には使えません。
3. 共有された一枚の「ここで会う日を提案」から、地点、未来の日時（日本時間）、現地・オンラインを提案できます。全員が参加可・未定・欠席を選び、参加可が2人以上になったら代表が確定します。確定中は各自が開始時刻入りの予定を保存できます。名簿・出欠・招待は含みません。催しの予約や通話は行いません。
4. 確定時に参加可だった人が手元で札を選び、全員が選んだら一斉に開きます。選んだ理由を話し、全員発表でクリア。消印が届くよう全員が達成画面を確認してから、代表が「次の回を始める」で確定と進行をリセットします。
5. 同じ端末・ブラウザで再開します。端末に再開用の部屋IDと専用のHttpOnly Cookieが必要です。位置共有はありません。退出・除外で本人のデータを削除し、確定した班の予定は参加者が2人以上なら残ります。解散か作成から180日で共有データを削除します。個人の手帳とカレンダーに取り込んだ予定は端末に残ります。

### 季節のおかえりミッションと端末通知

- [洋野町の催し](https://portal.town.hirono.iwate.jp/event/)から一般向けの候補を抽出し、主催者の日程を確認した企画や旬の食材から選んだ土曜を加えます。候補は3日以上先で班の期限内。日付を押して仮入力し、会い方・地点・日時を調整してから班へ提案します。集合時刻と催しの時刻は別です。参加条件と入荷は各案内でご確認ください。公式カレンダーの取得失敗時も個別に確認した日程と食材は選べます。
- 3〜5月、6〜8月、9〜11月、12〜2月の4季と3地点の組み合わせで、班の再会日または個人の候補日に合わせて札とお題が変わります。更新前に確定した回は札の意味を維持します。
- 確定時に「参加可」の本人が今回の通知を選び、端末で許可すると、開始24時間前・2時間前のうち登録後の分だけ通知します。iPhoneは参加前にホーム画面に追加し、そこから開いて招待リンクを貼り付けてください。プッシュは通知許可・通信・OSの状態で届かない場合があります。予定ファイルも同じタイミングの通知を含み、重複や日程変更は端末側で調整します。
- Web Push の初期設定は各環境で一度だけ `node scripts/configure-reminder.mjs preview`、`node scripts/configure-reminder.mjs production` を実行。既存の `REUNION_VAPID` は上書きしません。通知先はその回の中だけで保持し、個別停止や資格喪失、確定解除、解散、期限切れ、最後の送信で消します。配信済みの通知は回収できません。プッシュサービスからの失効応答で登録を破棄し、通信断などでの同じ枠の再送はしません。

詳しい権限は [docs/authorization.md](docs/authorization.md) が正本です。WebSocketは最新位置の共有と状態の配信に使います。部屋ごとに別の Durable Object が更新権限と達成を判定し、位置はメモリにのみ一時保持します。各班の参加セッション、進捗、選択された絵と消印、再会班の予定・回答・札を有効期間中保存し、既存計測の D1 へは送りません。

## 構成と出典

| 場所 | 内容 |
|---|---|
| `prototype/index.html`、`js/quest.js`、`css/quest.css` | 画面、進捗、結果、帰還映像 |
| `prototype/js/dive.js`、`js/hose.mjs` | Three.js と Canvas による海底調査、送気パズル |
| `prototype/js/field.js`、`js/geo.mjs` | Leaflet、測位、距離と精度の判定 |
| `prototype/js/camp-nav.js`、`js/arrival.mjs`、`js/walking.mjs` | クエストの地図、測位の開始と停止、道路探索 |
| `prototype/js/expedition.mjs`、`js/relay.mjs` | 地点の案内役、協力プレイの進捗、暗号 |
| `prototype/js/guide.mjs` | 各クイズの根拠、活動、週替わりの便り |
| `prototype/js/camp.mjs`、`js/camp-ui.mjs`、`js/camp-calendar.mjs` | 交流の質問・出典、進行、修了生の課題とカレンダー |
| `prototype/js/talk-cards.mjs`、`js/post-office.mjs`、`js/postcard-art.mjs`、`js/return-trip.mjs` | 会話カード、絵はがき、再会のミッションと予定 |
| `prototype/classic.html`、`config/game-config.json` | 初代版の設定と共通の計測先リンク |
| `prototype/about/`、`prototype/pitch/` | 紹介ページと初代発表時の資料 |
| `functions/`、`db/` | 既存の計測用 Pages Functions と D1 |
| `functions/reunion.js`、`prototype/js/reunion-panel.mjs`、`prototype/js/card-share.mjs` | 再会班の通信、日程投票、おかえりの札、両班の絵はがき共有 |
| `functions/team.js`、`team/`、`prototype/js/team-*.mjs` | 同一オリジンのチームAPI、ルームの認可と配信、招待と地図の操作 |
| `tests/` | 距離、精度、パズル、称号、クイズ、会場リンクなどの回帰テスト |

- [洋野町の歴史資料](https://www.town.hirono.iwate.jp/doc/2013051500045/)と[岩手県立種市高等学校の年表](https://tan-hs.note.jp/n/n4f487b03218a)を照合。1898年の座礁と翌1899年の技術伝承を区別しています。六号、調査海域、沈船や週替わりの便りは創作。町や学校の公認・監修を意味しません。
- 最初の3地点は[みちのく潮風トレイルQ&A集 p.57](https://m-tc.org/wp-content/uploads/2023/08/%E3%80%90%E6%9C%80%E7%B5%82%E7%89%88%E3%80%91FAQ.pdf#page=57)の駐車場代表点。4地点目は[ヒロノットの案内](https://hirono-nigiwai.com/shisetsu#access)と[地理院地図・空中写真](https://maps.gsi.go.jp/#18/40.36791/141.74757/)を照合した建物周辺の目安です。現地実測は行っていません。駐車場内への立ち入りは不要です。
- [地理院タイル](https://maps.gsi.go.jp/development/ichiran.html)は表示範囲に応じて読み込みます。HTTPS または localhost でボタンを押した場合に限り、ブラウザの位置情報を使用します。推定誤差60m以内かつ直線距離＋推定誤差が120m以内で判定。実座標に合わせたタイル要求やバックグラウンド追跡は行いません。本人がQRチームの位置共有を有効にした場合のみ、丸めた最新位置を一時共有します。測位の拒否や低精度、地図の障害時にも一覧とクイズを利用できます。
- 最高得点と各種達成フラグ、町巡りのテーマと選択した交流方法、任意の起点日、最後に月替わり課題を達成した年月と達成月数は同一ブラウザの localStorage に保存され、共用端末では他の利用者も見られます。手帳や現地スタンプにサーバー上のアカウント、公開機能、実際の特典はありません。成績のコピーに現地情報は含みません。町巡りの会話内容、氏名、連絡先は入力不要です。個人の予定は端末に保存します。班での共有は上記の通りです。
- 題字は Yuji Syuku（SIL OFL 1.1、`prototype/assets/Yuji-OFL.txt`）。背景・海域イラストと4人の案内役は本作向けの AI 生成素材。3D モデル、アニメーションとパズルはコードで作成。個人が写る非公開の資料や履歴は配信ルートの外で管理してください。

## 計測

新版は game_version 2.6.0、初代は 1.0.0 です。クライアントは次のイベントを送信します（詳細な契約は [`docs/tracking-worker.md`](docs/tracking-worker.md)）。

- `game_started` / `game_completed` / `replay_started` — `POST /events`
- `official_link_clicked` — 外部リンクを `GET /go/:destinationId?sid=` 経由にすることでWorker側が記録
- `official_link_fallback_opened` — Worker未達時にフォールバックの直接リンクを開いたクリック（復旧後に再送され、クリック率の取りこぼしを防ぐ）

設計上の約束：

- session_id は1プレイごとの `crypto.randomUUID()`。個人情報は送らない
- **冪等性**：全イベントに生成時1回だけ発行する `event_id`（UUID）を付与。再送しても同じ値のため、Worker側（D1の `event_id` UNIQUE制約 + `INSERT OR IGNORE`）で重複保存を防げる
- **outbox方式**：イベントは先に sessionStorage のキューへ保存し、送信成功後に削除。送信中にタブを閉じても消えず、オンライン復帰・pagehide・タブ非表示のタイミングで再送
- 送信失敗でもゲームは止まらない
- Workerに到達できない場合、外部リンクは直接URLへフォールバック（リンクは必ず開ける）
- **environment** をホスト名から自動判別して全イベントに付与（`127.0.0.1`→`dev`、`*.pages.dev`→`staging`、独自ドメイン→`production`）。ステージング操作が本番KPIへ混ざらない
- 流入元の計測はゲームURLの `?src=` で行う（例: QRコードに `?src=reception_2026` を付与）

主KPI：公式情報クリック率 =（`official_link_clicked` または `official_link_fallback_opened` のユニークsession数）÷ `game_completed` のユニークsession数（`environment='production'` で絞る）

destinationId → 実URL の対応表は `game-config.json` の `DESTINATIONS` が唯一の定義で、Worker側もこれを許可リストとして読む想定です（クライアントとWorkerのリンク先ずれを構造的に防止）。

送信先は `prototype/js/analytics.js` 冒頭の定数で管理しています（同一オリジン相対パス `/events`・`/go/`。ローカルは `npm run dev`、ステージング/本番は Cloudflare Pages 上で提供）。

## 公開構成（稼働中）

- 本番URL：**https://nambu-moguri.com/**（発表資料は https://nambu-moguri.com/pitch/ ）
- ホスティング：Cloudflare Pages（静的配信 + Pages Functions で計測を同居）
- 保存先：Cloudflare D1（SQLiteベース。KPIをSQLで算出）
- プレビューは `npm run deploy:staging`、本番は `npm run deploy:production` でビルド後に配信します
- 会場利用はスマートフォンのモバイル通信を前提とする

## チーム機能を配備する順序

Workerを先に、Pagesを後に配備します。チームWorkerは独自の公開URLを持ちません。本番とプレビューで名前空間を分離しています。

```sh
# プレビュー
npx wrangler deploy --config team/wrangler.toml --env preview
npm run deploy:staging

# 本番
npx wrangler deploy --config team/wrangler.toml --env ""
npm run deploy:production
```

ローカルでは事前に `npm run build` を実行します。別々のターミナルで `npx wrangler dev --local --config team/wrangler.toml --env preview --port 8791 --inspector-port 9431` と `npx wrangler pages dev --port 8792 --inspector-port 9432 --do ROOMS=QuestRoom@nambu-quest-teams-preview` を実行し、http://127.0.0.1:8792/#camp を使います。静的サーバーだけではQRチームは利用できません。

## Cloudflare セットアップ（Pages + D1）

リポジトリ構成：

| パス | 役割 |
|---|---|
| `prototype/` | Pages の静的配信ルート（`pages_build_output_dir`） |
| `functions/` | Pages Functions（`POST /events`・`GET /go/:destinationId`） |
| `db/schema.sql` | D1 テーブル定義（`event_id` UNIQUE） |
| `wrangler.toml` | プロジェクト名・D1バインディング |

### 初回セットアップ

```bash
npm ci
npm run build
npx wrangler login

# D1 作成（出力の database_id を wrangler.toml に記入）
npx wrangler d1 create nambu-quest-events

# スキーマ適用（リモート）
npm run db:migrate:remote

# Pages プロジェクト作成（未作成時）
npx wrangler pages project create nambu-quest

# ステージング相当でデプロイ（*.pages.dev）
npm run deploy:staging
```

ダッシュボードで Pages プロジェクトに D1 バインディング `DB` → `nambu-quest-events` を紐づける（production / preview 両方）。

### ローカルでの一体起動

```bash
npm run db:migrate:local
npm run dev
# → http://127.0.0.1:8788/ （ポートは Wrangler の表示に従う）
```

計測の送信先は同一オリジンの `/events`・`/go/` です。`python3 -m http.server` だけでは Functions が動かないため、計測確認は `npm run dev` か Pages 上で行ってください。

### 冪等性の確認（同一 event_id × 3）

```bash
EID=$(uuidgen | tr '[:upper:]' '[:lower:]')
# ステージングURLに合わせてホストを差し替え
for i in 1 2 3; do
  curl -s -o /dev/null -w "%{http_code} " -X POST "https://<project>.pages.dev/events" \
    -H 'Content-Type: application/json' \
    -d "{\"event\":\"game_completed\",\"event_id\":\"$EID\",\"schema_version\":\"2\",\"environment\":\"staging\",\"session_id\":\"idempotency-test\",\"client_ts\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}"
done
echo
npx wrangler d1 execute nambu-quest-events --remote \
  --command "SELECT COUNT(*) AS n FROM events WHERE event_id='$EID';"
# 期待値: n = 1
```

## 旧実装

| 内容 | 場所 |
|---|---|
| Unity版（自由移動・旧設計） | ブランチ `archive/t2-free-movement` |
| Unity版（新ループ移植） | ブランチ `archive/unity-prep-loop` |
| FastAPI backend・旧docs | `main` の履歴（削除コミット `c552fb3` の直前）|

設計変更の経緯は [`docs/design-change-log.md`](docs/design-change-log.md) を参照してください。

## 注意事項

- 初代版の装備工程の名称・順番、装備解除を手伝う人数など、ゲーム内の文化的な記述は**暫定**です。種市高校への確認前に確定させないでください（文言は `game-config.json` に分離済みで、監修後の差し替えが容易です）
- 招待券・クーポンは演出とリンク誘導の検証用です。実物特典としての配布条件は未確定で、リンク先運営者への掲載連絡も未実施です
- 帰還演出の動画は生成AI（Kling）で作成した仮素材です
