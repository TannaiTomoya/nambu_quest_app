import test from 'node:test';
import assert from 'node:assert/strict';
import {
  letters, siteOK, solved, shuffle, swap, hintPair,
  encodePlan, decodePlan, daysLeft, inviteText, tripCalendar
} from '../prototype/js/return-trip.mjs';
import { singleEvent } from '../prototype/js/camp-calendar.mjs';
import { stops } from '../prototype/js/camp.mjs';

const complete = [0,1,2,3,4,5];
const game = 'https://nambu-moguri.com/#aftercamp';
const now = Date.parse('2028-02-28T15:04:05.600Z');
const unfold = ics => ics.replaceAll('\r\n ', '');

test('6枚がすべて違う位置から始まり、どのシャッフルもヒント5手で完成する', () => {
  // Enumerate the 5 × 4 × 3 × 2 × 1 possible choices, away from rounding boundaries.
  const starts = new Set();
  for (let seed = 0; seed < 120; seed++) {
    let value = seed;
    const rolls = [5,4,3,2,1].map(n => {
      const roll = (value % n + 0.5) / n;
      value = Math.floor(value / n);
      return roll;
    });
    let tiles = shuffle(() => rolls.shift());
    starts.add(tiles.join(''));
    assert.deepEqual([...tiles].sort(), complete);
    assert.ok(tiles.every((tile,i) => tile !== i));
    for (let step = 0; step < 5; step++) {
      assert.equal(solved(tiles), false);
      const [a,b] = hintPair(tiles);
      assert.equal(tiles[b], a);
      assert.notEqual(a,b);
      tiles = swap(tiles,a,b);
    }
    assert.deepEqual(tiles,complete);
    assert.equal(solved(tiles),true);
    assert.deepEqual(hintPair(tiles),[]);
  }
  assert.equal(starts.size,120);
});

function* layouts(remaining) {
  if (!remaining.length) {
    yield [];
    return;
  }
  for (const first of remaining) {
    for (const rest of layouts(remaining.filter(value => value !== first))) yield [first,...rest];
  }
}

test('途中で自由に入れ替えても全720通りでヒントが正しい位置を増やし、完成済みの部分を壊さない', () => {
  let count = 0;
  for (const tiles of layouts(complete)) {
    count++;
    const before = [...tiles];
    const [a,b] = hintPair(tiles);
    if (solved(tiles)) {
      assert.deepEqual(tiles,complete);
      continue;
    }
    const next = swap(tiles,a,b);
    assert.deepEqual(tiles,before);
    assert.equal(next[a],a);
    assert.notEqual(tiles[a],a);
    tiles.forEach((tile,i) => {
      if (tile === i) assert.equal(next[i],tile);
    });
    assert.deepEqual(swap(next,a,b),before);
  }
  assert.equal(count,720);
  for (const index of [-1,6,0.5,'2',NaN,null]) {
    assert.deepEqual(swap(complete,index,0),complete);
    assert.deepEqual(swap(complete,0,index),complete);
  }
  for (const invalid of [null, [], Array(6), [0,1,2,,4,5], complete.slice(1), [...complete,6], [0,1,2,3,4,4], [0,1,2,3,4,'5']]) {
    assert.equal(solved(invalid),false);
  }
});

test('3枚の謎の正答と出典が町巡りの各地点の読み物に対応する', () => {
  const sources = [
    ['種市駅前', 'https://hirono-shiori.jp/yomimono/この町を駆け巡る/', /魚屋.*焼き魚/, '焼いた魚'],
    ['ウニーク', 'https://hirono-shiori.jp/yomimono/「宝の海」へ/', /くぼみ.*水.*海藻/, '水の残るくぼみ'],
    ['種市海浜公園', 'https://www.town.hirono.iwate.jp/doc/2022041400012/', /窓岩.*カキ化石/, 'カキ']
  ];
  assert.equal(letters.length,sources.length);
  sources.forEach(([name,url,clue,answer],site) => {
    assert.equal(siteOK(site),true);
    assert.equal(stops[site].name,name);
    assert.equal(stops[site].href,url);
    assert.match(stops[site].reading,clue);
    const card = letters[site];
    assert.equal(card.choices.length,3);
    assert.equal(new Set(card.choices).size,3);
    assert.equal(card.choices[card.answer],answer);
    assert.ok(card.visit.includes(name));
  });
});

test('行き先3か所 × 現地・オンラインを各日6通りの整数に変換し、境界日もうるう日も復元できる', () => {
  for (const date of ['2000-01-01','2000-02-29','2028-02-29','2099-12-31','9998-12-31']) {
    const codes = new Set();
    for (const site of letters.keys()) for (const remote of [false,true]) {
      const value = encodePlan(site,date,remote);
      assert.ok(Number.isSafeInteger(value));
      assert.equal(Math.floor(value/10),Number(date.replaceAll('-','')));
      assert.deepEqual(decodePlan(value),{site,date,remote});
      codes.add(value);
    }
    assert.equal(codes.size,6);
  }
  assert.equal(encodePlan(0,'2000-01-01',false),200001011);
  assert.equal(encodePlan(2,'9998-12-31',true),999812316);
});

test('未設定・破損した予定や実在しない日付を取り込まない', () => {
  for (const site of [-1,3,1.5,NaN,'0',null]) {
    assert.equal(siteOK(site),false);
    assert.throws(() => encodePlan(site,'2028-02-29',false),RangeError);
  }
  for (const remote of [0,1,'true',null,undefined]) {
    assert.throws(() => encodePlan(1,'2028-02-29',remote),RangeError);
  }
  for (const date of ['1999-12-31','9999-01-01','2027-02-29','2100-02-29','2028-04-31','2028-2-29','2028-02-29\n','']) {
    assert.throws(() => encodePlan(0,date,true),RangeError);
  }
  for (const value of [0,-1,NaN,Infinity,undefined,null,{},202802291n,Symbol(),'202802291',202802291.5,
    199912316,202702291,202804311,202802290,202802297,202802299,999901011]) {
    assert.equal(decodePlan(value),null);
  }
});

