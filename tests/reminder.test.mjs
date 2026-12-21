// docs/authorization.md「再会班のリマインド」。通知先は架空。外部送信はしない。
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import test from 'node:test';
import { onRequest } from '../functions/reunion.js';
import { Denied, apply, authenticate, change, create, expire, project } from '../team/room.mjs';

const hour = 3_600_000;
const now = Date.UTC(2026, 11, 21, 1);
const plan = { type: 'suggest', date: '2027-01-02', time: '00:30', site: 2, remote: false };
const start = Date.UTC(2027, 0, 1, 15, 30); // 日本時間 1月2日 0時30分
const first = start - 24 * hour, last = start - 2 * hour;
const fcm = 'https://fcm.googleapis.com/fcm/send/';
function device(prefix = fcm) {
  const keys = { auth: randomBytes(16).toString('base64url'),
    p256dh: createECDH('prime256v1').generateKeys().toString('base64url') };
  return { endpoint: prefix + randomBytes(32).toString('hex'), keys };
}
const on = (round, subscription = device()) => ({ type: 'reminder', round, subscription });
const off = round => on(round, null);
function denied(room, action, status) {
  const before = structuredClone(room);
  assert.throws(action, e => e instanceof Denied && e.status === status);
  assert.deepEqual(room, before);
}
function team({ finalize = true, leaderVote = 'yes' } = {}) {
  const { room, member: leader } = create({ type: 'create', name: '代表' }, now, true);
  const act = (p, data, at = now) => change(room, p.id, data, at);
  const see = (p, at = now) => project(room, p.id, at);
  const deny = (p, op, code = 403, at = now) => denied(room, () => act(p, op, at), code);
  const join = (name, waiting = false) => {
    const p = apply(room, null, { type: 'apply', name, invite: room.invite }, now);
    if (!waiting) act(leader, { type: 'approve', id: p.id });
    return p;
  };
  const peer = join('仲間'), third = join('仲間２'), observer = join('見学'), waiting = join('申請中', true);
  act(peer, plan);
  const id = room.proposals[0].id;
  for (const [p, vote] of [[leader, leaderVote], [peer, 'yes'], [third, 'yes'], [observer, 'maybe']]) {
    act(p, { type: 'vote', id, vote });
  }
  if (finalize) act(leader, { type: 'finalize', id });
  return { room, leader, peer, third, observer, waiting, join, act, see, deny, id, round: room.fixed?.id };
}

test('本人は通知を登録・変更・停止できる。他人の表示は一切変わらず本人にも通知先や鍵を返さない', () => {
  const { room, leader, peer, third, observer, waiting, round, act, see } = team();
  const others = () => [leader, third, observer, waiting].map(p => see(p));
  const baseline = others(), mine = see(peer);
  assert.equal(mine.fixed.reminder, null);
  assert.ok(!('reminder' in see(observer).fixed));
  assert.ok(!('fixed' in see(waiting)));
  for (const provider of [fcm, 'https://updates.push.services.mozilla.com/wpush/v2/', 'https://web.push.apple.com/']) {
    const sub = device(provider);
    act(peer, on(round, sub));
    assert.deepEqual(room.fixed.reminders[peer.id].subscription, sub);
    assert.deepEqual(see(peer), { ...mine, fixed: { ...mine.fixed, reminder: { nextAt: first } } });
    assert.deepEqual(others(), baseline);
  }
  act(peer, off(round));
  assert.ok(!Object.hasOwn(room.fixed.reminders ?? {}, peer.id));
  assert.deepEqual(see(peer), mine);
  assert.deepEqual(others(), baseline);
});

test('代表にも他人の登録・停止・通知先一覧・手動送信は不可。本人を指定する追加項目も拒否', () => {
  const { room, leader, peer, round, act, deny } = team();
  act(peer, on(round));
  act(leader, on(round));
  for (const [p, target] of [[leader, peer], [peer, leader]]) {
    for (const op of [on(round), off(round)]) {
      for (const key of ['id', 'member', 'owner', 'nextAt', 'leader', 'position']) {
        deny(p, { ...op, [key]: target.id });
      }
    }
    for (const type of ['reminders', 'send', 'sendAll', 'push']) deny(p, { type, round });
  }
  const other = structuredClone(room.fixed.reminders[peer.id]);
  act(leader, off(round));
  assert.deepEqual(room.fixed.reminders, { [peer.id]: other });
});

