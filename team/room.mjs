import { createRelay } from '../prototype/js/relay.mjs';

export const hour=3600000, invitationLife=600000, locationLife=60000;
export const token=()=>crypto.randomUUID().replaceAll('-','');
export const isKey=s=>typeof s==='string' && /^[0-9a-f]{32}$/.test(s);
const until=(team,now)=>Math.min(team.expires,now+invitationLife);
export class Denied extends Error {
  constructor(status){super(String(status));this.status=status;}
}
function requireThat(condition,status=403){
  if(!condition) throw new Denied(status);
}
function only(data,...keys){
  requireThat(Object.keys(data).every(k=>k==='type'||keys.includes(k)));
}
const indexIn=(n,start,end)=>Number.isInteger(n) && start<=n && n<=end;
function participant(input,waiting){
  const name=typeof input==='string'?input.trim().normalize('NFC'):'';
  requireThat(name && [...name].length<=12 && !/[\p{C}<>]/u.test(name),400);
  return {id:token(),secret:token()+token(),code:token().slice(0,6).toUpperCase(),name,
    waiting,done:0,talked:0,visits:0,stage:-1,reported:false};
}
export function create(data,now,reunion=false){
  if(reunion){
    only(data,'name');
    const member=participant(data.name,false);
    const room={reunion:true,leader:member.id,expires:now+180*24*hour,invite:token(),
      inviteUntil:now+invitationLife,people:[member],proposals:[],fixed:null};
    return {room,member};
  }
  only(data,'name','theme');
  requireThat(indexIn(data.theme,0,2),400);
  const member=participant(data.name,false);
  const room={theme:data.theme,leader:member.id,expires:now+12*hour,invite:token(),
    inviteUntil:now+invitationLife,people:[member]};
  return {room,member};
}
export function expire(room,now){
  if(!room||now>=room.expires) return null;
  if(room.invite && now>=room.inviteUntil){
    room.invite=null;
    room.people=room.people.filter(p=>!p.waiting);
  }
  return room;
}
export function authenticate(room,secret,now){
  requireThat(secret,401);
  requireThat(room && now<room.expires,404);
  const p=room.people.find(person=>person.secret===secret);
  requireThat(p && (!p.waiting || now<room.inviteUntil),404);
  return p;
}
export function apply(room,secret,data,now){
  only(data,'invite','name');
  requireThat(room && now<room.expires && now<room.inviteUntil &&
    isKey(data.invite) && data.invite===room.invite,404);
  const same=room.people.find(p=>p.secret===secret);
  if(same) return same;
  const member=participant(data.name,true);
  room.people.push(member);
  return member;
}

export function score(room){
  const players=room.people.filter(p=>!p.waiting);
  const covered=players.reduce((all,p)=>all|p.done,0);
  const ready=players.length>=2 && players.every(p=>p.done!==0) && (covered&(covered-1))!==0;
  return {covered,ready,cleared:ready && players.every(p=>p.reported)};
}

// Only server-issued actor IDs from authentication or a previously authenticated socket.
// Even long-lived sockets recheck current membership (including after wake-up).
export function actor(room,id,now){
  requireThat(room && now<room.expires,404);
  const p=room.people.find(p=>p.id===id);
  requireThat(p && (!p.waiting||now<room.inviteUntil),404);
  return p;
}
export function project(room,id,now,online=new Set(),positions=new Map()){
  const self=actor(room,id,now);
  if(self.waiting) return {status:'waiting',me:id,name:self.name,code:self.code};
  const leader=id===room.leader;
  const view=room.reunion?
    {status:'member',me:id,name:self.name,leader,expires:room.expires,members:[],
      proposals:structuredClone(room.proposals),fixed:roundView(room.fixed,id)}:
    {status:'member',me:id,name:self.name,leader,theme:room.theme,expires:room.expires,
    ...score(room),members:[]};
  if(leader){
    view.invite=now<room.inviteUntil?room.invite:null;
    view.inviteUntil=room.inviteUntil;
    view.pending=room.people.filter(p=>p.waiting && now<room.inviteUntil).map(({id,name,code})=>({id,name,code}));
  }
  for(const p of room.people){
    if(p.waiting) continue;
    const {id,name,done,visits,stage,reported}=p;
    const art=p.cards && Object.keys(p.cards).length?{cards:{...p.cards}}:{};
    if(room.reunion){view.members.push({id,name,...art});continue;}
    const loc=positions.get(id);
    const location=online.has(id) && loc && now<loc.until?{lat:loc.lat,lng:loc.lng,until:loc.until}:null;
    view.members.push({id,name,...art,done,visits,stage,reported,online:online.has(id),location});
    if(p===self) view.talked=p.talked;
  }
  return view;
}

