import L from 'leaflet';
import { sites, measure, radius, maxAccuracy } from './geo.mjs';

const places = [
  {
    name: '種市駅 南側', title: '列車でつながる港町',
    detail: '1924年に開業した種市駅。町の年表を開いて、種市から久慈まで鉄道がつながった年を探そう。',
    href: 'https://portal.town.hirono.iwate.jp/info/info-9363/', link: '駅の歩みを見る',
  },
  {
    name: 'ひろの水産会館ウニーク', title: '建物の形に注目',
    detail: '地元の水産物や南部ダイバーにちなんだ品が並ぶ会館。町のページで、建物が何をかたどっているか確かめよう。',
    href: 'https://www.town.hirono.iwate.jp/doc/2015070700031/', link: '施設と開館時間を見る',
  },
  {
    name: '種市海浜公園', title: '海が残した手がかり',
    detail: '公園の周辺には、昔の海の姿を伝える化石の産地がある。町の紹介文から、何の化石か読み取ろう。',
    href: 'https://www.town.hirono.iwate.jp/doc/2022041400012/', link: '公園の紹介を見る',
  },
  {
    name: 'ヒロノット（宿戸）', title: '校舎から、町の交流拠点へ',
    detail: '洋野町スパルタキャンプの会場。旧宿戸中学校を活用した洋野町にぎわい創造交流施設です。種市駅周辺の3地点とは別のエリアで、最寄りはJR八戸線の宿戸駅です。',
    href: 'https://hirono-nigiwai.com/shisetsu#access', link: '施設の紹介とアクセス',
  },
];

const external = 'target="_blank" rel="noopener noreferrer"';
const formatMetres = m => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toLocaleString('ja-JP', { maximumFractionDigits: 1 }) + ' km';

