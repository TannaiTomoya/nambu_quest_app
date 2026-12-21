// Same-origin gateway to one private room. The public endpoint never accepts a
// Durable Object name on creation or any identity/role header from the client.
const valid=s=>typeof s==='string' && /^[0-9a-f]{32}$/.test(s);
const deny=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
export const onRequest=context=>gateway(context);
export async function gateway({request,env},reunion=false){
  const url=new URL(request.url);
  if(request.headers.get('Origin')!==url.origin) return deny(403);
  const socket=request.method==='GET' && request.headers.get('Upgrade')?.toLowerCase()==='websocket';
  if(!socket && request.method!=='POST') return deny(405);
  if(!env.ROOMS) return deny(503);
  let room,body;
  if(socket){
    room=url.searchParams.get('room');
  }else{
    if(request.headers.get('Content-Type')?.split(';')[0]!=='application/json') return deny(415);
    if(Number(request.headers.get('Content-Length'))>2048) return deny(413);
    const raw=await request.text();
    if(raw.length>2048) return deny(413);
    try{body=JSON.parse(raw);}catch{return deny(400);}
    if(!body || typeof body.type!=='string') return deny(400);
    room=body.type==='create'?crypto.randomUUID().replaceAll('-',''):body.room;
    delete body.room;
  }
  if(!valid(room)) return deny(404);
  const prefix=reunion?'__Secure-reunion-':'__Secure-nambu-';
  const cookieName=prefix+room;
  const cookies=(request.headers.get('Cookie')||'').split(';').map(c=>c.trim());
  const session=cookies.find(c=>c.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  const signedIn=session && /^[0-9a-f]{64}$/.test(session);
  if(!signedIn && !['create','apply'].includes(body?.type)){
    return deny(cookies.some(c=>c.startsWith(prefix))?404:401);
  }
  const headers=new Headers({'X-Team-Key':room});
  if(reunion) headers.set('X-Reunion','1');
  if(signedIn) headers.set('X-Team-Session',session);
  if(socket) headers.set('Upgrade','websocket');
  const stub=env.ROOMS.get(env.ROOMS.idFromName(reunion?'reunion:'+room:room));
  return stub.fetch('https://room.internal/',{method:request.method,headers,body:socket?undefined:JSON.stringify(body)});
}