export function change(room,id,data,now){
  const p=actor(room,id,now);
  const type=data.type;
  const remove=person=>{
    if(room.reunion && !person.waiting) forget(room,person.id);
    room.people=room.people.filter(m=>m!==person);
  };
  if(type==='withdraw'){
    requireThat(p.waiting);
    only(data); remove(p); return;
  }
  requireThat(!p.waiting);
  if(['approve','reject','kick','close','rotate'].includes(type)){
    requireThat(p.id===room.leader);
    if(type==='close'){only(data,'confirm');requireThat(data.confirm===true);return 'close';}
    if(type==='rotate'){
      only(data);
      room.people=room.people.filter(m=>!m.waiting);
      room.invite=token();room.inviteUntil=until(room,now);return;
    }
    only(data,'id');
    const target=actor(room,data.id,now);
    requireThat(target!==p && target.waiting===(type!=='kick'));
    if(type==='approve') target.waiting=false;
    else remove(target);
    return;
  }
  if(type==='leave'){
    only(data);requireThat(p.id!==room.leader);remove(p);return;
  }
  if(type==='card'){
    only(data,'site','stamp');
    requireThat(indexIn(data.site,0,2) && ['plain','again',null].includes(data.stamp),400);
    p.cards??={};
    if(data.stamp===null) delete p.cards[data.site];
    else p.cards[data.site]=data.stamp;
    return;
  }
  if(room.reunion) return coordinate(room,p.id,data,now);
  if(type==='stage'){
    only(data,'stage');requireThat(indexIn(data.stage,-1,3),400);p.stage=data.stage;return;
  }
  if(type==='stamp'){
    only(data,'site');requireThat(indexIn(data.site,0,3),400);p.visits|=1<<data.site;return;
  }
  if(type==='solve'){
    only(data,'site','answer','method');
    requireThat(indexIn(data.site,0,2) && ['talk','read'].includes(data.method) &&
      typeof data.answer==='string' && /^[1-4]{3}$/.test(data.answer),400);
    const game=createRelay(data.site,room.theme);
    const result=[...data.answer].map(k=>game.press(k));
    requireThat(result[2]==='clear',422);
    const bit=1<<data.site;
    p.done|=bit;p.stage=data.site;
    if(data.method==='talk') p.talked|=bit;
    return;
  }
  if(type==='report'){
    only(data);
    requireThat(score(room).ready);
    p.reported=true;p.stage=3;return;
  }
  throw new Denied(403);
}

// Positions live outside durable progress. They are bound to one connected socket.
export function position(room,id,data,now){
  const p=actor(room,id,now);
  requireThat(!p.waiting);
  requireThat(!room.reunion);
  requireThat(data && data.type==='point');
  only(data,'lat','lng','at');
  if(data.lat===null && data.lng===null) return null;
  requireThat(Number.isFinite(data.lat)&&Math.abs(data.lat)<=90 &&
    Number.isFinite(data.lng)&&Math.abs(data.lng)<=180 && Number.isSafeInteger(data.at) &&
    now-data.at<locationLife && data.at<=now+5000,400);
  return {lat:Math.round(data.lat*1e4)/1e4,lng:Math.round(data.lng*1e4)/1e4,
    until:Math.min(now,data.at)+locationLife};
}

