import { DurableObject } from 'cloudflare:workers';
import { create, apply, change, expire, authenticate, project, position, Denied } from './room.mjs';

const reply=(body,status=200,cookie)=>{
  const headers={'Cache-Control':'private, no-store','Content-Type':'application/json','X-Content-Type-Options':'nosniff'};
  if(cookie) headers['Set-Cookie']=cookie;
  return new Response(JSON.stringify(body),{status,headers});
};
const live=ws=>ws.readyState===WebSocket.OPEN;
function end(ws,code=4001){
  // Tell the client to drop its view before the transport's closing handshake.
  if(code===4001 && live(ws)) try{ws.send('{"ended":true}');}catch{}
  try{ws.close(code,code===4001?'ended':'connection');}catch{}
}

// Only the Pages binding reaches the class. No public Worker routes.
export default {fetch(){return new Response(null,{status:404});}};

export class QuestRoom extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);
    this.room=ctx.storage.kv.get('room')??null;
    this.positions=new Map();
    this.timer=null;
  }
  save(reschedule=false){
    const r=this.room;
    if(!r){
      this.ctx.storage.kv.delete('room');
      this.ctx.waitUntil(this.ctx.storage.deleteAlarm());
      this.positions.clear();clearTimeout(this.timer);
      for(const ws of this.ctx.getWebSockets()) end(ws);
      return;
    }
    this.ctx.storage.kv.put('room',r);
    if(reschedule) this.ctx.waitUntil(this.ctx.storage.setAlarm(r.invite?r.inviteUntil:r.expires));
  }
  sweep(now){
    if(!this.room) return;
    if(now>=this.room.expires || (this.room.invite && now>=this.room.inviteUntil)){
      this.room=expire(this.room,now);
      this.save(true);
      if(this.room) this.publish(now);
    }
  }
  alarm(){
    const now=Date.now();
    this.sweep(now);
    if(this.room) this.save(true);
  }
  connected(){
    return new Set(this.ctx.getWebSockets().filter(live).map(ws=>ws.deserializeAttachment().id));
  }
  publish(now,opened=null){
    if(!this.room) return;
    for(const [id,loc] of this.positions){
      if(loc.until<=now || !this.room.people.some(p=>p.id===id && !p.waiting)) this.positions.delete(id);
    }
    clearTimeout(this.timer);
    if(this.positions.size){
      const next=Math.min(...[...this.positions.values()].map(pt=>pt.until));
      this.timer=setTimeout(()=>{this.sweep(Date.now());this.publish(Date.now());},Math.max(1,next-now));
    }
    const online=this.connected();
    for(const ws of this.ctx.getWebSockets()){
      if(!live(ws)) continue;
      try{
        const {id}=ws.deserializeAttachment();
        const view=project(this.room,id,now,online,this.positions);
        // Waiting devices get only their own status, never the cadence of other players' movements.
        if(view.status==='waiting' && ws!==opened) continue;
        ws.send(JSON.stringify({state:view,now}));
      }catch(err){end(ws,err.status===404?4001:4000);}
    }
  }
  async fetch(request){
    const key=request.headers.get('X-Team-Key');
    const secret=request.headers.get('X-Team-Session');
    const socket=request.headers.get('Upgrade')==='websocket';
    const input=socket?null:await request.json();
    const now=Date.now();
    this.sweep(now);
    const reunion=request.headers.get('X-Reunion')==='1';
    const prefix=reunion?'__Secure-reunion-':'__Secure-nambu-';
    const path=reunion?'/reunion':'/team';
    const cookie=(value,seconds)=>`${prefix}${key}=${value}; Path=${path}; Max-Age=${seconds}; Secure; HttpOnly; SameSite=Strict`;
    try{
      const type=input?.type;
      if(this.room && !!this.room.reunion!==reunion) throw new Denied(404);
      let me;
      if(type==='create'){
        if(this.room) throw new Denied(404);
        const created=create(input,now,reunion);
        this.room=created.room;me=created.member;
      }else if(type==='apply'){
        me=apply(this.room,secret,input,now);
      }else{
        me=authenticate(this.room,secret,now);
        if(socket){
          const [client,server]=Object.values(new WebSocketPair());
          this.ctx.acceptWebSocket(server);
          server.serializeAttachment({id:me.id,socket:crypto.randomUUID()});
          this.publish(now,server);
          return new Response(null,{status:101,webSocket:client});
        }
        if(type==='status'){
          return reply({state:project(this.room,me.id,now,this.connected(),this.positions),now});
        }
        const result=change(this.room,me.id,input,now);
        if(result==='close') this.room=null;
      }
      this.save(type==='rotate'||type==='create');
      this.publish(now);
      if(['leave','withdraw','close'].includes(type)) return reply({ended:true},200,cookie('',0));
      const issued=type==='create'||type==='apply';
      return reply({room:key,state:project(this.room,me.id,now,this.connected(),this.positions),now},200,
        // The cookie must not disclose the room's remaining lifetime to applicants.
        issued?cookie(me.secret,reunion?180*86400:43200):undefined);
    }catch(error){
      if(error instanceof Denied) return reply({error:error.status},error.status);
      throw error;
    }
  }
  webSocketMessage(ws,message){
    const now=Date.now();
    this.sweep(now);
    if(!live(ws)) return;
    try{
      if(typeof message!=='string'||message.length>256) throw new Denied(400);
      const {id,socket}=ws.deserializeAttachment();
      const loc=position(this.room,id,JSON.parse(message),now);
      if(loc){
        if(this.positions.get(id)?.until>loc.until) return;
        this.positions.set(id,{...loc,socket});
      }
      else if(this.positions.get(id)?.socket===socket) this.positions.delete(id);
      this.publish(now);
    }catch(error){
      if(error.status===404) end(ws);
      else ws.send(JSON.stringify({error:error.status||400}));
    }
  }
  disconnected(ws){
    const {id,socket}=ws.deserializeAttachment();
    if(this.positions.get(id)?.socket===socket) this.positions.delete(id);
    const now=Date.now();
    this.sweep(now);
    this.publish(now);
  }
  webSocketClose(ws,code){
    try{ws.close(code===1000?1000:4000);}catch{}
    this.disconnected(ws);
  }
  webSocketError(ws){end(ws,4000);this.disconnected(ws);}
}
