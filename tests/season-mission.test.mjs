import test from 'node:test';
import assert from 'node:assert/strict';
import { letters, encodePlan, decodePlan } from '../prototype/js/return-trip.mjs';
import { seasonalLetter } from '../prototype/js/season-mission.mjs';

const dates=[
  ['春','2028-03-01','2028-05-31'],
  ['夏','2028-06-01','2028-08-31'],
  ['秋','2028-09-01','2028-11-30'],
  ['冬','2027-12-01','2028-02-29']
];

test('日本時間の予定日で切り替わり、年越し・うるう日も同じ季節内では同じ札になる',()=>{
  for(const [season,first,last] of dates){
    letters.forEach((_,site)=>{
      const planned=seasonalLetter(site,first);
      assert.equal(planned.season,season);
      assert.deepEqual(seasonalLetter(site,last),planned);
      for(const remote of [true,false]){
        const plan=decodePlan(encodePlan(site,last,remote));
        assert.deepEqual(seasonalLetter(plan.site,plan.date),planned);
      }
    });
  }
  assert.deepEqual(seasonalLetter(0,'2027-12-31'),seasonalLetter(0,'2028-01-01'));
});

test('四季と3地点で12通りの創作。各お題に3枚の札と現地・遠隔の導入があり、元の謎と絵は維持する',()=>{
  const all=dates.flatMap(([,date])=>letters.map((base,site)=>{
    const card=seasonalLetter(site,date);
    for(const key of ['question','answer','choices','title','scene','stamp']) assert.deepEqual(card[key],base[key]);
    assert.equal(card.tokens.length,3);
    assert.equal(new Set(card.tokens).size,3);
    assert.notDeepEqual(card.tokens,base.tokens);
    for(const text of card.tokens) assert.ok(text.trim());
    return card;
  }));
  for(const key of ['mission','action','remote','prompt','encore']){
    assert.equal(new Set(all.map(card=>card[key])).size,12);
    assert.ok(all.every(card=>card[key].trim()));
  }
});

test('端末側の表示順変更は元の絵はがきや別のプレイヤーの札番号に影響しない',()=>{
  const args=[1,'2028-08-17'];
  const first=seasonalLetter(...args);
  const second=seasonalLetter(...args);
  first.tokens.reverse();
  first.choices.pop();
  assert.deepEqual(seasonalLetter(...args),second);
  assert.deepEqual(letters[1].choices,second.choices);
});

test('存在しない地点や曖昧な日付で他の季節のお題を表示しない',()=>{
  for(const site of [-1,0.5,3,'1',null]) assert.throws(()=>seasonalLetter(site,'2028-04-01'),RangeError);
  for(const date of ['2027-02-29','2028-06-31','2028-13-01','2028-3-1','2028-05-31T15:00:00Z','',null]){
    assert.throws(()=>seasonalLetter(0,date),RangeError);
  }
});
