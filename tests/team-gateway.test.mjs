import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/team.js';
const room='a'.repeat(32), other='c'.repeat(32), secret='b'.repeat(64);
const origin='https://test.invalid';
const cookie=(id=room)=>'__Secure-nambu-'+id+'='+secret;
async function invoke({type='status',headers={},socket=false,body={},method}={}){
  const requests=[];
  const request=new Request(origin+'/team'+(socket?'?room='+room:''),{
    headers:{Origin:origin,'Content-Type':'application/json',...(socket?{Upgrade:'websocket'}:{}),...headers},
    method:method || (socket?'GET':'POST'),
    body:socket || method?undefined:JSON.stringify({type,room,...body})});
  const env={ROOMS:{idFromName:s=>s,get:key=>({fetch(url,init){
    requests.push({key,headers:init.headers,data:init.body?JSON.parse(init.body):null});return new Response('');
  }})}};
  const {status}=await onRequest({request,env});
  return {status,requests};
}
async function rejected(options,status){
  const reply=await invoke(options);
  assert.equal(reply.status,status);assert.equal(reply.requests.length,0);
}
test('HTTP と WebSocket では同一オリジンの参加セッションが必要',async()=>{
  for(const socket of [false,true]){
    await rejected({socket},401);
    await rejected({socket,headers:{Cookie:cookie().slice(0,-1)}},404);
    await rejected({socket,headers:{Cookie:cookie(other)}},404);
    await rejected({socket,headers:{Cookie:cookie(),Origin:'https://another.invalid'}},403);
    await rejected({socket,headers:{Cookie:cookie(),Origin:'null'}},403);
    await rejected({socket,headers:{'X-Team-Key':room,'X-Team-Session':secret}},401);
    const {requests,status}=await invoke({socket,headers:{Cookie:cookie(),'X-Team-Key':other,'X-Team-Session':'d'.repeat(64)}});
    assert.equal(status,200);assert.equal(requests[0].key,room);
    assert.equal(requests[0].headers.get('x-team-session'),secret);
    assert.equal(requests[0].headers.get('x-team-key'),room);
    assert.equal(requests[0].headers.get('cookie'),null);
    assert.equal(requests[0].headers.get('upgrade'),socket?'websocket':null);
  }
});
test('新規作成時のチームはサーバーが採番し、申請は対象のチーム内だけに渡す',async()=>{
  const made=await invoke({type:'create',body:{theme:1,name:'A'},headers:{Cookie:cookie()}});
  const [create]=made.requests;assert.notEqual(create.key,room);
  assert.match(create.key,/^[0-9a-f]{32}$/);assert.equal(create.headers.get('X-Team-Session'),null);
  assert.deepEqual(create.data,{type:'create',name:'A',theme:1});
  const join=await invoke({type:'apply',body:{invite:other,name:'B'},headers:{'X-Team-Session':secret,'X-Team-Key':other}});
  assert.equal(join.requests[0].headers.get('x-team-session'),null);
  assert.equal(join.requests[0].headers.get('x-team-key'),room);
  assert.equal(join.requests[0].key,room);assert.equal(join.requests[0].data.invite,other);
  for(const type of ['create','apply']) await rejected({type,headers:{Origin:'https://another.invalid'}},403);
});
test('チーム外や未認証の人は共有操作の全入口で拒否される',async()=>{
  for(const type of ['status','stamp','point','solve','stage','report','rotate','approve','kick','reject','leave','withdraw','close']){
    await rejected({type},401);
    await rejected({type,headers:{Cookie:cookie(other)}},404);
  }
});
test('不正な形式・送信方式の要求は処理に渡さない',async()=>{
  for(const id of ['invalid',{},null,1,[room]]) await rejected({body:{room:id},headers:{Cookie:cookie()}},404);
  await rejected({method:'PUT'},405);
  await rejected({type:'apply',headers:{'Content-Type':'text/plain'}},415);
  await rejected({type:'create',body:{name:'a'.repeat(3000)}},413);
});