test('確定時の参加可だけが対象。代表でも欠席なら不可、未定・確定後参加・申請中も登録と停止は不可', () => {
  const { leader, observer, waiting, join, round, deny, see } = team({ leaderVote: 'no' });
  for (const p of [leader, observer, join('後から参加'), waiting]) {
    assert.ok(!Object.hasOwn(see(p).fixed ?? {}, 'reminder'));
    deny(p, on(round));
    deny(p, off(round));
  }
});

test('町巡り班・未確定の再会班では通知を扱えず、確定済みでも別の回は404', () => {
  const { room, member } = create({ type: 'create', name: '代表', theme: 1 }, now);
  const open = team({ finalize: false }), fixed = team();
  for (const op of [on(open.id), off(open.id)]) {
    denied(room, () => change(room, member.id, op, now), 403);
    open.deny(open.peer, op);
    fixed.deny(fixed.peer, op, 404);
  }
});

test('未認証401、他班・申請期限・班期限切れ404。セッションも画面も失効しデータを保持しない', () => {
  const { room, peer, waiting, round, act, deny, see } = team();
  const other = team().peer;
  act(peer, on(round));
  denied(room, () => authenticate(room, null, now), 401);
  denied(room, () => authenticate(room, other.secret, now), 404);
  denied(room, () => see(other), 404);
  deny(other, on(round), 404);
  for (const [p, at] of [[waiting, room.inviteUntil], [peer, room.expires]]) {
    denied(room, () => authenticate(room, p.secret, at), 404);
    denied(room, () => see(p, at), 404);
    for (const op of [on(round), off(round)]) deny(p, op, 404, at);
  }
  assert.equal(expire(room, room.expires), null);
});

test('登録後に残っている24時間前・2時間前だけを日本時間で計算し、最終時刻以降は受け付けない', () => {
  const { room, peer, round, act, deny, see } = team();
  for (const [at, nextAt] of [[first - 1, first], [first, last], [first + 1, last], [last - 1, last]]) {
    act(peer, on(round), at);
    assert.deepEqual(see(peer, at).fixed.reminder, { nextAt });
    assert.equal(room.fixed.reminders[peer.id].start, start);
    act(peer, off(round), at);
  }
  for (const at of [last, last + 1, start]) deny(peer, on(round), 400, at);
});

test('任意のURL、認証情報・付加情報を含むURL、不正な端末鍵、余計な個人情報では登録を上書きできない', () => {
  const { peer, round, act, deny } = team();
  act(peer, on(round));
  const { keys, endpoint } = device();
  for (const input of [
    'https://localhost/push', 'http://fcm.googleapis.com/fcm/send/', 'https://example.org/',
    'https://fcm.googleapis.com.example.org/fcm/send/', 'https://user@fcm.googleapis.com/fcm/send/',
    'https://fcm.googleapis.com@localhost/fcm/send/', 'https://push.apple.com.example.org/',
    'https://fcm.googleapis.com/fcm/send/../', 'https://fcm.googleapis.com/other/'
  ]) deny(peer, on(round, device(input)), 400);
  const badPoint = Buffer.alloc(65, 1).toString('base64url');
  for (const sub of [
    {}, false, '端末', { endpoint }, { keys }, { endpoint, keys, id: peer.id },
    ...[3, fcm, endpoint + '?query=1', endpoint + '#test', endpoint + 'a'.repeat(1200)]
      .map(value => ({ endpoint: value, keys })),
    ...[{}, { auth: keys.auth }, { p256dh: keys.p256dh }, { ...keys, extra: 1 }, { ...keys, auth: 10 },
      { ...keys, auth: keys.auth.slice(1) }, { ...keys, auth: '!' + keys.auth.slice(1) },
      { ...keys, auth: '+' + keys.auth.slice(1) },
      { ...keys, p256dh: badPoint }, { ...keys, p256dh: keys.p256dh + '=' }]
      .map(value => ({ endpoint, keys: value }))
  ]) deny(peer, on(round, sub), 400);
  deny(peer, { type: 'reminder', round }, 400);
});

for (const reason of ['leave', 'kick']) {
  test((reason === 'leave' ? '退出' : '除外') + 'で本人の通知先が消え、残り1人で全解除。再参加しても元の権限は復活しない', () => {
    const { room, leader, peer, third, join, round, act, deny, see } = team();
    for (const p of [leader, peer, third]) act(p, on(round));
    const keep = structuredClone(room.fixed.reminders);
    delete keep[peer.id];
    if (reason === 'leave') act(peer, { type: 'leave' });
    else act(leader, { type: 'kick', id: peer.id });
    assert.deepEqual(room.fixed.reminders, keep);
    denied(room, () => authenticate(room, peer.secret, now), 404);
    denied(room, () => see(peer), 404);
    deny(peer, off(round), 404);
    deny(join(peer.name), on(round));
    act(third, { type: 'leave' });
    assert.equal(room.fixed, null);
    assert.ok(!JSON.stringify(room).includes(keep[leader.id].subscription.endpoint));
  });
}

