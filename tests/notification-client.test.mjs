import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { groupEvent } from '../prototype/js/camp-calendar.mjs';
import { seasonalCalendar, seasonalInvite, seasonalLetter } from '../prototype/js/season-mission.mjs';
import { reminderStatus, subscribeDevice } from '../prototype/js/reminder.mjs';

const hour=3600000, start=Date.parse('2027-02-21T13:00+09:00');
const key='B'+'A'.repeat(86);
const device={isSecureContext:true, navigator:{serviceWorker:{}}, PushManager:{},Notification:{permission:'default'}};

test('開始時刻の境界で残りの通知だけを表示し、非対応・拒否・鍵のない端末にも停止を残す',()=>{
  const available=(hours,setting,env=device,k=key)=>reminderStatus(start,start-hours*hour,setting,k,env);
  assert.match(available(25).note,/24時間前と2時間前/);
  assert.doesNotMatch(available(24).note,/24時間前/);
  assert.equal(available(3).mode,'enable');
  assert.equal(available(2).mode,undefined);
  assert.equal(available(-1).mode,undefined);
  for(const env of [{},{...device,Notification:{permission:'denied'}}]){
    assert.equal(available(25,null,env).mode,undefined);
    assert.equal(available(25,{nextAt:start-2*hour},env,null).mode,'stop');
  }
  assert.equal(available(25,null,device,null).mode,undefined);
});

test('端末の同意なしでは購読せず、同意後は通知先と配信用の鍵以外を送らない',async()=>{
  const seen=[];
  const channel={toJSON:()=>({endpoint:'service',keys:{auth:'a',p256dh:'b',id:'unused'},expirationTime:123})};
  let existing=null;
  const pushManager={
    getSubscription:async()=>existing,
    subscribe:async options=>{
      assert.equal(options.userVisibleOnly,true);
      assert.equal(options.applicationServerKey.length,65);
      seen.push('subscribe');
      return channel;
    }
  };
  const serviceWorker={register:async url=>seen.push(url),ready:Promise.resolve({pushManager})};
  const env={navigator:{serviceWorker},Notification:{requestPermission:async()=> 'denied'}};
  assert.equal(await subscribeDevice(key,env),null);
  assert.deepEqual(seen,[]);
  env.Notification.requestPermission=async()=>{seen.push('consent');return 'granted';};
  for(existing of [null,channel]){
    assert.deepEqual(await subscribeDevice(key,env),{endpoint:'service',keys:{auth:'a',p256dh:'b'}});
  }
  assert.deepEqual(seen,['consent','/reunion-sw.js','subscribe','consent','/reunion-sw.js']);
});

test('端末の通知とタップ先に名簿・場所・招待や任意の文言を出さない',async()=>{
  const handlers={}, notices=[],urls=[];
  const origin='https://nambu-moguri.com';
  const self={location:{origin},addEventListener:(name,fn)=>handlers[name]=fn,
    registration:{showNotification:async(...args)=>notices.push(args)},
    clients:{matchAll:async()=>[],openWindow:async url=>urls.push(url)}};
  vm.runInNewContext(readFileSync(new URL('../prototype/reunion-sw.js',import.meta.url),'utf8'),{self,URL});
  assert.deepEqual(Object.keys(handlers),['push','notificationclick']);
  const sensitive={person:'ある参加者',where:'種市駅前',url:'https://other.invalid/join/invite'};
  const invoke=async(name,data)=>{
    let promise;
    handlers[name]({data:{json:()=>data},notification:{close(){}},waitUntil:p=>promise=p});
    return promise;
  };
  for(const hours of [24,2,4]) await invoke('push',{kind:'hirono-reunion',hours,...sensitive});
  await invoke('push',{kind:'other',hours:2});
  assert.equal(notices.length,2);
  assert.doesNotMatch(JSON.stringify(notices),/参加者|駅前|other|invite|join|24時間前|2時間前/);
  await invoke('notificationclick');
  assert.deepEqual(urls,[origin+'/#aftercamp']);
});

test('予定保存の通知は日本時間の24時間前・2時間前のうち未来分だけ',()=>{
  for(const [hours,n] of [[48,2],[24,1],[3,1],[2,0],[1,0]]){
    const ics=groupEvent({site:0,date:'2027-02-21',time:'13:00',remote:false},'駅','お題',start-hours*hour);
    assert.equal(ics.match(/BEGIN:VALARM/g)?.length??0,n);
    assert.equal(ics.includes('TRIGGER:-P1D'),n===2);
    assert.equal(ics.includes('TRIGGER:-PT2H'),n>=1);
    assert.equal(ics.match(/END:VALARM/g)?.length??0,n);
  }
});

test('個人の誘い文と予定も画面と同じ季節の固定文に限定する',()=>{
  for (const date of ['2028-02-29','2027-03-01','2027-07-11','2027-10-20'])
    for(const site of [0,1,2]) for(const remote of [true,false]){
      const plan={site,date,remote,room:'secret',name:'はなこ',url:'https://bad.invalid'};
      const letter=seasonalLetter(site,date);
      for(const content of [seasonalInvite(plan),seasonalCalendar(plan).replaceAll('\r\n ','')]){
        assert.ok(content.includes(letter.mission));
        assert.ok(content.includes(remote?letter.remote:letter.action));
        assert.doesNotMatch(content,/secret|はなこ|bad\.invalid/);
      }
    }
});
