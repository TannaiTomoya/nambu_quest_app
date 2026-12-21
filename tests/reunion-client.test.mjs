import test from 'node:test';
import assert from 'node:assert/strict';
import { roomStore } from '../prototype/js/team-client.mjs';
import { groupEvent } from '../prototype/js/camp-calendar.mjs';

test('別タブでの退出と二重の解散通知で他の再会班の再開情報を失わない', t=>{
  const memory=new Map();
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k),removeItem:k=>memory.delete(k)
  }});
  t.after(()=>{if(old) Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage;});
  const one=roomStore(true),two=roomStore(true);
  const a='a'.repeat(32),b='b'.repeat(32),c='c'.repeat(32);
  one.select(a);two.select(b);two.select(c);
  assert.equal(one.discard(a),c);
  assert.deepEqual(two.storedRooms(),[b]);
  assert.equal(two.discard(c),b);
  assert.equal(one.discard(c),b);
  assert.equal(two.resume(),b);
  assert.equal(one.discard(b),null);
});

test('再会の予定ファイルは日本時間をUTCに変換し、名簿・投票・招待・識別子を出力しない',()=>{
  const plan={id:'team-secret',author:'メンバー',votes:{person:'yes'},site:0,
    date:'2027-01-01',time:'08:30',remote:false,invite:'invite-key',room:'room-id'};
  const ics=groupEvent(plan,'種市駅前','駅前で気になった景色を一つずつ紹介しよう。',0);
  assert.match(ics,/DTSTART:20261231T233000Z/);
  assert.match(ics,/LOCATION:岩手県洋野町 種市駅前/);
  assert.match(ics,/URL:https:\/\/nambu-moguri.com\/#aftercamp/);
  assert.doesNotMatch(ics,/team-secret|メンバー|person|yes|invite-key|join|room-id/);
  assert.ok(ics.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
  assert.match(groupEvent({...plan,remote:true},'種市駅前','記事を読む'),/LOCATION:オンライン/);
});
