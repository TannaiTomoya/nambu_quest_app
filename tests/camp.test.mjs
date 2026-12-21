import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initialTrail, themes, stops, pack, unpack, advance, campReport,
  dayCode, endFromCode, schedule, monthlyTask, completeMonth,
} from '../prototype/js/camp.mjs';

const start = theme => advance(initialTrail, 'start', theme);
const visit = (trail, first, second) => advance(advance(trail, 'talk', first), 'read', second);

test('未出発と全テーマの有効な進捗は数値化しても対話・資料・帰着の区別を保つ', () => {
  assert.equal(pack(initialTrail), 0);
  assert.deepEqual(unpack(0), initialTrail);
  for (const theme of themes.keys()) {
    for (let done = 0; done < 8; done++) {
      for (let talked = 0; talked < 8; talked++) {
        if ((talked & done) !== talked) continue;
        for (const returned of [false, true]) {
          if (returned && ![3, 5, 6, 7].includes(done)) continue;
          const trail = { theme, done, talked, returned };
          assert.deepEqual(unpack(pack(trail)), trail);
        }
      }
    }
  }
});

test('壊れた値や、未達の地点の対話印・早すぎる帰着フラグは復元しない', () => {
  for (const value of [NaN, '1', 1.2, -1, 512, 508]) assert.deepEqual(unpack(value), initialTrail);
  assert.deepEqual(unpack(pack({ theme: 1, done: 2, talked: 7, returned: true })),
    { theme: 1, done: 2, talked: 2, returned: false });
});

test('出発前や同じ地点を繰り返しただけでは発表・帰着できない', () => {
  for (const action of ['talk', 'read', 'return']) {
    assert.deepEqual(advance(initialTrail, action, 0), initialTrail);
  }
  const trail = start(0);
  for (const index of [-1, 3, '1', 0.5]) {
    assert.deepEqual(advance(trail, 'read', index), trail);
    assert.deepEqual(advance(trail, 'start', index), trail);
  }
  const single = visit(trail, 2, 2);
  assert.equal(single.done, 4);
  assert.equal(single.talked, 0);
  for (const state of [initialTrail, trail, single]) {
    assert.equal(campReport(state), '');
    assert.equal(advance(state, 'return').returned, false);
  }
});

test('任意の異なる2地点で対話と資料を組み合わせ、発表すると帰着できる', () => {
  for (const first of stops.keys()) {
    for (const second of stops.keys()) {
      if (first === second) continue;
      const trail = visit(start(2), first, second);
      const reversed = advance(advance(start(2), 'read', second), 'talk', first);
      assert.deepEqual(trail, reversed);
      assert.equal(trail.done, (1 << first) | (1 << second));
      assert.equal(trail.talked, 1 << first);
      assert.equal(trail.returned, false);
      const report = campReport(trail);
      assert.ok(report.includes(themes[2].name) && report.includes(themes[2].idea));
      stops.forEach((stop, i) => assert.equal(report.includes(stop.token), i === first || i === second));
      assert.equal(advance(trail, 'return').returned, true);
    }
  }
});

test('全地点で資料だけでも対話だけでも達成可能。取り消すと該当する印と帰着が解除される', () => {
  for (const action of ['read', 'talk']) {
    const trail = [2, 0, 1].reduce((s, i) => advance(s, action, i), start(1));
    assert.equal(trail.done, 7);
    assert.equal(trail.talked, action === 'talk' ? 7 : 0);
    const returned = advance(trail, 'return');
    assert.ok(returned.returned);
    assert.ok(stops.every(stop => campReport(returned).includes(stop.token)));
    const two = advance(returned, 'undo', 0);
    assert.deepEqual(two, { theme: 1, done: 6, talked: action === 'talk' ? 6 : 0, returned: false });
    assert.ok(advance(two, 'return').returned);
    const last = advance(two, 'undo', 2);
    assert.equal(campReport(last), '');
    assert.equal(advance(last, 'return').returned, false);
  }
});

test('同じテーマは進捗を維持し、別テーマに変えると出発時の状態に戻る', () => {
  const returned = advance(visit(start(0), 2, 1), 'return');
  assert.deepEqual(advance(returned, 'start', 0), returned);
  assert.deepEqual(advance(returned, 'start', 1), { theme: 1, done: 0, talked: 0, returned: false });
  assert.equal(returned.returned, true);
});

test('設定日は実在する範囲内の日付だけ数値と往復し、未設定や破損値は空欄になる', () => {
  for (const [iso, code] of [['2000-01-01', 20000101], ['2024-02-29', 20240229], ['9998-12-31', 99981231]]) {
    assert.equal(dayCode(iso), code);
    assert.equal(endFromCode(code), iso);
  }
  for (const iso of ['1999-12-31', '9999-01-01', '2026-02-29', '2026-04-31', '']) {
    assert.throws(() => dayCode(iso), RangeError);
  }
  for (const code of [0, -1, 20260229, 19991231, 99990101, '20240101', NaN]) {
    assert.equal(endFromCode(code), '');
  }
});

test('日程を設定しなくても3つの約束に取り組めて、期日は表示しない', () => {
  const tasks = schedule('', 5, '2026-12-31');
  assert.deepEqual(tasks.map(t => [t.days, t.date, t.due, t.done]), [
    [7, '', false, true], [30, '', false, false], [90, '', false, true],
  ]);
});

test('年をまたぐ合宿後の課題は当日を含めて期日判定し、達成状態とは分ける', () => {
  const tasks = schedule('2026-12-25', 1, '2027-01-24');
  assert.deepEqual(tasks.map(t => [t.date, t.due, t.done]), [
    ['2027-01-01', true, true], ['2027-01-24', true, false], ['2027-03-25', false, false],
  ]);
});

test('月替わりの課題は12種あり、同月内は変わらず翌年にも巡回する', () => {
  const titles = new Set();
  for (let m = 1; m <= 12; m++) {
    const month = String(m).padStart(2, '0');
    const task = monthlyTask('2026-' + month + '-01');
    assert.equal(task.key, 202600 + m);
    assert.ok(task.title && task.task);
    assert.equal(new URL(task.url).protocol, 'https:');
    assert.deepEqual(monthlyTask('2026-' + month + '-28'), task);
    assert.deepEqual(monthlyTask('2027-' + month + '-01'), { ...task, key: 202700 + m });
    titles.add(task.title);
  }
  assert.equal(titles.size, 12);
});

test('同月の重複や過去への巻き戻しで加算せず、間が空いても次の月に1回加算する', () => {
  assert.deepEqual(completeMonth(0, 0, 202612), { last: 202612, total: 1 });
  for (const key of [202612, 202611, 202512]) {
    assert.deepEqual(completeMonth(202612, 1, key), { last: 202612, total: 1 });
  }
  assert.deepEqual(completeMonth(202612, 1, 202702), { last: 202702, total: 2 });
  assert.deepEqual(completeMonth(202702, 99999, 202703), { last: 202703, total: 99999 });
});
