import test from 'node:test';
import assert from 'node:assert/strict';
import { arrivalTrigger, classifyFix, locationSession } from '../prototype/js/arrival.mjs';
import { sites } from '../prototype/js/geo.mjs';
import { move, progress } from '../prototype/js/expedition.mjs';
import { initialTrail } from '../prototype/js/camp.mjs';

function sample(i,accuracy=8,age=0){
  const [latitude,longitude]=sites[i];
  return {coords:{latitude,longitude,accuracy},timestamp:Date.now()-age};
}
test('古い位置・無効な位置を拒否し、精度不足で到着演出や経路を開始しない',()=>{
  for(const age of [31000,-6000]) assert.equal(classifyFix(sample(1,10,age)),null);
  assert.equal(classifyFix(sample(1,0)),null);
  assert.equal(classifyFix({timestamp:Date.now(),coords:{latitude:91,longitude:141,accuracy:10}}),null);
  const trigger=arrivalTrigger(), low=classifyFix(sample(1,61));
  assert.equal(low.point,null);
  assert.equal(trigger(low),-1);
  const valid=classifyFix(sample(1,60));
  assert.equal(trigger(valid),1);
  assert.equal(trigger(low),-1);
  assert.equal(trigger(valid),-1);
});
test('同じ地点では連続登場せず、別の地点や再訪時は再び登場する',()=>{
  const trigger=arrivalTrigger();
  assert.deepEqual([3,3,0,0,2,1,3].map(i=>trigger(classifyFix(sample(i)))),[3,-1,0,-1,2,1,3]);
});
test('停止・非表示・再測位の後は以前のコールバックから進捗を更新できない',()=>{
  const callbacks=[], stops=[], readings=[], failures=[];
  let shown=true;
  const geo={
    watchPosition(success,fail){callbacks.push({success,fail});return 0;},
    clearWatch:id=>stops.push(id),
    getCurrentPosition(success,fail){callbacks.push({success,fail});}
  };
  const t=locationSession({geo,onReading:v=>readings.push(v.closest),onEnd(){},onFailure:c=>failures.push(c),visible:()=>shown});
  t.start(true);
  callbacks[0].success(sample(3));
  t.stop();
  callbacks[0].success(sample(0));
  callbacks[0].fail({code:1});
  t.start(false);
  t.start(false);
  callbacks[1].success(sample(1));
  callbacks[2].success(sample(2));
  callbacks[2].success(sample(1));
  t.start(true); shown=false;
  callbacks[3].success(sample(0));
  t.stop();
  assert.deepEqual(readings,[3,2]);
  assert.deepEqual(stops,[0,0]);
  assert.deepEqual(failures,[]);
});
test('測位拒否やタイムアウトで自動検知を解除する',()=>{
  let stop=0, fail, errors=[];
  const geo={watchPosition(ok,err){fail=err;return 5;},clearWatch(id){assert.equal(id,5);stop++;}};
  const t=locationSession({geo,onEnd(){},onReading(){assert.fail();},onFailure:c=>errors.push(c),visible:()=>true});
  for(const code of [1,3]) { t.start(true);fail({code}); }
  assert.deepEqual(errors,[1,3]);
  assert.equal(stop,2);
});
test('通常の印を協力印として数えない。別の2地点の暗号と発表でチームクリア',()=>{
  let state={bits:0,trail:initialTrail};
  const act=(...args)=>state=move(state.trail,state.bits,...args);
  const current=()=>progress(state.trail,state.bits);
  act('start',0);act('talk',0);act('read',1);act('return');
  assert.equal(current().returned,true);
  act('coop');assert.equal(current().done,0);assert.equal(current().returned,false);
  act('read',2);act('talk',0);act('return');
  assert.equal(current().done,0);assert.equal(current().returned,false);
  act('talk',0,true);act('talk',0,true);act('return');
  assert.equal(current().done,1);assert.equal(current().returned,false);
  act('read',2,true);assert.equal(current().done,5);assert.equal(current().returned,false);
  act('return');assert.equal(current().returned,true);
  act('solo');assert.equal(current().done,7);
  act('coop');assert.equal(current().returned,true);
  act('undo',0);assert.equal(current().returned,false);assert.equal(current().done,4);
  act('start',2);assert.equal(state.bits,8);assert.equal(current().done,0);
});

test('自動検知中の一時的な位置不明では到着扱いにせず、次の正確な測位で再開する',()=>{
  let ok,fail,paused=0,stop=0;
  const locations=[];
  const geo={watchPosition(cb,err){ok=cb;fail=err;return 1;},clearWatch(){stop++;}};
  const t=locationSession({geo,onEnd(){},onReading:fix=>locations.push(fix.closest),onFailure(){assert.fail();},onPause(){paused++;},visible:()=>true});
  t.start(true);
  ok(sample(3));fail({code:2});ok(sample(1,15,70000));
  assert.equal(paused,2);assert.equal(stop,0);
  ok(sample(0));t.stop();
  assert.equal(stop,1);assert.deepEqual(locations,[3,0]);
});
