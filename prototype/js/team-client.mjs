import { mountPanel } from './team-panel.mjs';

import { mountReunion } from './reunion-panel.mjs';
const valid=s=>typeof s==='string' && /^[0-9a-f]{32}$/.test(s);
// Store only room addresses. The browser supplies each separate HttpOnly cookie.
export function roomStore(reunion){
  const key=reunion?'nambu.reunion.v1':'nambu.live.v1';
  const storage=()=>reunion?localStorage:sessionStorage;
  let lastRoom,previous=[];
  function storedRooms(){
    try{previous=JSON.parse(storage().getItem(key+'.back')||'[]').filter(valid);}catch{}
    return [...previous];
  }
  function stackRooms(rooms){
    previous=rooms;
    try{storage().setItem(key+'.back',JSON.stringify(rooms));}catch{}
  }
  function remember(room){
    lastRoom=room;
    try{if(room) storage().setItem(key,room);else storage().removeItem(key);}catch{}
  }
  function resume(){
    try{lastRoom=storage().getItem(key);}catch{}
    return valid(lastRoom)?lastRoom:null;
  }
  function select(room){
    const active=resume();
    const others=storedRooms().filter(r=>r!==room && r!==active);
    if(active && active!==room) others.push(active);
    stackRooms(others);
    remember(room);
  }
  function discard(room){
    const active=resume();
    const back=storedRooms().filter(r=>r!==room);
    // Another tab may already have switched teams or processed the same closure.
    if(active===room) remember(back.pop()||null);
    stackRooms(back);
    return resume();
  }
  return {storedRooms,select,discard,resume};
}
export function takeInvite(){
  const match=location.hash.match(/^#(camp|aftercamp)\/join\/([0-9a-f]{32})\/([0-9a-f]{32})$/);
  if(!match) return null;
  // Keep the invitation out of requests, history, analytics and copied results.
  history.replaceState(null,'',location.pathname+'#'+match[1]);
  return {room:match[2],invite:match[3],reunion:match[1]==='aftercamp'};
}

export function startTeam(host,{invitation,getNav=()=>null,onState,onMission,onAfter,notify,reunion=false,onCalendar}){
  const {storedRooms,select,discard,resume}=roomStore(reunion);
  const endpoint=reunion?'/reunion':'/team';
  const route=reunion?'aftercamp':'camp';
  let room=invitation?null:resume(), socket, disposed=false, online=false, busy=false;
  let exiting=false, state=null, mode=invitation?'invite':room?'loading':'idle', sharing=false, error='';
  let retry, deadline, locationExpiry, generation=0, attempts=0, skew=0, sendSkew=0, lastPoint=0;
  const panel=(reunion?mountReunion:mountPanel)(host,{action});
  const visible=()=>!disposed && !document.hidden && host.isConnected;
  const canSend=()=>online && socket?.readyState===WebSocket.OPEN;
  function render(){
    if(disposed) return;
    clearTimeout(locationExpiry);
    const now=Date.now();
    let next=Infinity;
    for(const p of state?.members||[]){
      if(!p.location) continue;
      if(p.location.until<=now) p.location=null;
      else next=Math.min(next,p.location.until);
    }
    if(Number.isFinite(next)) locationExpiry=setTimeout(render,Math.max(0,next-now));
    const url=state?.leader && state.invite?location.origin+'/#'+route+'/join/'+room+'/'+state.invite:'';
    const nav=getNav();
    const peers=online && visible()?state?.members?.filter(p=>p.id!==state.me && p.location) || []:[];
    nav?.setPeers(peers);
    const other=reunion && !![resume(),...storedRooms()].find(r=>r && r!==room);
    panel.update({mode,skew,online,sharing,canShare:!!nav,busy,error,url,state,other});
  }
  function show(packet){
    const now=Date.now();
    // A delayed socket frame must never extend a position's original deadline.
    skew=Math.max(skew,packet.now-now);
    // The receive-time estimate avoids dating a new fix in the future after a slow handshake.
    sendSkew=Math.max(sendSkew,packet.now-now);
    state=packet.state;
    mode=state.status;
    if(state.members){
      for(const p of state.members){
        if(!p.location) continue;
        // Do not extend the life of an old fix on unrelated broadcasts.
        p.location.until=Math.min(p.location.until-skew,now+60000);
        if(!online || p.location.until<=now) p.location=null;
      }
    }
    clearTimeout(deadline);
    // The 180-day lifetime exceeds the signed 32-bit delay supported by browsers.
    function checkExpiry(){
      const left=state.expires-skew-Date.now();
      if(left<=0) ended('チームの有効時間が終了しました。');
      else deadline=setTimeout(checkExpiry,Math.min(left,86400000));
    }
    if(state.expires && state.expires<=now+skew) return ended('チームの有効時間が終了しました。');
    if(state.expires) checkExpiry();
    onState(mode==='member'?state:null);
    render();
  }
  function sendPoint(point){
    if(reunion || !canSend() || mode!=='member') return;
    if(point && (!sharing || !visible())) return;
    const now=Date.now();
    if(point && now-lastPoint<1500) return;
    lastPoint=point?now:0;
    socket.send(JSON.stringify({type:'point',lat:point?.lat??null,lng:point?.lng??null,at:now+sendSkew}));
  }
  function shareEnd(){
    if(sharing) sendPoint(null);
    sharing=false;
    render();
  }
  function disconnect(){
    clearTimeout(retry);generation++;
    getNav()?.setSharing(false);
    if(sharing) shareEnd();
    online=false;
    const ws=socket;socket=null;
    if(ws && ws.readyState<=1) ws.close();
    for(const p of state?.members||[]) p.location=null;
    getNav()?.setPeers([]);
  }
  function ended(message=''){
    if(exiting) message='';
    exiting=false;disconnect();clearTimeout(deadline);
    room=discard(room);
    invitation=null;state=null;busy=false;
    mode=message?'ended':'idle';error=message;
    onState(null);render();
    if(room && !message){mode='loading';render();connect();}
  }
  async function post(type,data={}){
    const res=await fetch(endpoint,{
      method:'POST',cache:'no-store',credentials:'same-origin',redirect:'error',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...data,room:type==='apply'?invitation.room:room,type}),
      signal:AbortSignal.timeout(12000)
    });
    if(!res.ok) throw Object.assign(new Error('team'),{status:res.status});
    return res.json();
  }
  function clearReunion(){
    if(!reunion || !state) return;
    clearTimeout(deadline);
    state=null;mode='loading';onState(null);
  }
  function offline(){
    disconnect();clearReunion();busy=false;
    error=reunion?'再会班に接続し直しています。':'接続を確認中です。位置共有は停止しました。';
    render();
    if(room && visible()) retry=setTimeout(connect,Math.min(15000,1000*2**Math.min(4,attempts++)));
  }
  async function connect(){
    if(!room || !visible()) return;
    if(navigator.onLine===false) return offline();
    disconnect();clearReunion();render();
    const turn=generation;
    try{
      const started=Date.now();
      const packet=await post('status');
      if(disposed || turn!==generation || !visible()) return;
      skew=packet.now-started;
      sendSkew=packet.now-Date.now();
      error='';show(packet);
      const url=new URL(endpoint,location.origin);
      url.protocol=location.protocol==='https:'?'wss:':'ws:';
      url.searchParams.set('room',room);
      const ws=socket=new WebSocket(url);
      ws.onmessage=e=>{
        if(socket!==ws || !visible()) return;
        const data=JSON.parse(e.data);
        if(data.ended){ended('申請またはチームの参加が終了しました。');return;}
        if(!data.state){
          getNav()?.setSharing(false);
          error='位置を共有できませんでした。端末の時刻と位置情報を確認してください。';render();return;
        }
        attempts=0;online=true;
        show(data);
      };
      ws.onclose=e=>{
        if(disposed || ws!==socket) return;
        if(e.code===4001) ended('申請・参加の期限切れ、退出、またはチームの解散で接続が終了しました。');
        else offline();
      };
    }catch(err){
      if(disposed || turn!==generation) return;
      if([401,404].includes(err.status)) ended('参加できるチームが見つかりません。代表の新しいQRから参加してください。');
      else offline();
    }
  }
  async function send(type,data={}){
    if(disposed || !visible()) return false;
    const turn=generation;
    try{
      const reply=await post(type,data);
      if(disposed || turn!==generation) return false;
      if(reply.ended){ended();return true;}
      if(type==='apply' || type==='create'){
        room=reply.room;select(room);invitation=null;error='';mode='loading';
        connect();
      }else if(!online && reply.state) show(reply);
      return true;
    }catch(err){
      if(disposed || turn!==generation) return false;
      if([401,404].includes(err.status)){
        if(type==='apply'){
          error='招待が無効か、期限切れです。代表の最新のQRを読み取ってください。';
        }else if(reunion && err.status===404 && ['vote','finalize','retract','pick','present','reopen','reminder'].includes(type)){
          error='この候補かミッションは終了しました。最新の状態を確認してください。';
          connect();
        }else if(['kick','approve','reject'].includes(type)){
          error='申請またはメンバーが見つかりません。';
        }else{ended('参加期限が切れたか、チームが終了しました。');return false;}
      }else error=({400:'入力を確認してください。ニックネームには絵文字や特殊な記号を使わずお試しください。',403:'この操作は許可されていません。',422:'答えをもう一度確かめよう。'})[err.status]||'送信できませんでした。通信を確認してもう一度お試しください。';
      if(type==='reminder' && [400,503].includes(err.status)) error='通知を登録できません。開始までの時間と端末の対応状況を確認してください。予定ファイルからも通知を設定できます。';
      if(err.status===400 && ['suggest','finalize'].includes(type)) error='再会班の期限内でこれからの日時を選んでください。';
      render();
      if(type==='solve'||type==='stamp'||type==='card') notify(error);
      return false;
    }
  }
  async function action(type,data={}){
    if(type==='useInvite' && reunion && !room && ['idle','new'].includes(mode)){
      // A standalone iPhone app may open separately from the browser that read the QR.
      const match=data.url.match(/^https?:\/\/[^/]+\/#aftercamp\/join\/([a-f0-9]{32})\/([a-f0-9]{32})$/);
      if(!match || !data.url.startsWith(location.origin+'/')){
        error='このサイトの再会班の招待リンクを貼り付けてください。';render();return;
      }
      invitation={room:match[1],invite:match[2],reunion:true};
      error='';mode='invite';render();return;
    }
    if(type==='calendar' && reunion){
      if(!canSend() || !state?.fixed) return notify('再接続してから保存してください。');
      // Revalidate current membership and the round before exporting a schedule.
      const turn=generation,round=state.fixed.id;
      try{
        const packet=await post('status');
        if(visible() && turn===generation && packet.state?.fixed?.id===round && state?.fixed?.id===round)
          return onCalendar(packet.state);
      }catch{}
      notify('確定した予定を確認できません。再接続してください。');
      return;
    }
    if(reunion && (type==='another' || type==='switch')){
      if(busy || !state) return;
      const other=[...storedRooms(),resume()].find(r=>r && r!==room);
      if(type==='switch' && !other) return;
      disconnect();clearReunion();error='';
      if(type==='switch'){
        room=other;select(room);render();connect();
      }else{
        room=null;mode='new';render();
      }
      host.scrollIntoView({block:'start'});
      return;
    }
    if(type==='mission') return onMission();
    if(type==='after') return onAfter();
    if(type==='cancel'){
      invitation=null;room=resume();mode=room?'loading':'idle';error='';render();
      if(room) connect();
      return;
    }
    if(type==='retry'){busy=false;connect();return;}
    if(type==='share'){
      if(mode!=='member' || !canSend()) return;
      error='';sharing=!!getNav()?.setSharing(data.enabled);
      if(data.enabled && !sharing) error='位置情報を利用できません。共有なしでも参加できます。';
      render();return;
    }
    if(busy) return;
    if(type==='apply') data.invite=invitation.invite;
    if(type==='close') data.confirm=true;
    exiting=['close','withdraw','leave'].includes(type);
    if(exiting) getNav()?.setSharing(false);
    error='';busy=true;render();
    const ok=await send(type,data);
    exiting=false;busy=false;render();
    return ok;
  }
  function pause(){
    if(!room) return;
    disconnect();clearReunion();busy=false;render();
  }
  function resumeView(){if(visible() && room && !socket) connect();}
  function visibility(){if(document.hidden) pause(); else resumeView();}
  function lostNetwork(){if(room) offline();}
  window.addEventListener('offline',lostNetwork);
  window.addEventListener('online',resumeView);
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',pause);
  window.addEventListener('pageshow',resumeView);
  render();resumeView();
  if(invitation) host.scrollIntoView({block:'start'});
  return {
    send,sendPoint,shareEnd,render,
    card:(site,stamp)=>mode==='member' && canSend()?action('card',{site,stamp}):false,
    dispose(){
      disconnect();disposed=true;clearTimeout(deadline);clearTimeout(locationExpiry);
      window.removeEventListener('offline',lostNetwork);
      window.removeEventListener('online',resumeView);
      document.removeEventListener('visibilitychange',visibility);
      window.removeEventListener('pagehide',pause);
      window.removeEventListener('pageshow',resumeView);
      state=null;invitation=null;panel.dispose();
    }
  };
}
