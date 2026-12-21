import { mountPanel } from './team-panel.mjs';

const key='nambu.live.v1';
const valid=s=>typeof s==='string' && /^[0-9a-f]{32}$/.test(s);
let lastRoom, previous=[];
function storedRooms(){
  try{previous=JSON.parse(sessionStorage.getItem(key+'.back')||'[]').filter(valid);}catch{}
  return previous;
}
function stackRooms(rooms){
  previous=rooms;
  try{sessionStorage.setItem(key+'.back',JSON.stringify(rooms));}catch{}
}
function remember(room){
  lastRoom=room;
  try{if(room) sessionStorage.setItem(key,room);else sessionStorage.removeItem(key);}catch{}
}
function resume(){
  try{lastRoom=sessionStorage.getItem(key);}catch{}
  return valid(lastRoom)?lastRoom:null;
}
export function takeInvite(){
  const match=location.hash.match(/^#camp\/join\/([0-9a-f]{32})\/([0-9a-f]{32})$/);
  if(!match) return null;
  // Keep the invitation out of requests, history, analytics and copied results.
  history.replaceState(null,'',location.pathname+'#camp');
  return {room:match[1],invite:match[2]};
}

export function startTeam(host,{invitation,getNav,onState,onMission,onAfter,notify}){
  let room=invitation?null:resume(), socket, disposed=false, online=false, busy=false;
  let exiting=false, state=null, mode=invitation?'invite':room?'loading':'idle', sharing=false, error='';
  let retry, deadline, locationExpiry, generation=0, attempts=0, skew=0, sendSkew=0, lastPoint=0;
  const panel=mountPanel(host,{action});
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
    const url=state?.leader && state.invite?location.origin+'/#camp/join/'+room+'/'+state.invite:'';
    const nav=getNav();
    const peers=online && visible()?state?.members?.filter(p=>p.id!==state.me && p.location) || []:[];
    nav?.setPeers(peers);
    panel.update({mode,skew,online,sharing,canShare:!!nav,busy,error,url,state});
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
    if(state.expires) deadline=setTimeout(()=>ended('チームの有効時間が終了しました。'),Math.max(0,state.expires-skew-now));
    onState(mode==='member'?state:null);
    render();
  }
  function sendPoint(point){
    if(!canSend() || mode!=='member') return;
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
    const back=storedRooms().filter(r=>r!==room);
    room=back.pop()||null;stackRooms(back);
    invitation=null;state=null;busy=false;
    remember(room);mode=message?'ended':'idle';error=message;
    onState(null);render();
    if(room && !message){mode='loading';render();connect();}
  }
  async function post(type,data={}){
    const res=await fetch('/team',{
      method:'POST',cache:'no-store',credentials:'same-origin',redirect:'error',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...data,room:type==='apply'?invitation.room:room,type}),
      signal:AbortSignal.timeout(12000)
    });
    if(!res.ok) throw Object.assign(new Error('team'),{status:res.status});
    return res.json();
  }
  function offline(){
    disconnect();busy=false;
    error='接続を確認中です。位置共有は停止しました。';
    render();
    if(room && visible()) retry=setTimeout(connect,Math.min(15000,1000*2**Math.min(4,attempts++)));
  }
  async function connect(){
    if(!room || !visible() || navigator.onLine===false) return;
    disconnect();
    const turn=generation;
    try{
      const started=Date.now();
      const packet=await post('status');
      if(disposed || turn!==generation || !visible()) return;
      skew=packet.now-started;
      sendSkew=packet.now-Date.now();
      error='';show(packet);
      const url=new URL('/team',location.origin);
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
        const previousRoom=resume();
        if(previousRoom && previousRoom!==reply.room){
          stackRooms([...storedRooms().filter(r=>r!==previousRoom && r!==reply.room),previousRoom]);
        }
        room=reply.room;remember(room);invitation=null;error='';mode='loading';
        connect();
      }else if(!online && reply.state) show(reply);
      return true;
    }catch(err){
      if(disposed || turn!==generation) return false;
      if([401,404].includes(err.status)){
        if(type==='apply'){
          error='招待が無効か、期限切れです。代表の最新のQRを読み取ってください。';
        }else if(['kick','approve','reject'].includes(type)){
          error='申請またはメンバーが見つかりません。';
        }else{ended('参加期限が切れたか、チームが終了しました。');return false;}
      }else error=({400:'入力を確認してください。ニックネームには絵文字や特殊な記号を使わずお試しください。',403:'この操作は許可されていません。',422:'答えをもう一度確かめよう。'})[err.status]||'送信できませんでした。通信を確認してもう一度お試しください。';
      render();
      if(type==='solve'||type==='stamp') notify(error);
      return false;
    }
  }
  async function action(type,data={}){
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
    await send(type,data);
    exiting=false;busy=false;render();
  }
  function pause(){
    if(!room) return;
    disconnect();busy=false;render();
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
