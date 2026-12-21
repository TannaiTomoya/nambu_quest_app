import test from 'node:test';
import assert from 'node:assert/strict';
import { todayJST, shiftDate, followups, createICS } from '../prototype/js/camp-calendar.mjs';

test('端末の時差にかかわらず、日本の午前0時に日付を切り替える', () => {
  assert.equal(todayJST(Date.parse('2026-12-31T14:59:59.999Z')), '2026-12-31');
  assert.equal(todayJST(Date.parse('2026-12-31T15:00:00.000Z')), '2027-01-01');
});

test('月末、うるう年、年末をまたぐ日付を正しく計算する', () => {
  assert.equal(shiftDate('2024-02-28', 1), '2024-02-29');
  assert.equal(shiftDate('2025-02-28', 1), '2025-03-01');
  assert.equal(shiftDate('2026-01-01', -1), '2025-12-31');
  assert.deepEqual(followups('2023-12-01').map(({ date, days }) => [date, days]), [
    ['2023-12-08', 7], ['2023-12-31', 30], ['2024-02-29', 90],
  ]);
});

test('存在しない日付、書式の異なる日付、改行を含む値、範囲外の日数を拒否する', () => {
  for (const value of ['', null, '0000-01-01', '2025-02-29', '2026-04-31', '2026-00-00',
    '2026-1-01', '2026-01-01\r\nURL:example', '9999-12-31']) {
    assert.throws(() => createICS(value), RangeError);
  }
  for (const days of [0.5, '7', Infinity, 1e10]) {
    assert.throws(() => shiftDate('2026-01-31', days), RangeError);
  }
});

test('3つの終日予定をCRLF、UTF-8折り返し、排他的な終了日、固定UIDで出力する', () => {
  const date = '2023-12-01';
  const now = Date.parse('2023-12-01T13:05:09.500Z');
  const ics = createICS(date, now);
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.doesNotMatch(ics.replaceAll('\r\n', ''), /[\r\n]/);
  assert.doesNotMatch(ics, /ORGANIZER|ATTENDEE|mailto:|METHOD:|\uFFFD/i);
  for (const line of ics.split('\r\n')) {
    assert.ok(Buffer.byteLength(line) <= 75);
    assert.equal(Buffer.from(line).toString(), line);
  }
  const unfolded = ics.replaceAll('\r\n ', '');
  const events = unfolded.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g);
  const uid = calendar => calendar.match(/^UID:.+$/gm);
  assert.equal(events.length, 3);
  assert.equal(new Set(uid(ics)).size, 3);
  assert.deepEqual(uid(ics), uid(createICS(date, now + 5000)));
  assert.notDeepEqual(uid(ics), uid(createICS('2023-12-02', now)));
  const dates = followups(date);
  for (const [i, event] of events.entries()) {
    const { title, detail, days } = dates[i];
    assert.ok(event.includes('DTSTAMP:20231201T130509Z'));
    assert.ok(event.includes('DTSTART;VALUE=DATE:' + ['20231208', '20231231', '20240229'][i]));
    assert.ok(event.includes('DTEND;VALUE=DATE:' + ['20231209', '20240101', '20240301'][i]));
    assert.ok(event.includes('SUMMARY:' + title));
    assert.ok(event.includes(days + '日後\\n' + detail));
    assert.ok(event.includes('URL:https://nambu-moguri.com/#aftercamp'));
  }
});
