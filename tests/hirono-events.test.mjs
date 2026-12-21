import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/hirono-events.js';

const portal = 'https://portal.town.hirono.iwate.jp/event/';
const endpoint = 'https://game.invalid/hirono-events';
const now = Date.parse('2026-12-31T15:00:00Z'); // 1月1日 午前0時 JST
const link = id => portal + 'event-' + id + '/';
const html = body => new Response(body, { headers: {
  'Content-Type': 'text/html; charset=UTF-8', 'Set-Cookie': 'foreign=secret',
} });
const page = rows => '<script>const events = [\n' + rows.join('\n') + '\n];</script>';

// 町のカレンダーに合わせた合成データ。画像や別のスクリプトは取得しない。
function row(id, date, title, end = date, url = link(id)) {
  return "{ start: '" + date + "', end: '" + end + " 23:59:59', title: '" + title +
    "', backgroundColor: 'green', url: '" + url + "', extendedProps: { thumbnail: 'image' } },";
}

function setup(t, rows) {
  t.mock.method(Date, 'now', () => now);
  return t.mock.method(globalThis, 'fetch', () => html(page(rows)));
}

function request(query = '', options = {}) {
  return onRequest({ request: new Request(endpoint + query, options) });
}

test('公式ページの今後180日を日本時間で抽出し、初日だけを重複なく日付順に返す', async t => {
  setup(t, [
    row(1, '2027-06-30', '6/30(水) ウニめぐり', '2027-07-05'),
    row(2, '2027-01-01', '新春朝市', '2027-01-15'),
    row(3, '2027-01-03', '１／３（日）　冬のマルシェ', '2027-01-04'),
    row(3, '2027-01-05', '冬のマルシェ'),
    row(4, '2027-01-03', '１／３（日） 冬のマルシェ'),
    row(5, '2027-07-01', '夏の感謝祭'),
    row(6, '2026-12-31', '年末の夜市', '2027-01-02'),
    row(7, '2027-01-03', '2027/01/03 洋野町農業祭'),
  ]);
  const reply = await request();
  assert.equal(reply.status, 200);
  assert.match(reply.headers.get('cache-control'), /^public, max-age=300$/);
  assert.deepEqual(await reply.json(), { checkedAt: now, events: [
    { date: '2027-01-03', title: '１／３（日） 冬のマルシェ', url: link(3) },
    { date: '2027-01-03', title: '2027/01/03 洋野町農業祭', url: link(7) },
    { date: '2027-06-30', title: '6/30(水) ウニめぐり', url: link(1) },
  ] });
});

test('対象が限られた企画・募集・中止・営業時間の案内や不整合な日付は訪問候補にしない', async t => {
  setup(t, [
    ...['町民限定まつり', '親子マルシェ', '25歳のつどい', '小学生向け朝市', '事業者対象セミナー',
      'フェス中止', '感謝祭延期', '朝市の営業時間', '朝市の臨時休業', 'フェス出店者募集',
      '久慈秋まつり前夜祭 観覧バスツアー', 'フェス2026', '2/2(月) 交流祭', '2/1(日) 交流祭',
      'マルシェ\u202e危険', '<b>マルシェ</b>'].map((title, i) => row(i, '2027-02-01', title)),
    row(30, '2027-02-29', '雪まつり'),
    row(31, '2027-03-01', '春まつり', '2027-02-28'),
    row(34, '2027-03-02', '海の春まつり'),
    row(34, '2027-03-02', '海の春まつり【延期】'),
    row(32, '2027-02-01', '朝市', '2027-02-01', portal + 'event-32/?room=secret'),
    row(33, '2027-02-01', '朝市', '2027-02-01', 'https://portal.town.hirono.iwate.jp.evil.invalid/event/event-33/'),
  ]);
  const reply = await request();
  assert.equal(reply.status, 200);
  assert.deepEqual(await reply.json(), { checkedAt: now, events: [] });
});

test('固定ページへの匿名の取得だけを許し、班のCookie・セッション・URLや外部の応答ヘッダーを引き継がない', async t => {
  const fetch = setup(t, []);
  const reply = await request('', { headers: {
    Cookie: '__Secure-nambu-room=secret', Authorization: 'Bearer secret',
    'X-Team-Key': 'secret', 'X-Team-Session': 'secret', Referer: 'https://game.invalid/?room=secret',
  } });
  assert.equal(reply.status, 200);
  assert.equal(fetch.mock.callCount(), 1);
  const [url, init] = fetch.mock.calls[0].arguments;
  assert.equal(url, portal);
  assert.deepEqual([...new Headers(init.headers)], [['accept', 'text/html']]);
  assert.equal(init.credentials, 'omit');
  assert.equal(init.redirect, 'error');
  assert.equal(init.body, undefined);
  assert.equal(reply.headers.get('set-cookie'), null);
  assert.deepEqual(await reply.json(), { checkedAt: now, events: [] });
});

test('IDやURLを指定した要求と書き込み要求は外部に送らない', async t => {
  const fetch = setup(t, []);
  for (const query of ['?room=secret', '?url=https://other.invalid/', '?id=1']) {
    assert.equal((await request(query)).status, 400);
  }
  const reply = await request('', { method: 'POST', body: 'secret' });
  assert.equal(reply.status, 405);
  assert.equal(reply.headers.get('allow'), 'GET');
  assert.equal(fetch.mock.callCount(), 0);
});

test('取得失敗・転送・巨大ページ・構造変更は日程0件と区別して503を返す', async t => {
  const fetch = setup(t, []);
  for (const fail of [
    () => { throw new Error('private failure'); },
    () => Response.redirect('https://unrelated.invalid/'),
    () => new Response('not found', { status: 404 }),
    () => new Response(page([])),
    () => html(page([]) + 'x'.repeat(800 * 1024)),
    () => html('<script>const events = ['),
    () => html(page(['{ other: true }'])),
  ]) {
    fetch.mock.mockImplementationOnce(fail);
    const reply = await request();
    assert.equal(reply.status, 503);
    assert.equal(reply.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await reply.json(), { error: 'calendar_unavailable' });
  }
});
