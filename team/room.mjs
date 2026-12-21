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
export function create(data,now){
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
  const view={status:'member',me:id,name:self.name,leader,theme:room.theme,expires:room.expires,
    ...score(room),members:[]};
  if(leader){
    view.invite=now<room.inviteUntil?room.invite:null;
    view.inviteUntil=room.inviteUntil;
    view.pending=room.people.filter(p=>p.waiting && now<room.inviteUntil).map(({id,name,code})=>({id,name,code}));
  }
  for(const p of room.people){
    if(p.waiting) continue;
    const {id,name,done,visits,stage,reported}=p;
    const loc=positions.get(id);
    const location=online.has(id) && loc && now<loc.until?{lat:loc.lat,lng:loc.lng,until:loc.until}:null;
    view.members.push({id,name,done,visits,stage,reported,online:online.has(id),location});
    if(p===self) view.talked=p.talked;
  }
  return view;
}

export function change(room,id,data,now){
  const p=actor(room,id,now);
  const type=data.type;
  const remove=person=>{room.people=room.people.filter(m=>m!==person);};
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
  requireThat(data && data.type==='point');
  only(data,'lat','lng','at');
  if(data.lat===null && data.lng===null) return null;
  requireThat(Number.isFinite(data.lat)&&Math.abs(data.lat)<=90 &&
    Number.isFinite(data.lng)&&Math.abs(data.lng)<=180 && Number.isSafeInteger(data.at) &&
    now-data.at<locationLife && data.at<=now+5000,400);
  return {lat:Math.round(data.lat*1e4)/1e4,lng:Math.round(data.lng*1e4)/1e4,
    until:Math.min(now,data.at)+locationLife};
}