export function mountField(host, { onStamp, stamps = 0, onQuiz, initial = 0 }) {
  host.innerHTML = `
    <div class="field-guide">
      <div class="field-grid">
        <div class="field-chart">
          <div class="field-map" role="region" aria-label="種市周辺の地図"></div>
          <button type="button" class="field-fit">宿戸の地図へ</button>
          <span class="field-error" role="status" hidden>地図を読み込めません。一覧からも遊べます。</span>
        </div>
        <section class="field-atlas" aria-label="まち歩きの地点">
          <div class="field-head"><span>地点を選ぶ</span><span class="field-count"></span></div>
          <div class="field-list">
            ${places.map((p, i) => `
              <button type="button" class="field-site">
                <span aria-hidden="true" class="field-ordinal">${i + 1}</span>
                <span>${p.name}</span><span class="field-range"></span>
              </button>`).join('')}
          </div>
          <div class="field-brief" aria-live="polite"></div>
          <button type="button" class="field-quiz">この地点のクイズに挑戦 <span aria-hidden="true">→</span></button>
          <p class="field-remote">どこからでも位置情報なしで遊べます。</p>
        </section>
      </div>
      <section class="field-visit" aria-label="現地スタンプ">
        <div class="field-safety">
          <strong>安全な場所で立ち止まって操作してください。</strong>
          海辺や車道、駐車場、立入禁止区域には入らず、現地の案内に従ってください。強い揺れや長い揺れを感じたとき、津波警報・注意報が出たときは、すぐに海から離れて高台へ避難してください。
          <span><a href="https://www.town.hirono.iwate.jp/bosaimap/" ${external}>洋野町防災マップ ↗</a>
          <a href="https://www.jma.go.jp/jma/kishou/know/jishin/tsunami_bosai/index.html" ${external}>気象庁の案内 ↗</a></span>
        </div>
        <div class="field-local">
          <p>現地では、測位の誤差を含めて地点から${radius} m以内でスタンプを獲得。座標は端末内でのみ使い、ゲームから送信・保存しません。スタンプの有無はこのブラウザに残り、共用者にも見えます。</p>
          <button type="button" class="field-locate">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M12 0v5m0 14v5M0 12h5m14 0h5"/></svg>
            <span>現在地を1回だけ確認</span>
          </button>
          <div class="field-status" role="status" aria-atomic="true"></div>
        </div>
      </section>
      <details class="field-notes">
        <summary>地図の出典とスタンプの判定方法</summary>
        <p>地点1〜3は<a href="https://m-tc.org/wp-content/uploads/2023/08/%E3%80%90%E6%9C%80%E7%B5%82%E7%89%88%E3%80%91FAQ.pdf#page=57" ${external}>みちのく潮風トレイルQ&amp;A集（PDF 57ページ）</a>にある駐車場の代表点です。地点4は<a href="https://hirono-nigiwai.com/shisetsu#access" ${external}>施設の案内</a>と<a href="https://maps.gsi.go.jp/#18/40.36791/141.74757/" ${external}>地理院地図・空中写真</a>を照合した建物付近の概略位置です。施設周辺の目安としてお使いください。経路案内や避難誘導には使えません。地図は<a href="https://maps.gsi.go.jp/development/ichiran.html" ${external}>国土地理院</a>から表示範囲に応じて読み込みます。</p>
        <p>測位時点の推定誤差が${maxAccuracy} m以下で、直線距離と推定誤差の合計が${radius} m以内なら、自動で現地スタンプを押します。判定には丸める前の数値を使います。スタンプはゲーム内のお楽しみです。</p>
      </details>
    </div>`;

  const find = selector => host.querySelector(selector);
  const guide = find('.field-guide');
  const rows = [...host.querySelectorAll('.field-site')];
  const status = find('.field-status');
  const locate = find('.field-locate');
  const mapNode = find('.field-map');
  const map = L.map(mapNode, {
    minZoom: 13, maxZoom: 18, maxBounds: L.latLngBounds(sites).pad(3),
    zoomControl: false, scrollWheelZoom: false, zoomSnap: 0.25,
  });
  L.control.zoom({ zoomInTitle: '拡大', zoomOutTitle: '縮小' }).addTo(map);
  L.control.scale({ imperial: false }).addTo(map);
  // Separate the two areas so the three closely spaced northern pins stay legible.
  let selected = initial;
  const fit = () => selected === 3
    ? map.setView(sites[3],16,{animate:false})
    : map.fitBounds(sites.slice(0,3), {padding:[43,50],animate:false});
  fit();
  find('.field-fit').onclick = () => select(selected === 3 ? 0 : 3,true);
  const tiles = L.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png', {
    minZoom: 13, maxZoom: 18, referrerPolicy: 'no-referrer',
    attribution: `<a href="https://maps.gsi.go.jp/development/ichiran.html" ${external}>国土地理院</a>`,
  });
  const tileError = find('.field-error');
  tiles.on('loading', () => { tileError.hidden = true; });
  tiles.on('tileerror', () => { tileError.hidden = false; });
  tiles.addTo(map);
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
    if (mapNode.clientWidth && mapNode.clientHeight) {
      map.invalidateSize({ pan: false });
      fit();
    }
  }) : null;
  observer?.observe(mapNode);


  const pins = sites.map((coords, i) => {
    const marker = L.marker(coords, {
      title: places[i].name,
      icon: L.divIcon({
        className: 'field-pin', iconSize: [42, 46], iconAnchor: [21, 44],
        html: `<span>${i + 1}</span>`,
      }),
    }).addTo(map);
    marker.on('click', () => select(i));
    marker.getElement().addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        select(i);
      }
    });
    rows[i].onclick = () => {
      select(i,true);
    };
    return marker;
  });

  function select(index, reframe=false) {
    selected = index;
    if(reframe) fit();
    find('.field-fit').textContent = index===3 ? '種市駅周辺へ' : '宿戸の地図へ';
    let count = 0;
    rows.forEach((row, i) => {
      const stamped = Boolean(stamps & (1 << i));
      const active = index === i;
      if (stamped) count++;
      const label = places[i].name + (stamped ? '、現地スタンプ獲得済み' : '');
      const pin = pins[i].getElement();
      pin.setAttribute('aria-label', label);
      pin.setAttribute('aria-pressed', active);
      pin.classList.toggle('field-selected', active);
      pin.classList.toggle('field-stamped', stamped);
      pins[i].setZIndexOffset(active ? 500 : 0);
      row.setAttribute('aria-pressed', active);
      row.classList.toggle('field-stamped', stamped);
      row.setAttribute('aria-label', label + ' ' + row.querySelector('.field-range').textContent);
    });
    find('.field-count').textContent = `現地スタンプ　${count} / ${places.length}`;
    const place = places[index];
    find('.field-brief').innerHTML = `
      <h3>${place.title}</h3>
      <p>${place.detail}</p>
      <a href="${place.href}" ${external}>${place.link} ↗</a>`;
  }

  select(initial);
  find('.field-quiz').onclick = () => onQuiz(selected);

  let disposed = false;
  const positionLayer = L.layerGroup().addTo(map);
  const locationPane = map.createPane('fieldLocation');
  locationPane.style.zIndex = '625';
  locationPane.style.pointerEvents = 'none';
  function finish(message) {
    locate.disabled = false;
    locate.querySelector('span').textContent = '現在地を再確認';
    status.textContent = message;
  }

  function success({ coords }) {
    if (disposed) return;
    const result = measure(coords);
    if (!result) return failure();
    const { latitude, longitude, accuracy } = coords;
    const { distances, closest, arrived } = result;
    rows.forEach((row, i) => {
      row.querySelector('.field-range').textContent = formatMetres(distances[i]);
    });
    // 端末の位置で地図をスクロール・拡大せず、表示中の地図に重ねるだけ。
    const point = [latitude, longitude];
    const visible = accuracy <= maxAccuracy && map.getBounds().contains(point);
    if (visible) {
      L.circle(point, { radius: accuracy, color: '#1165ba', weight: 1, fillOpacity: 0.18, interactive: false }).addTo(positionLayer);
      L.circleMarker(point, { pane: 'fieldLocation', radius: 6, color: '#fff', weight: 2, fillColor: '#1766da', fillOpacity: 1, interactive: false }).addTo(positionLayer);
    }
    const distance = formatMetres(distances[closest]);
    let message = `測位時の推定誤差は約${Math.ceil(accuracy)} m。最寄りの${places[closest].name}まで直線で約${distance}。`;
    const bit = 1 << closest;
    const isNew = arrived && !(stamps & bit);
    if (arrived) {
      stamps |= bit;
      message += isNew ? ' 現地スタンプを獲得！' : ' 現地スタンプ獲得済みです。';
    } else {
      message += accuracy > maxAccuracy ? ' 誤差が大きいため判定を保留します。' : ' 判定範囲外です。移動せずクイズで遊べます。';
    }
    if (visible) message += ' 青い点が測位時の位置です。';
    select(arrived && visible ? closest : selected);
    finish(message);
    if (isNew) onStamp(closest);
  }

  function failure(error) {
    if (disposed) return;
    const reason = { 1: '位置情報の利用が許可されていません。', 3: '測位が時間切れになりました。' };
    finish((reason[error?.code] || '現在地を確認できませんでした。') + ' 位置情報なしでもクイズで遊べます。');
  }

  locate.onclick = () => {
    positionLayer.clearLayers();
    rows.forEach(row => { row.querySelector('.field-range').textContent = ''; });
    select(selected);
    locate.disabled = true;
    locate.querySelector('span').textContent = '測位中…';
    status.textContent = '安全な場所で立ち止まってお待ちください。';
    try {
      navigator.geolocation.getCurrentPosition(success, failure, {
        enableHighAccuracy: true, timeout: 12000, maximumAge: 0,
      });
    } catch {
      failure();
    }
  };

  return () => {
    disposed = true;
    observer?.disconnect();
    map.remove();
    guide.remove();
  };
}