test('発表だけでは消えず、代表の確定解除で全員の登録を削除。同じ日程を再確定しても引き継がない', () => {
  const { room, leader, peer, third, id, round, act, deny, see } = team();
  const players = [leader, peer, third];
  for (const p of players) {
    act(p, on(round));
    act(p, { type: 'pick', round, pick: 1 });
  }
  const saved = structuredClone(room.fixed.reminders);
  for (const p of players) act(p, { type: 'present', round });
  assert.ok(see(peer).fixed.cleared);
  assert.deepEqual(room.fixed.reminders, saved);
  deny(peer, { type: 'reopen', round });
  act(leader, { type: 'reopen', round });
  assert.equal(room.fixed, null);
  for (const p of players) assert.ok(!JSON.stringify(room).includes(saved[p.id].subscription.endpoint));
  act(leader, { type: 'finalize', id });
  for (const p of players) {
    assert.equal(see(p).fixed.reminder, null);
    deny(p, on(round), 404);
    deny(p, off(round), 404);
  }
});

test('HTTPの通知登録は同一オリジンと当該再会班Cookieが必須。ヘッダー偽装や画面切替後の他人の要求も拒否', async () => {
  const { room, leader, peer, waiting, observer, round } = team();
  const origin = 'https://quest.example', key = 'a'.repeat(32);
  const cookie = p => '__Secure-reunion-' + key + '=' + p.secret;
  let calls = 0;
  // Pages からの転送先だけを置換し、認証・変更・画面生成は実際の room 実装に通す。
  const env = { ROOMS: {
    idFromName(name) {
      assert.equal(name, 'reunion:' + key);
      return name;
    },
    get: () => ({ fetch: async (_, { headers, body }) => {
      calls++;
      assert.equal(headers.get('X-Team-Key'), key);
      assert.equal(headers.get('X-Reunion'), '1');
      assert.equal(headers.get('X-Member'), null);
      assert.equal(headers.get('Cookie'), null);
      const data = JSON.parse(body);
      assert.ok(!('room' in data));
      try {
        const p = authenticate(room, headers.get('X-Team-Session'), now);
        change(room, p.id, data, now);
        return Response.json(project(room, p.id, now));
      } catch (e) {
        if (!(e instanceof Denied)) throw e;
        return new Response(null, { status: e.status });
      }
    } })
  } };
  const send = (Cookie, op = on(round), Origin = origin) => onRequest({ env,
    request: new Request(origin + '/reunion', {
      method: 'POST', body: JSON.stringify({ room: key, ...op }),
      headers: { Cookie, Origin, 'Content-Type': 'application/json',
        'X-Member': leader.id, 'X-Team-Session': leader.secret, 'X-Team-Key': 'b'.repeat(32) }
    })
  });
  const reject = async (code, ...args) => {
    const before = structuredClone(room);
    const res = await send(...args);
    assert.equal(res.status, code);
    assert.equal(await res.text(), '');
    assert.deepEqual(room, before);
  };
  await reject(403, cookie(peer), on(round), 'https://other.example');
  await reject(401, '');
  await reject(401, cookie(peer).replace('reunion-', 'nambu-'));
  await reject(404, cookie(peer).replace(key, 'b'.repeat(32)));
  await reject(404, cookie(peer).slice(0, -1));
  assert.equal(calls, 0);
  const enrolled = await send(cookie(peer));
  assert.equal(enrolled.status, 200);
  assert.equal((await enrolled.json()).me, peer.id);
  assert.deepEqual(Object.keys(room.fixed.reminders), [peer.id]);
  await reject(404, cookie(team().peer));
  await reject(403, cookie(waiting));
  await reject(403, cookie(observer), off(round));
  await reject(403, cookie(leader), { ...off(round), id: peer.id });
  await reject(404, cookie(peer), off('c'.repeat(32)));
  assert.equal((await send(cookie(peer), off(round))).status, 200);
  assert.ok(!Object.hasOwn(room.fixed.reminders ?? {}, peer.id));
});
