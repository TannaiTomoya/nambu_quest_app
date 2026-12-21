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
export function mountNavigator(host,{target,onChoose,onArrive,onShareFix,onShareEnd}){
  let selected=target, fix, paths, watching=false, expiry, disposed=false;
  let sharing=false, requestingShare=false;
  const visible=()=>!disposed && !document.hidden && host.isConnected;
  const $=q=>host.querySelector(q);
  host.innerHTML=`
    <div class="cn-bar"><strong>ルートマップ</strong><div class="cn-signals">
      <span class="cn-signal">下見モード</span>
      <span class="cn-share-state" role="status" hidden></span>
    </div></div>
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
        <p class="cn-status" role="status">到着で案内役が登場します。ここでの測位では座標を送りません。</p>
        <p class="cn-status-note">QRチームでは座標の共有がオフでも、現地印と挑戦中の地点が仲間に見えます。</p>
        <div class="cn-table"><p><span>行き先を選ぶ</span><span>直線</span><span>道路沿い</span></p>
          ${names.map((name,i)=>`<button class="cn-stop" data-stop="${i}"><span><i>${stamps[i]}</i>${name}</span><span></span><span></span></button>`).join('')}
        </div>
        <div class="cn-summary"></div>
        <div class="cn-links"><button class="cn-open">ミッションへ ↓</button><a class="cn-ext" ${attr}>Google マップで経路 ↗</a></div>
      </div>
    </div>
    <p class="cn-peer-key" hidden></p>
    <p class="cn-caution">道路の線は下見用です。歩道・通行可否は現地で確認し、海辺・車道・駐車場には入らないでください。操作は安全な場所で立ち止まってから。宿戸と種市の間はJR八戸線も検討してください。</p>
    <details class="cn-notes"><summary>交通・避難先・測位とルートについて</summary>
      <p>JR八戸線　${link('https://timetables.jreast.co.jp/timetable/list0840.html','宿戸発（鮫・八戸方面）')}　${link('https://timetables.jreast.co.jp/timetable/list0970.html','種市発（久慈方面）')}</p>
      <p>強い揺れや長い揺れを感じたら、警報を待たずに海を離れて高台へ。津波警報・注意報の解除まで海に近づかないでください。この経路は避難には使えません。${link('https://www.town.hirono.iwate.jp/doc/2024040200020/','町の津波避難計画')}</p>
      <p>直線は地点の代表点まで、道路沿いは近くの道路どうしの概算です。ピンは施設の入口を示しません。道の途中の通行止め、歩道の有無、私有地、工事等をすべて把握できません。通れないときは引き返し、資料で参加できます。</p>
      <p>測位は任意です。推定誤差が${maxAccuracy} m以内で、誤差と直線距離の合計が${radius} m以内なら到着です。現地印はこのブラウザに残ります。経路と到着の判定は端末内で行います。地図の画像は表示範囲に応じて国土地理院から読み込み、Google マップには目的地だけを渡します。</p>
      <p>チームで自分が位置共有をオンにしたときだけ、緯度・経度を小数第4位に丸めてサーバーに送り、承認済みの仲間に最新の位置を表示します。移動履歴は残しません。自動検知の停止や画面移動・非表示で共有も止まります。通信が途切れた場合も最終更新から最長60秒で位置が消えます。再開には自分の操作が必要です。</p>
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
  const peerPane=map.createPane('teamLocations');
  peerPane.style.zIndex='620';peerPane.style.pointerEvents='none';
  const peerLayer=L.layerGroup().addTo(map);
  const peerKey=$('.cn-peer-key');
  let peers=[], peerExpiry;
  function drawPeers(){
    peerLayer.clearLayers();
    // Only read the current projection. Team coordinates never change the viewport.
    const groups=[];
    for(const peer of peers){
      L.circleMarker(peer.position,{pane:'teamLocations',radius:10,weight:3,color:'#8b2789',
        fillColor:'#ffabe3',fillOpacity:0.95,interactive:false}).addTo(peerLayer);
      const point=map.latLngToContainerPoint(peer.position);
      const group=groups.find(g=>Math.abs(g.point.x-point.x)<85 && Math.abs(g.point.y-point.y)<28);
      if(group) group.names.push(peer.name);
      else groups.push({point,position:peer.position,names:[peer.name]});
    }
    for(const group of groups){
      const label=document.createElement('span');
      label.textContent=group.names.length>2?group.names[0]+' ほか'+(group.names.length-1)+'人':group.names.join('・');
      if(group.point.y<50) label.classList.add('below');
      const offset=Math.max(68-group.point.x,Math.min(0,map.getSize().x-68-group.point.x));
      label.style.left=(7+offset)+'px';
      L.marker(group.position,{
        pane:'teamLocations',interactive:false,keyboard:false,autoPanOnFocus:false,
        icon:L.divIcon({className:'cn-peer',iconSize:[14,14],iconAnchor:[7,7],html:label})
      }).addTo(peerLayer);
    }
  }
  map.on('moveend',drawPeers);
  function refreshPeers(){
    clearTimeout(peerExpiry);
    const now=Date.now();
    peers=peers.filter(peer=>peer.until>now);
    peerKey.hidden=!peers.length;
    peerKey.textContent=peers.length?'位置を共有中の仲間　'+peers.map(p=>p.name).join('・'):'';
    drawPeers();
    if(peers.length){
      const next=Math.min(...peers.map(peer=>peer.until));
      peerExpiry=setTimeout(refreshPeers,next-now);
    }
  }
  function setPeers(list){
    if(disposed) return;
    peers=[];
    if(visible() && Array.isArray(list)){
      const deadline=Date.now()+60000;
      for(const member of list){
        const {lat,lng,until=deadline}=member?.location||{};
        if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180) continue;
        if(member.online===false||!Number.isFinite(until)||typeof member.name!=='string'||!member.name.trim()) continue;
        peers.push({name:member.name,position:[lat,lng],until:Math.min(deadline,until)});
      }
    }
    refreshPeers();
  }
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
  const shareState=$('.cn-share-state');
  function shareReading(point){
    if(!sharing || !watching || !visible()) return;
    shareState.textContent=point?'チームに位置共有中':'位置共有オン・測位待ち';
    const rounded=point?{lat:Number(point[0].toFixed(4)),lng:Number(point[1].toFixed(4))}:null;
    try { onShareFix(rounded); }
    catch { suspend(); }
  }
  const trigger=arrivalTrigger();
  function reset(){
    clearTimeout(expiry);fix=null;paths=null;signal.textContent='下見モード';render();
  }
  const tracker=locationSession({
    geo:navigator.geolocation,visible,
    onStart(continuous){
      watching=continuous;
      sharing=continuous && requestingShare;
      if(sharing){
        shareState.hidden=false;
        shareState.textContent='位置共有オン・測位待ち';
      }
      once.disabled=true;
      if(continuous){auto.textContent=sharing?'検知と共有を停止':'検知を停止'; auto.setAttribute('aria-pressed','true');}
      signal.textContent='測位中…'; status.textContent='安全な場所でお待ちください。';
    },
    onEnd(){
      watching=false;auto.textContent='到着を自動検知';auto.setAttribute('aria-pressed','false');
      once.disabled=false;once.textContent='現在地を確認';
      if(sharing){
        // Clear first so a parent reflecting this change via setSharing(false) is a no-op.
        sharing=false;
        shareState.hidden=true;
        shareState.textContent='';
        onShareEnd?.();
      }
    },
    onReading(reading){
      clearTimeout(expiry);
      fix=reading;paths=null;
      signal.textContent=watching?(sharing?'自動検知中':'自動検知中・座標非共有'):'1回の測位結果';
      const arrived=trigger(fix);
      status.textContent=`推定誤差 約${Math.ceil(fix.accuracy)} m　${!fix.point?'精度不足のため到着判定は保留です。':fix.arrived?names[fix.closest]+'に到着！':names[fix.closest]+'まで直線で約'+dist(fix.distances[fix.closest])+'。'}${watching?' 画面を閉じると停止します。':''}`;
      render();
      if(watching) expiry=setTimeout(()=>{
        reset();
        signal.textContent='測位を待機中';
        status.textContent='測位結果が古くなったため、次の位置更新を待っています。';
        shareReading(null);
      },60000);
      else expiry=setTimeout(()=>{reset();status.textContent='測位結果を消去しました。必要なときにもう一度確認できます。';},180000);
      shareReading(fix.point);
      if(arrived!==-1 && visible()) onArrive(arrived);
    },
    onPause(){
      reset();signal.textContent='測位を待機中';status.textContent='一時的に位置が不明です。現在地を消去し、次の測位を待っています。';
      shareReading(null);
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
  function start(continuous,withSharing=false){
    if(!visible()) return;
    reset();
    // locationSession ends the previous request before onStart, even on first use.
    requestingShare=withSharing;
    try { tracker.start(continuous); }
    finally { requestingShare=false; }
  }
  function setSharing(enabled){
    if(disposed) return false;
    if(enabled===true){
      // Start a fresh watch. Never reuse a local or one-shot position from before opt-in.
      if(!sharing && typeof onShareFix==='function') start(true,true);
    }else if(sharing) suspend();
    return sharing;
  }
  once.onclick=()=>start(false);
  auto.onclick=()=>watching?suspend():start(true);
  const leave=()=>{setPeers([]);suspend();};
  const hide=()=>{if(document.hidden) leave();};
  document.addEventListener('visibilitychange',hide);
  window.addEventListener('pagehide',leave);
  render();
  return {select,setPeers,setSharing,dispose(){
    if(disposed) return;
    disposed=true;tracker.stop();clearTimeout(expiry);clearTimeout(peerExpiry);
    document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',leave);
    map.off('moveend',drawPeers);
    fix=null;paths=null;peers=[];lines.clearLayers();peerLayer.clearLayers();
    observer.disconnect();map.remove();host.replaceChildren();
  }};
}
