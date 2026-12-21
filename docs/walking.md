# 洋野町の道路ルート

合宿の地図で、宿戸のヒロノットと種市の3地点の距離感をつかむための下見機能です。道路線に沿った距離を、地図を開いている端末で計算します。現地での歩行、通行許可、歩道の連続性、迂回路の安全性は未確認です。リアルタイムの通行止めや災害状況も反映しません。現地の道路標識、管理者の指示、[町の防災マップ](https://www.town.hirono.iwate.jp/bosaimap/)を優先してください。所要時間の見積もりや避難誘導には使えません。

## 道路データの出典と再配布

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)。抽出・加工した[道路データベース](../prototype/data/hirono-roads.mjs)を [Open Data Commons Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/)（ODbL 1.0）で提供します。[公開サイトからも同じデータを取得](https://nambu-moguri.com/data/hirono-roads.mjs)できます。再利用の際は[帰属表示の指針](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines)とライセンスを確認してください。背景に表示する[国土地理院の地理院タイル](https://maps.gsi.go.jp/development/ichiran.html)は別データです。タイルから道路を抽出していません。

- 対象は北緯40.358〜40.420度、東経141.700〜141.759度。2026年12月21日19時03分（日本時間）時点の OSM を Overpass API で取得しました。
- 収録した交差点と形状点は3,045点、道路の連なりは411本、隣り合う点を結ぶ区間は3,099本です。利用者の測位データ、OSM 編集者の名前、変更履歴を含みません。
- ファイルは JavaScript モジュールです。bounds は南・西・北・東、vertices は緯度・経度の配列、roads の各行は道路種別と通過順の頂点番号です。頂点番号はこのファイル内でのみ有効です。

## 取得と再生成

リポジトリのルートから次のコマンドを実行します。配信時には生成済みのファイルを使います。通常のビルド、アプリ起動、経路計算で Overpass にアクセスすることはありません。

```sh
curl -fsSL --compressed --max-time 55 -G \
  -A 'NambuMoguri-route-build/1.0 (+https://nambu-moguri.com/)' \
  --data-urlencode 'data=[out:json][timeout:40][date:"2026-12-21T10:03:00Z"];way["highway"](40.358,141.700,40.420,141.759);(._;>;);out body qt;' \
  'https://overpass-api.de/api/interpreter' -o ../hirono-dated.json
node scripts/build-walking.mjs ../hirono-dated.json
shasum -a 256 prototype/data/hirono-roads.mjs
node --test tests/walking.test.mjs
npm run build
```

同じ抽出日時で生成したモジュールの SHA-256 は `25804c46dd3d22a57d3221fffc4f9a6b61eb5907fa8b46701a8b495a7ed1bcc2` です。更新するときは日時を変え、件数とハッシュを再確認し、各経路の変更箇所を地図と照合してください。入力を別名で保存する場合は、取得と生成の両方で同じパスを指定します。

## 抽出と探索の仕組み

1. [抽出スクリプト](../scripts/build-walking.mjs)は OSM の歩道・歩行者用道路、生活道路、一般道（unclassified、tertiary、secondary）を対象とします。高速道路、国道45号のバイパス、駐車場内の通路、私道と明示された区間、歩行禁止、アクセス条件付き、階段、トンネル、工事中などの区間を候補から外します。ゲートや欠損ノード、対象範囲の外側で線を切り、前後をつなぎ直しません。
2. [経路計算](../prototype/js/walking.mjs)では OSM 上で同じノードを共有する道だけを接続します。起終点は各100 m以内の道路区間に投影し、距離差5 m以内なら歩道・歩行者用道路を優先します。範囲外、投影先が遠い場合、道がつながっていない場合は `null` を返します。
3. ダイクストラ法で、歩道などを優先する経路を選びます。探索時の距離の重みは歩道・歩行者用道路1、living_street 1.05、residential 1.1、unclassified 1.15、tertiary 1.25、secondary 1.5です。安全度の測定値ではありません。
4. `routeFrom([緯度, 経度], 地点番号)` の結果は道路上の点列 `points`、点列の区間距離の合計 `metres`、起点・終点の道路からの隔たり `startGap` と `endGap` です。距離の単位は m で、[球面上の距離](../prototype/js/geo.mjs)を重みなしで合計します。両端の空白部分に通れる道があるかは不明なので、線も距離も足しません。道路上の起終点が一致する場合は点が1個で距離は0 mです。

| 番号 | 地点 | 代表点から道路までの概算 |
| --- | --- | ---: |
| 0 | 種市駅南側 | 8 m |
| 1 | ひろの水産会館ウニーク | 21 m |
| 2 | 種市海浜公園 | 33 m |
| 3 | ヒロノット | 91 m |

ヒロノット付近から種市駅付近までは収録道路で約6.85 kmあります。徒歩を前提とせず、JR八戸線などの移動手段も検討してください。座標は施設付近の目安で、建物の入口の実測値ではありません。

経路計算と到着判定は端末内で行います。現在地の単発確認や到着の自動検知だけでは座標を共有しません。QRチームでは座標の共有がオフでも、到着地点の現地印と挑戦中の地点が承認済みの仲間に見えます。チームで本人が位置共有をオンにしたときに限り、精度条件を満たす最新の緯度・経度を小数第4位に丸めてサーバーに送り、同じチームの承認済みメンバーに表示します。経路や移動履歴は共有しません。停止・非表示・画面移動・退出・除外・切断で位置を破棄し、通信が届かない場合も最終更新から最長60秒で非表示になります。再開には本人の操作が必要です。詳しくは[チーム共有の認可ルール](authorization.md)を参照してください。