// A round is a snapshot of the yes votes. No other member's choice leaves
// the room before every participant has made their own choice.
function roundView(round,id){
  if(!round) return null;
  const {players,picks,reported}=round;
  const picked=players.filter(key=>Object.hasOwn(picks,key));
  const revealed=picked.length===players.length;
  const visible=revealed?{...picks}:picked.includes(id)?{[id]:picks[id]}:{};
  return {id:round.id,proposal:round.proposal,seasonal:round.seasonal===true,players:[...players],picks:visible,picked,
    ...(players.includes(id)?{reminder:round.reminders?.[id]?{nextAt:round.reminders[id].nextAt}:null}:{}),
    reported:[...reported],revealed,cleared:revealed && players.every(key=>reported.includes(key))};
}
function forget(room,id){
  const round=room.fixed;
  if(round){
    delete round.picks[id];
    if(round.reminders) delete round.reminders[id];
    round.players=round.players.filter(key=>key!==id);
    round.reported=round.reported.filter(key=>key!==id);
    if(round.players.length<2) room.fixed=null;
  }
  for(const plan of room.proposals){
    delete plan.votes[id];
    if(plan.author===id) plan.author=null;
  }
  room.proposals=room.proposals.filter(plan=>plan.author || plan.id===room.fixed?.proposal);
}
function checkTime({date,time},now,expires){
  requireThat(typeof date==='string' && /^\d{4}-\d\d-\d\d$/.test(date) &&
    typeof time==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time),400);
  const local=Date.parse(date+'T'+time+':00Z');
  const start=local-9*hour;
  requireThat(start>now && start<expires && new Date(local).toISOString().startsWith(date+'T'),400);
}
function coordinate(room,id,data,now){
  const {type}=data;
  const round=room.fixed;
  if(type==='reminder'){
    only(data,'round','subscription');
    requireThat(round);
    requireThat(round.id===data.round,404);
    requireThat(round.players.includes(id));
    if(data.subscription===null){
      if(round.reminders) delete round.reminders[id];
      return;
    }
    requireThat(validSubscription(data.subscription),400);
    const plan=room.proposals.find(p=>p.id===round.proposal);
    const start=Date.parse(plan.date+'T'+plan.time+':00+09:00');
    const times=[start-24*hour,start-2*hour].filter(at=>at>now);
    requireThat(times.length>0,400);
    // Only the member resolved from this session can bind an endpoint to this round.
    round.reminders??={};
    round.reminders[id]={subscription:structuredClone(data.subscription),nextAt:times[0],start};
    return;
  }
  if(type==='reopen' || type==='pick' || type==='present'){
    requireThat(round);
    requireThat(round.id===data.round,404);
    if(type==='reopen'){
      only(data,'round');
      requireThat(id===room.leader);
      room.fixed=null;
      room.proposals=room.proposals.filter(plan=>plan.author);
      return;
    }
    requireThat(round.players.includes(id));
    if(type==='pick'){
      only(data,'round','pick');
      requireThat(!Object.hasOwn(round.picks,id));
      requireThat(indexIn(data.pick,0,2),400);
      round.picks[id]=data.pick;
    }else{
      only(data,'round');
      requireThat(roundView(round,id).revealed && !round.reported.includes(id));
      round.reported.push(id);
    }
    return;
  }
  requireThat(!round);
  if(type==='suggest'){
    only(data,'site','date','time','remote');
    const {site,date,time,remote}=data;
    requireThat(indexIn(site,0,2) && typeof remote==='boolean',400);
    checkTime(data,now,room.expires);
    room.proposals.push({id:token(),author:id,site,date,time,remote,votes:{}});
    return;
  }
  requireThat(['retract','vote','finalize'].includes(type));
  const plan=room.proposals.find(candidate=>candidate.id===data.id);
  requireThat(plan,404);
  if(type==='vote'){
    only(data,'id','vote');
    requireThat(['yes','maybe','no',null].includes(data.vote),400);
    if(data.vote===null) delete plan.votes[id];
    else plan.votes[id]=data.vote;
    return;
  }
  only(data,'id');
  if(type==='retract'){
    requireThat(id===plan.author);
    room.proposals=room.proposals.filter(candidate=>candidate!==plan);
    return;
  }
  requireThat(id===room.leader);
  const players=room.people.filter(p=>!p.waiting && plan.votes[p.id]==='yes').map(p=>p.id);
  requireThat(players.length>=2);
  checkTime(plan,now,room.expires);
  room.fixed={id:token(),proposal:plan.id,seasonal:true,players,picks:{},reported:[]};
}

// Push service capabilities are sensitive. Never accept a general callback URL.
export function validSubscription(sub){
  if(!sub || typeof sub!=='object' || !sub.keys || typeof sub.keys!=='object' ||
     Object.keys(sub).some(k=>!['endpoint','keys'].includes(k)) ||
     Object.keys(sub.keys).some(k=>!['auth','p256dh'].includes(k))) return false;
  const {endpoint,keys}=sub;
  if(typeof endpoint!=='string' || endpoint.length>1200 ||
     !/^https:\/\/(?:fcm\.googleapis\.com\/fcm\/send\/|updates\.push\.services\.mozilla\.com\/wpush\/v[12]\/|(?:[a-z0-9-]+\.)?push\.apple\.com\/)[A-Za-z0-9_:=\-]{20,}$/.test(endpoint)) return false;
  const bytes=(key,length)=>{
    if(typeof key!=='string' || !/^[a-zA-Z0-9_-]+$/.test(key) || key.length!==Math.ceil(length*4/3)) return false;
    try{
      const data=atob(key.replaceAll('-','+').replaceAll('_','/'));
      return data.length===length && (length!==65 || data.charCodeAt(0)===4);
    }catch{return false;}
  };
  return bytes(keys.auth,16) && bytes(keys.p256dh,65);
}
