import test from 'node:test';
import assert from 'node:assert/strict';
import { trace, plan, turn } from '../prototype/js/hose.mjs';
import { lessons, titleFor, weeklyLetter, count } from '../prototype/js/guide.mjs';

test('送気は隣同士の接続でのみ進み、行をまたいで横抜けできない',()=>{
  const solved=trace(plan);
  assert.equal(solved.solved,true);
  assert.equal(solved.lit.size,9);
  for(let i=0;i<9;i++){
    const tiles=plan.slice();
    tiles[i]=turn(tiles[i]);
    assert.equal(trace(tiles).solved,false);
    assert.deepEqual(turn(turn(turn(tiles[i]))),plan[i]);
  }
  assert.equal(trace(plan.map(()=>[1,3])).lit.size,3);
});
test('現地に行かなくても最高称号を取れる。条件の欠けた手帳では獲得できない',()=>{
  assert.equal(titleFor(7,511,1),'洋野の語り部');
  for(const args of [[7,511,0],[7,510,1],[6,511,3]])assert.notEqual(titleFor(...args),'洋野の語り部');
  assert.equal(count(511),9);
});
test('クイズはすべて3択、正答と出典と解説を持つ',()=>{
  assert.equal(lessons.length,9);
  for(const q of lessons){
    assert.equal(new Set(q.choices).size,3);
    assert.ok(q.choices[q.correct]);
    assert.ok(q.source && q.fact);
    assert.equal(new URL(q.url).protocol,'https:');
  }
});
test('六号の便りは日本時間の月曜日に更新。4週で巡回し、クイズへつながる',()=>{
  const monday=Date.parse('2026-12-21T00:00:00+09:00');
  assert.notEqual(weeklyLetter(monday-1),weeklyLetter(monday));
  const all=[0,1,2,3].map(n=>weeklyLetter(monday+n*604800000));
  assert.equal(new Set(all).size,4);
  for(const item of all) assert.ok(lessons[item[4]]);
  assert.equal(weeklyLetter(monday),weeklyLetter(monday+4*604800000));
});

test('初代と新版が参照する合宿会場はヒロノットの常設案内',async()=>{
  const {readFile}=await import('node:fs/promises');
  const config=JSON.parse(await readFile('prototype/config/game-config.json','utf8'));
  assert.equal(config.DESTINATIONS.sparta,'https://hirono-nigiwai.com/');
  assert.match(config.TICKETS.sparta.name,/ヒロノット/);
  assert.equal(lessons[8].tag,'ヒロノット');
});