test('出力時にも地点・日付・参加方法を再検証し、不正な予定を文面やカレンダーにしない', () => {
  const valid = {site:0,date:'2028-02-29',remote:false};
  for (const invalid of [{site:'0'},{site:3},{remote:1},{date:'2026-02-29'},{date:'2028-02-29\r\nURL:invalid'}]) {
    const plan = {...valid,...invalid};
    assert.throws(() => inviteText(plan),RangeError);
    assert.throws(() => tripCalendar(plan,now),RangeError);
  }
});

test('残り日数を日本の暦日で数え、当日は0、過去は負になる', () => {
  assert.equal(daysLeft('2028-03-01','2028-02-28'),2);
  assert.equal(daysLeft('2027-03-01','2027-02-28'),1);
  assert.equal(daysLeft('2028-01-01','2027-12-31'),1);
  assert.equal(daysLeft('2028-02-29','2028-02-29'),0);
  assert.equal(daysLeft('2028-02-28','2028-03-01'),-2);
  assert.throws(() => daysLeft('2027-02-29','2028-01-01'),RangeError);
  assert.throws(() => daysLeft('2028-01-01','2027-02-29'),RangeError);
});

test('再会の予定は1日だけ。うるう日と年末で終了日を翌日にし、改行や区切り文字をエスケープする', () => {
  const event = { id:'test,1', title:'また会おう,海;町\\駅', detail:'波🌊'.repeat(40)+'\r\nURL:invalid\nEND:VEVENT' };
  for (const [date,start,end] of [['2028-02-29','20280229','20280301'],['2028-12-31','20281231','20290101']]) {
    const calendar = singleEvent({...event,date},now);
    assert.ok(calendar.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
    assert.ok(calendar.endsWith('END:VCALENDAR\r\n'));
    assert.doesNotMatch(calendar.replaceAll('\r\n',''),/[\r\n]/);
    for (const line of calendar.split('\r\n')) {
      assert.ok(Buffer.byteLength(line) <= 75);
      assert.equal(Buffer.from(line).toString(),line);
    }
    const fields = unfold(calendar).split('\r\n');
    assert.deepEqual(fields.filter(line => line.endsWith(':VEVENT')),['BEGIN:VEVENT','END:VEVENT']);
    assert.deepEqual(fields.filter(line => line.startsWith('URL:')),['URL:'+game]);
    assert.ok(fields.includes('DTSTAMP:20280228T150405Z'));
    assert.ok(fields.includes('DTSTART;VALUE=DATE:'+start));
    assert.ok(fields.includes('DTEND;VALUE=DATE:'+end));
    assert.ok(fields.includes('UID:test\\,1-'+start+'@nambu-moguri.com'));
    assert.ok(fields.includes('SUMMARY:また会おう\\,海\\;町\\\\駅'));
    assert.ok(fields.includes('DESCRIPTION:'+'波🌊'.repeat(40)+'\\nURL:invalid\\nEND:VEVENT\\n'+game));
  }
  assert.throws(() => singleEvent({...event,date:'2027-02-29'},now),RangeError);
});

test('誘い文と予定は選択地点・日付・参加方法と公開リンクのみを使い、参加者・招待・位置の情報を含めない', () => {
  const privateData = {
    name:'非公開の名前', me:'private-member', team:'private-team', code:'private-code',
    members:[{name:'仲間の名前',location:{lat:40.123456,lng:141.765432}}],
    url:'https://example.invalid/#private-invite', email:'private@example.invalid', notes:'会話の記録'
  };
  const date = '2028-02-29';
  const ids = new Set();
  for (const [site,card] of letters.entries()) for (const remote of [false,true]) {
    const stop = stops[site], plan = {site,date,remote}, extra = {...plan,...privateData};
    const message = inviteText(extra);
    assert.equal(message,inviteText(plan));
    assert.deepEqual(message.split('\n'), [
      card.memory+'　2028/2/29に'+(remote ? 'オンラインで、'+card.remote : card.visit),
      stop.href,game
    ]);
    const ics = tripCalendar(extra,now);
    assert.equal(ics,tripCalendar(plan,now));
    const plain = unfold(ics);
    assert.doesNotMatch(plain+message,/private-|example\.invalid|非公開の名前|仲間の名前|会話の記録|40\.123456|141\.765432|ORGANIZER:|ATTENDEE|METHOD:|mailto:|GEO:/i);
    const fields = plain.split('\r\n');
    const uid = fields.find(line => line.startsWith('UID:'));
    assert.ok(uid);
    assert.ok(unfold(tripCalendar(plan,now+5000)).split('\r\n').includes(uid));
    ids.add(uid);
    assert.ok(fields.includes('SUMMARY:洋野町でまた会おう｜'+stop.name+(remote?'の話をオンラインで':'へ')));
    assert.ok(fields.includes('DESCRIPTION:'+[remote ? card.remote : card.action,card.encore,stop.href,game].join('\\n')));
    assert.ok(fields.includes('URL:'+game));
    assert.ok(fields.includes('DTSTART;VALUE=DATE:20280229'));
    assert.ok(fields.includes('DTEND;VALUE=DATE:20280301'));
  }
  assert.equal(ids.size,6);
});
