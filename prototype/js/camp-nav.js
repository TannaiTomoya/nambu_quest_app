import L from 'leaflet';
import { sites, radius, maxAccuracy, metres } from './geo.mjs';
import { routeFrom } from './walking.mjs';
import { arrivalTrigger, locationSession } from './arrival.mjs';

const names=['種市駅前','ウニーク','種市海浜公園','ヒロノット'];
const places=['種市駅','ひろの水産会館ウニーク','種市海浜公園','ヒロノット 洋野町にぎわい創造交流施設'];
const attr='target="_blank" rel="noopener noreferrer"';
const osm=`<a href="https://www.openstreetmap.org/copyright" ${attr}>© OpenStreetMap contributors</a>`;
const dist=m=>m>=1000?(m/1000).toFixed(2)+' km':Math.round(m)+' m';
const link=(url,title)=>`<a href="${url}" ${attr}>${title} ↗</a>`;
const stamps=['1','2','3','発'];
export function mountNavigator(host,{target,onChoose,onArrive}){
  let selected=target, fix, paths, watching=false, expiry, disposed=false;
  const $=q=>host.querySelector(q);
  host.innerHTML=`
    <div class="cn-bar"><strong>ルートマップ</strong><span class="cn-signal">下見モード</span></div>
    <div class="cn-layout">
      <div class="cn-stage">
        <div class="cn-map" role="region" aria-label="ヒロノットと種市の経路地図"></div>
        <div class="cn-frames"><button data-frame="all">全域</button><button data-frame="town">種市</button><button data-frame="hub">宿戸</button></div>
        <span class="cn-error" role="status" hidden>背景地図を読み込めません。距離は一覧で確認できます。</span>
      </div>
      <div class="cn-controls">
        <div class="cn-buttons">
          <button class="cn-once">現在地を確認</button>
          <button class="cn-auto" aria-pressed="false">到着を自動検知</button>
        </div>
        <p class="cn-status" role="status">測位は任意。自動検知中はこの画面を開いている間だけ現在地を更新し、到着すると案内役が登場します。</p>
        <div class="cn-table"><p><span>行き先を選ぶ</span><span>直線</span><span>道路沿い</span></p>
          ${names.map((name,i)=>`<button class="cn-stop" data-stop="${i}"><span><i>${stamps[i]}</i>${name}</span><span></span><span></span></button>`).join('')}
        </div>
        <div class="cn-summary"></div>
        <div class="cn-links"><button class="cn-open">ミッションへ ↓</button><a class="cn-ext" ${attr}>Google マップで経路 ↗</a></div>
      </div>
    </div>
    <p class="cn-caution">道路の線は下見用です。歩道・通行可否は現地で確認し、海辺・車道・駐車場には入らないでください。操作は安全な場所で立ち止まってから。宿戸と種市の間はJR八戸線も検討してください。</p>
    <details class="cn-notes"><summary>交通・避難先・測位とルートについて</summary>
      <p>JR八戸線　${link('https://timetables.jreast.co.jp/timetable/list0840.html','宿戸発（鮫・八戸方面）')}　${link('https://timetables.jreast.co.jp/timetable/list0970.html','種市発（久慈方面）')}</p>
      <p>強い揺れや長い揺れを感じたら、警報を待たずに海を離れて高台へ。津波警報・注意報の解除まで海に近づかないでください。この経路は避難には使えません。${link('https://www.town.hirono.iwate.jp/doc/2024040200020/','町の津波避難計画')}</p>
      <p>直線は地点の代表点まで、道路沿いは近くの道路どうしの概算です。ピンは施設の入口を示しません。道の途中の通行止め、歩道の有無、私有地、工事等をすべて把握できません。通れないときは引き返し、資料で参加できます。</p>
      <p>位置情報の取得はボタンを押したときだけです。自動検知は停止・画面移動・非表示で終了します。測位誤差が${maxAccuracy} m以内で、誤差と直線の合計が${radius} m以内なら到着です。緯度経度は保存・送信せず、現地印はこのブラウザに残ります。地図の画像は表示範囲に応じて国土地理院から読み込みます。外部のGoogle マップには目的地だけを渡します。</p>
      <p>経路 ${osm}（${link('https://opendatacommons.org/licenses/odbl/1-0/','ODbL 1.0')}）　${link('data/hirono-roads.mjs','加工データ')}　${link('https://maps.gsi.go.jp/development/ichiran.html','地理院タイル')}</p>
    </details>`;
  const map=L.map($('.cn-map'),{minZoom:11,maxZoom:18,zoomSnap:0.25,scrollWheelZoom:false,zoomControl:false,attributionControl:false});
  L.control.attribution({prefix:false}).addTo(map).addAttribution(osm);
  L.control.zoom({zoomInTitle:'拡大',zoomOutTitle:'縮小'}).addTo(map);
  L.control.scale({imperial:false,position:'topleft',maxWidth:76}).addTo(map);
  const tiles=L.tileLayer('https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png',{
    attribution:`<a href="https://maps.gsi.go.jp/development/ichiran.html" ${attr}>国土地理院</a>`,
    referrerPolicy:'no-referrer',maxZoom:18
  });
  tiles.on('tileerror',()=>{ $('.cn-error').hidden=false; });
  tiles.on('loading',()=>{ $('.cn-error').hidden=true; });
  // Only fixed public areas or manual pan/zoom determine which tiles are requested.
  let frame='all';
  function frameTo(name){
    frame=name;
    const bounds={all:[[40.359,141.700],[40.419,141.760]],town:[[40.402,141.713],[40.411,141.722]],hub:[[40.3655,141.742],[40.3707,141.751]]};
    map.fitBounds(bounds[name],{paddingTopLeft:[34,34],paddingBottomRight:[24,46],animate:false});
  }
  frameTo('all'); tiles.addTo(map);
  for(const b of host.querySelectorAll('[data-frame]')) b.onclick=()=>frameTo(b.dataset.frame);
  const observer=new ResizeObserver(()=>{map.invalidateSize({pan:false});frameTo(frame);});
  observer.observe($('.cn-map'));
  const herePane=map.createPane('currentLocation');
  herePane.style.zIndex='625';herePane.style.pointerEvents='none';
  const lines=L.layerGroup().addTo(map);
  const pin=sites.map((pos,i)=>{
    const m=L.marker(pos,{title:names[i],icon:L.divIcon({className:'cn-pin cn-pin-'+i,iconSize:[27,27],iconAnchor:[13,14],html:`<b>${stamps[i]}</b>`})}).addTo(map);
    m.on('click',()=>select(i,true));
    m.getElement().setAttribute('aria-label',names[i]);
    m.getElement().onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(i,true);}};
    $('[data-stop="'+i+'"]').onclick=()=>select(i,true);
    return m;
  });
  const separate=()=>$('.cn-map').classList.toggle('cn-wide',map.getZoom()<14);
  separate();map.on('zoomend',separate);
  function select(i,notify=false){
    selected=i;
    if(notify && !map.getBounds().contains(sites[i])) frameTo('all');
    render();
    if(notify) onChoose(i,false);
  }
  $('.cn-open').onclick=()=>onChoose(selected,true);
  function render(){
    const demo=!fix, start=demo?sites[3]:fix.point;
    const distances=demo?sites.map(loc=>metres(sites[3],loc)):fix.distances;
    if(!paths) paths=names.map((_,i)=>start && distances[i]<12000 ? routeFrom(start,i):null);
    const path=paths[selected], destination=names[selected];
    lines.clearLayers();
    names.forEach((_,i)=>{
      const active=selected===i, row=$('[data-stop="'+i+'"]');
      row.setAttribute('aria-pressed',active);
      row.children[1].textContent=dist(distances[i]);
      row.children[2].textContent=demo&&i===3?'出発地':paths[i]?dist(paths[i].metres):'—';
      pin[i].getElement().classList.toggle('active',active);
      pin[i].setZIndexOffset(active?500:0);
    });
    if(path?.points.length>1){
      for(const [weight,color] of [[8,'#fff'],[5,'#085b9f']]){
        L.polyline(path.points,{weight,color,interactive:false,className:'cn-line',opacity:.97}).addTo(lines);
      }
      for(const pos of [path.points[0],path.points.at(-1)]){
        L.circleMarker(pos,{radius:4,color:'#07558e',fillColor:'#fff',fillOpacity:1,interactive:false}).addTo(lines);
      }
    }
    if(fix?.point && Math.min(...distances)<12000){
      L.circle(start,{color:'#186fe9',weight:1,radius:fix.accuracy,interactive:false}).addTo(lines);
      L.circleMarker(start,{radius:7,color:'white',weight:3,fillColor:'#066bfa',fillOpacity:1,pane:'currentLocation',interactive:false,className:'cn-here'}).addTo(lines);
    }
    const origin=demo?'下見・ヒロノット':watching?'現在地':'測位地点';
    const near=fix?.arrived && fix.closest===selected;
    const summary=demo&&selected===3?'ここが旅の出発地。次の地点を選ぼう。':
      near?'到着範囲内です。これ以上近づく必要はありません。':
      !start?'誤差が大きいため、直線距離だけを表示しています。':
      path?`青線は道路区間の約${dist(path.metres)}。起点から道路まで約${dist(path.startGap)}、道路から目的地まで約${dist(path.endGap)}は含みません。`:
      '近くに接続できる道路がないか、収録範囲外です。外部地図も利用できます。';
    $('.cn-summary').innerHTML=`<strong>${origin} → ${destination}</strong><p>${summary}</p>`;
    $('.cn-ext').href=`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent('岩手県洋野町 '+places[selected])}`;
  }
  const auto=$('.cn-auto'), once=$('.cn-once'), signal=$('.cn-signal'), status=$('.cn-status');
  const trigger=arrivalTrigger();
  function reset(){
    clearTimeout(expiry);fix=null;paths=null;signal.textContent='下見モード';render();
  }
  const tracker=locationSession({
    geo:navigator.geolocation,visible:()=>!disposed && !document.hidden && host.isConnected,
    onStart(continuous){
      watching=continuous;
      once.disabled=true;
      if(continuous){auto.textContent='検知を停止'; auto.setAttribute('aria-pressed','true');}
      signal.textContent='測位中…'; status.textContent='安全な場所でお待ちください。';
    },
    onEnd(){
      watching=false;auto.textContent='到着を自動検知';auto.setAttribute('aria-pressed','false');
      once.disabled=false;once.textContent='現在地を確認';
    },
    onReading(reading){
      clearTimeout(expiry);
      fix=reading;paths=null;
      signal.textContent=watching?'自動検知中':'1回の測位結果';
      const arrived=trigger(fix);
      status.textContent=`推定誤差 約${Math.ceil(fix.accuracy)} m　${!fix.point?'精度不足のため到着判定は保留です。':fix.arrived?names[fix.closest]+'に到着！':names[fix.closest]+'まで直線で約'+dist(fix.distances[fix.closest])+'。'}${watching?' 画面を閉じると停止します。':''}`;
      render();
      if(watching) expiry=setTimeout(()=>{
        reset();
        signal.textContent='測位を待機中';
        status.textContent='測位結果が古くなったため、次の位置更新を待っています。';
      },60000);
      else expiry=setTimeout(()=>{reset();status.textContent='測位結果を消去しました。必要なときにもう一度確認できます。';},180000);
      if(arrived!==-1) onArrive(arrived);
    },
    onPause(){
      reset();signal.textContent='測位を待機中';status.textContent='一時的に位置が不明です。現在地を消去し、次の測位を待っています。';
    },
    onFailure(code){
      reset();
      status.textContent=({1:'位置情報が許可されていません。',3:'測位の時間を超えました。'}[code]||'位置を確認できません。')+' 下見と資料での参加を利用できます。';
    }
  });
  function suspend(){
    if(!fix && !watching && !once.disabled) return;
    tracker.stop();reset();
    status.textContent='測位を停止し、現在地を消去しました。再開するときはボタンを押してください。';
  }
  function start(continuous){
    reset(); tracker.start(continuous);
  }
  once.onclick=()=>start(false);
  auto.onclick=()=>watching?suspend():start(true);
  const hide=()=>{if(document.hidden) suspend();};
  document.addEventListener('visibilitychange',hide);
  window.addEventListener('pagehide',suspend);
  render();
  return {select,dispose(){
    disposed=true;tracker.stop();clearTimeout(expiry);
    document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',suspend);
    fix=null;paths=null;lines.clearLayers();
    observer.disconnect();map.remove();host.replaceChildren();
  }};
}
