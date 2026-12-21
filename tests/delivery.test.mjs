// docs/authorization.md「再会班のリマインド」。テスト専用の使い捨て鍵。
// fetch は必ず差し替える。Web Push の署名・暗号化と Worker の配信経路は実物を使う。
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, apply, change, hour } from '../team/room.mjs';
import { deliverDue, getPushKeys, nextAlarm } from '../team/push.mjs';

const created = Date.parse('2030-03-01T12:00:00+09:00');
const start = Date.parse('2030-03-03T12:00:00+09:00');
const day = start - 24 * hour, soon = start - 2 * hour;
const asBase64 = data => Buffer.from(data).toString('base64url');
const { subtle } = crypto;
const sender = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const publicKey = asBase64(await subtle.exportKey('raw', sender.publicKey));
const { d: privateKey } = await subtle.exportKey('jwk', sender.privateKey);
const receiver = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
const subscription = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/test-' + crypto.randomUUID(),
  keys: { auth: asBase64(crypto.getRandomValues(new Uint8Array(16))),
    p256dh: asBase64(await subtle.exportKey('raw', receiver.publicKey)) },
};
const env = { REUNION_VAPID: JSON.stringify({ publicKey, privateKey }) };
const keys = getPushKeys(env.REUNION_VAPID);
test.beforeEach(t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 201 }));
});

function fixture(enroll = true) {
  const { room, member: leader } = create({ name: '代表' }, created, true);
  function join(name, admit = true) {
    const p = apply(room, null, { name, invite: room.invite }, created);
    if (admit) change(room, leader.id, { type: 'approve', id: p.id }, created);
    return p;
  }
  const me = join('登録者'), friend = join('同伴者'), guest = join('見学'), pending = join('申請', false);
  change(room, leader.id, { type: 'suggest', site: 1, date: '2030-03-03', time: '12:00', remote: false }, created);
  const { id } = room.proposals[0];
  for (const p of [leader, me, friend]) change(room, p.id, { type: 'vote', id, vote: 'yes' }, created);
  change(room, leader.id, { type: 'finalize', id }, created);
  const remind = sub => ({ type: 'reminder', round: room.fixed.id, subscription: sub });
  if (enroll) change(room, me.id, remind(subscription), created);
  return { room, leader, me, friend, guest, pending, remind };
}

// 署名待ちと応答待ちを別々に制御し、キュー保存と送信の順序も記録する。
function delivery() {
  const state = fixture();
  const signed = [], posted = [], saved = [];
  const current = () => state.room?.fixed?.reminders?.[state.me.id];
  const run = (time, opt = {}) => deliverDue(() => state.room, opt.disabled ? null : keys,
    () => saved.push(structuredClone(current())), {
      now: typeof time === 'function' ? time : () => time,
      async sign(message, sub, key) {
        signed.push({ message, sub, key });
        await opt.sign?.();
        return { method: 'post', body: 'test' };
      },
      async post(url, request) {
        posted.push({ url, request, saves: saved.length });
        await opt.post?.();
        return { status: opt.status ?? 201 };
      },
    });
  return { state, signed, posted, saved, current, run };
}

test('VAPID はテスト鍵の組を認識し、空・欠落・形式違いの設定は使わない', () => {
  assert.deepEqual(keys, { publicKey, privateKey, subject: 'https://nambu-moguri.com/about/' });
  for (const raw of [undefined, '', '{', 'null', '{}', JSON.stringify({ publicKey }), JSON.stringify({ privateKey }),
    JSON.stringify({ publicKey: publicKey.slice(1), privateKey }), JSON.stringify({ publicKey, privateKey: '!'.repeat(43) })]) {
    assert.equal(getPushKeys(raw), null);
  }
});

test('登録本人だけに24時間前と2時間前に各1回。署名対象は種別と残り時間のみで、送信前に進捗を保存する', async () => {
  const { current, signed, posted, saved, run } = delivery();
  assert.equal(current().nextAt, day);
  await run(day - 1);
  assert.equal(signed.length, 0);
  await run(day);
  assert.equal(current().nextAt, soon);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].nextAt, soon);
  await run(day);
  await run(soon - 1);
  assert.equal(signed.length, 1);
  await run(soon);
  await run(soon);
  assert.equal(current(), undefined);
  assert.equal(saved.length, 2);
  assert.equal(saved[1], undefined);
  assert.equal(posted.length, 2);
  assert.deepEqual(signed, [24, 2].map(hours => ({
    message: { data: { kind: 'hirono-reunion', hours }, options: { ttl: 1800, urgency: 'normal' } },
    sub: subscription, key: keys,
  })));
  posted.forEach(({ url, saves, request }, i) => {
    assert.equal(saves, i + 1);
    assert.equal(url, subscription.endpoint);
    assert.equal(request.redirect, 'error');
    assert.ok(request.signal instanceof AbortSignal);
  });
});

test('遅れたアラームは直近の1枠だけ。開始間際は有効期間を短縮し、開始後は署名もしない', async () => {
  const late = delivery();
  await late.run(start - 12500);
  assert.equal(late.posted.length, 1);
  assert.deepEqual(late.signed[0].message.data, { kind: 'hirono-reunion', hours: 2 });
  assert.equal(late.signed[0].message.options.ttl, 12);
  assert.equal(late.current(), undefined);
  const past = delivery();
  await past.run(start);
  assert.equal(past.signed.length, 0);
  assert.equal(past.posted.length, 0);
  assert.equal(past.current(), undefined);
});

test('署名中に次の枠や開始時刻に達したら古い通知を送信しない', async () => {
  for (const [from, to] of [[day, soon], [soon, start]]) {
    const { current, run, posted, signed } = delivery();
    let now = from;
    await run(() => now, { sign: () => { now = to; } });
    assert.equal(signed.length, 1);
    assert.equal(posted.length, 0);
    assert.equal(current()?.nextAt, to === soon ? soon : undefined);
  }
});

test('署名前に所属・承認・参加資格・班の期限を再照合し、壊れた通知先には署名しない', async () => {
  for (const revoke of [
    ({ room }) => { room.expires = day; },
    ({ room, me }) => { room.people = room.people.filter(p => p !== me); },
    ({ me }) => { me.waiting = true; },
    ({ room, me }) => { room.fixed.players = room.fixed.players.filter(id => id !== me.id); },
    ({ room, me }) => { room.fixed.reminders[me.id].subscription.endpoint = 'https://invalid.example/expired'; },
  ]) {
    const { state, run, signed, posted } = delivery();
    revoke(state);
    await run(day);
    assert.equal(signed.length, 0);
    assert.equal(posted.length, 0);
  }
});

test('町巡り班は配信処理に入らない。保存中に壊れた通知先は次の枠にも残さない', async () => {
  const { state, run, current, signed, posted } = delivery();
  const camp = { ...state.room, reunion: false };
  let reads = 0;
  await deliverDue(() => { reads++; return camp; }, keys, () => {}, { now: () => day });
  assert.equal(reads, 1);
  assert.equal(fetch.mock.callCount(), 0);
  current().subscription.endpoint = 'https://invalid.example/stale';
  await run(day);
  assert.equal(signed.length, 0);
  assert.equal(posted.length, 0);
  assert.equal(current(), undefined);
});

const revocations = {
  '本人が停止': ({ room, me, remind }) => change(room, me.id, remind(null), day),
  '別の通知先に更新': ({ room, me, remind }) => change(room, me.id,
    remind({ ...subscription, endpoint: subscription.endpoint + '-new' }), day),
  '本人が退出': ({ room, me }) => change(room, me.id, { type: 'leave' }, day),
  '代表が除外': ({ room, me, leader }) => change(room, leader.id, { type: 'kick', id: me.id }, day),
  '代表が確定解除': ({ room, leader }) => change(room, leader.id, { type: 'reopen', round: room.fixed.id }, day),
  '班が解散': state => { state.room = null; },
  '班が失効': ({ room }) => { room.expires = day; },
  '再会班ではなくなる': ({ room }) => { room.reunion = false; },
  '確定参加者から外れる': ({ room, me }) => { room.fixed.players = room.fixed.players.filter(id => id !== me.id); },
  '名簿から外れる': ({ room, me }) => { room.people = room.people.filter(p => p !== me); },
  '承認待ちになる': ({ me }) => { me.waiting = true; },
};
for (const [reason, revoke] of Object.entries(revocations)) {
  test('署名中の変更（' + reason + '）で旧登録の送信・上書きを中止する', async () => {
    const { state, signed, posted, saved, run } = delivery();
    let expected;
    await run(day, { sign() { revoke(state); expected = structuredClone(state.room); } });
    assert.equal(signed.length, 1);
    assert.notEqual(expected, undefined);
    assert.equal(posted.length, 0);
    assert.equal(saved.length, 0);
    assert.deepEqual(state.room, expected);
  });
}

test('同じアラームで署名処理が並行しても同一の枠を二重送信しない', async () => {
  const { run, posted, saved, signed } = delivery();
  for (const at of [day, soon]) await Promise.all([run(at), run(at)]);
  assert.equal(signed.length, 4);
  assert.equal(saved.length, 2);
  assert.equal(posted.length, 2);
});

test('404・410 は通知先を消す。古い通知への失効応答は新しい登録を消さない', async () => {
  for (const status of [404, 410]) {
    const gone = delivery();
    await gone.run(day, { status });
    assert.equal(gone.current(), undefined);
    assert.equal(gone.saved.length, 2);
    assert.equal(gone.saved.at(-1), undefined);
    const changed = delivery();
    await changed.run(day, { status, post: () => revocations['別の通知先に更新'](changed.state) });
    assert.equal(changed.current()?.subscription.endpoint, subscription.endpoint + '-new');
    assert.equal(changed.saved.length, 1);
  }
});

test('通信失敗・転送応答・署名失敗・送信鍵停止で同じ枠を再送せず、次回の枠は維持する', async () => {
  const fail = () => { throw new Error('テスト用の中断'); };
  for (const opt of [{ post: fail }, { status: 307 }, { sign: fail }, { disabled: true }]) {
    const { run, current, signed, posted } = delivery();
    await run(day, opt);
    await run(day);
    assert.equal(current()?.nextAt, soon);
    assert.equal(signed.length, opt.disabled ? 0 : 1);
    assert.equal(posted.length, opt.disabled || opt.sign ? 0 : 1);
    if (posted.length) assert.equal(posted[0].request.redirect, 'error');
    await run(soon);
    assert.equal(current(), undefined);
    assert.equal(posted.at(-1).url, subscription.endpoint);
  }
});

test('アラームは招待・通知・失効の最短を選ぶ。失効時刻を越えて保持しない', () => {
  const { room, me } = fixture();
  assert.equal(nextAlarm(room), room.inviteUntil);
  room.fixed.reminders[me.id].nextAt = created + 1000;
  assert.equal(nextAlarm(room), created + 1000);
  room.expires = created + 500;
  assert.equal(nextAlarm(room), room.expires);
  room.invite = null;
  assert.equal(nextAlarm(room), room.expires);
});

// Cloudflare のクラスと保存先だけを模擬する。Node 22.12 以降に対応。
async function importWorker() {
  const { register, registerHooks } = await import('node:module');
  const url = source => 'data:text/javascript,' + encodeURIComponent(source);
  const stub = url('export class DurableObject { constructor(ctx) { this.ctx = ctx; } }');
  let hook;
  if (registerHooks) {
    hook = registerHooks({ resolve(name, context, next) {
      return name === 'cloudflare:workers' ? { url: stub, shortCircuit: true } : next(name, context);
    } });
  } else {
    register(url("export async function resolve(name, context, next) { return name === 'cloudflare:workers' ? " +
      "{ url: " + JSON.stringify(stub) + ", shortCircuit: true } : next(name, context); }"));
  }
  try { return await import('../team/worker.mjs'); }
  finally { hook?.deregister(); }
}
const { QuestRoom, default: publicWorker } = await importWorker();

function durableRoom(t, settings = env) {
  const f = fixture(false);
  const db = new Map([['room', structuredClone(f.room)]]);
  const sockets = [];
  const clock = { at: created };
  t.mock.method(Date, 'now', () => clock.at);
  const ctx = {
    storage: {
      kv: { get: k => structuredClone(db.get(k)), put: (k, v) => db.set(k, structuredClone(v)), delete: k => db.delete(k) },
      setAlarm(at) { clock.alarm = at; }, deleteAlarm() { clock.alarm = null; },
    },
    waitUntil() {}, getWebSockets: () => sockets,
  };
  const connect = p => {
    const ws = { readyState: WebSocket.OPEN, frames: [], deserializeAttachment: () => ({ id: p.id }),
      send(raw) { this.frames.push(JSON.parse(raw)); },
      close(code) { this.code = code; this.readyState = WebSocket.CLOSED; } };
    sockets.push(ws);
    return ws;
  };
  let worker = new QuestRoom(ctx, settings);
  function restart(next = settings) { worker = new QuestRoom(ctx, next); }
  async function send(person, action = { type: 'status' }, status = 200, reunion = true) {
    const headers = { 'X-Team-Key': 'e'.repeat(32), 'X-Reunion': reunion ? '1' : '0' };
    if (person) headers['X-Team-Session'] = person.secret;
    const result = await worker.fetch(new Request('https://room.invalid/', {
      method: 'POST', headers, body: JSON.stringify(action),
    }));
    assert.equal(result.status, status);
    assert.equal(result.headers.get('cache-control'), 'private, no-store');
    const raw = await result.text();
    assertPrivate(raw);
    return JSON.parse(raw).state;
  }
  return { ...f, clock, connect, send, restart, stored: () => db.get('room'),
    async wake(at) { clock.at = at; await worker.alarm(); } };
}

function assertPrivate(raw) {
  for (const secret of [privateKey, subscription.endpoint, subscription.keys.auth, subscription.keys.p256dh]) {
    assert.equal(raw.includes(secret), false);
  }
}

test('Worker は公開配信入口を持たず、本人以外への登録・手動送信・班の取り違えを拒否する', async t => {
  assert.equal((await publicWorker.fetch()).status, 404);
  const { me, leader, friend, guest, pending, send, stored, remind } = durableRoom(t);
  const before = structuredClone(stored());
  const action = remind(subscription);
  await send(null, action, 401);
  await send({ secret: 'c'.repeat(64) }, action, 404);
  await send(me, action, 404, false);
  await send(guest, action, 403);
  await send(pending, action, 403);
  for (const actor of [leader, friend]) await send(actor, { ...action, id: me.id }, 403);
  await send(leader, { type: 'send', round: action.round }, 403);
  assert.deepEqual(stored(), before);
  assert.equal(fetch.mock.callCount(), 0);
});

test('HTTP と WebSocket は参加者だけに公開鍵、登録者本人だけに次回時刻を返す。申請者には配信しない', async t => {
  const { me, friend, leader, guest, pending, send, connect, remind } = durableRoom(t);
  const sockets = [me, friend, leader, guest, pending].map(connect);
  await send(me, remind(subscription));
  // 班全員への絵はがき更新でも、通知設定は受信者の分だけ。
  await send(leader, { type: 'card', site: 1, stamp: 'plain' });
  for (const [i, p] of [me, friend, leader, guest, pending].entries()) {
    const response = await send(p);
    const socket = sockets[i];
    if (p === pending) {
      assert.equal(socket.frames.length, 0);
      assert.equal(response.status, 'waiting');
      assert.equal('pushKey' in response, false);
      continue;
    }
    assertPrivate(JSON.stringify(socket.frames));
    assert.deepEqual(socket.frames.at(-1).state, response);
    if (p === guest) {
      assert.equal('pushKey' in response, false);
      assert.equal('reminder' in response.fixed, false);
    } else {
      assert.equal(response.pushKey, publicKey);
      assert.deepEqual(response.fixed.reminder, p === me ? { nextAt: day } : null);
    }
  }
});

test('本人の通知登録・停止・自動送信のタイミングは、代表や他の仲間への再配信からも判別できない', async t => {
  const { me, friend, leader, guest, room, send, connect, remind, wake } = durableRoom(t);
  await wake(room.inviteUntil);
  const mine = connect(me);
  const others = [friend, leader, guest].map(connect);
  const check = expected => {
    assert.deepEqual(mine.frames.at(-1)?.state.fixed.reminder, expected);
    assert.ok(others.every(s => s.frames.length === 0));
  };
  await send(me, remind(subscription));
  check({ nextAt: day });
  await send(me, remind(null));
  check(null);
  await send(me, remind(subscription));
  check({ nextAt: day });
  const count = mine.frames.length;
  await wake(day - 1);
  assert.equal(mine.frames.length, count);
  await wake(day);
  check({ nextAt: soon });
  await wake(soon);
  check(null);
});

test('鍵がない間は正当な登録だけ503。参加権限・対象回の拒否と既存通知の停止は維持する', async t => {
  const { me, guest, pending, send, stored, restart, remind } = durableRoom(t);
  const on = remind(subscription);
  await send(me, on);
  restart({});
  const before = structuredClone(stored());
  assert.equal('pushKey' in (await send(me)), false);
  await send(me, on, 503);
  await send(guest, on, 403);
  await send(pending, on, 403);
  await send(me, { ...on, round: 'b'.repeat(32) }, 404);
  assert.deepEqual(stored(), before);
  assert.equal((await send(me, remind(null))).fixed.reminder, null);
  assertPrivate(JSON.stringify(stored()));
});

test('Worker は招待失効を経て24時間前・2時間前に実際に署名して送信し、再起動後にも再送しない', async t => {
  const { me, room, send, wake, clock, restart, remind, stored, connect } = durableRoom(t);
  const ws = connect(me);
  await send(me, remind(subscription));
  assert.equal(clock.alarm, room.inviteUntil);
  await wake(clock.alarm);
  assert.equal(stored().invite, null);
  assert.equal(clock.alarm, day);
  assert.equal(fetch.mock.callCount(), 0);
  const atRequest = [];
  fetch.mock.mockImplementation(async () => {
    atRequest.push(structuredClone(stored().fixed.reminders[me.id]));
    return new Response(null, { status: 201 });
  });
  for (const [i, at] of [day, soon].entries()) {
    restart();
    await wake(at);
    assert.equal(fetch.mock.callCount(), i + 1);
    const [url, init] = fetch.mock.calls[i].arguments;
    assert.equal(url, subscription.endpoint);
    assert.equal(init.method.toLowerCase(), 'post');
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers['content-encoding'], 'aes128gcm');
    assert.equal(init.headers.ttl, '1800');
    assert.match(init.headers.authorization, /^vapid t=/);
    assert.ok(init.headers.authorization.endsWith('k=' + publicKey));
    assert.ok(init.body.byteLength > 0);
    assertPrivate(JSON.stringify(init.headers));
    const next = i ? null : { nextAt: soon };
    assert.deepEqual(ws.frames.at(-1).state.fixed.reminder, next);
    assert.deepEqual((await send(me)).fixed.reminder, next);
    assert.equal(clock.alarm, i ? room.expires : soon);
    assert.equal(atRequest[i]?.nextAt, next?.nextAt);
    restart();
    await wake(at);
    assert.equal(fetch.mock.callCount(), i + 1);
  }
  assertPrivate(JSON.stringify(stored()));
  await wake(room.expires);
  assert.equal(stored(), undefined);
  assert.equal(ws.code, 4001);
  assert.equal(clock.alarm, null);
});

test('Worker は停止と再登録でアラームを更新し、確定解除後は登録を残さず配信しない', async t => {
  const { me, leader, room, send, wake, clock, restart, remind, stored } = durableRoom(t);
  await wake(room.inviteUntil);
  assert.equal(clock.alarm, room.expires);
  await send(me, remind(subscription));
  assert.equal(clock.alarm, day);
  await send(me, remind(null));
  assert.equal(clock.alarm, room.expires);
  restart();
  await wake(day);
  assert.equal(fetch.mock.callCount(), 0);
  await send(me, remind(subscription));
  assert.equal(clock.alarm, soon);
  await send(leader, { type: 'reopen', round: room.fixed.id });
  assert.equal(clock.alarm, room.expires);
  assertPrivate(JSON.stringify(stored()));
  restart();
  await wake(soon);
  assert.equal(fetch.mock.callCount(), 0);
});

test('Worker は登録が残っていても期限後に通知や保存を行わない', async t => {
  const { me, room, send, wake, restart, remind, stored, clock } = durableRoom(t);
  await send(me, remind(subscription));
  restart();
  await wake(room.expires);
  assert.equal(stored(), undefined);
  assert.equal(clock.alarm, null);
  assert.equal(fetch.mock.callCount(), 0);
  await send(me, undefined, 404);
});
test('配信鍵も確定回もない場合に round がない申請者・班員の登録も例外なく拒否する',async t=>{
  const {me,leader,pending,room,send,stored}=durableRoom(t,{});
  await send(leader,{type:'reopen',round:room.fixed.id});
  const before=structuredClone(stored());
  for(const person of [pending,me,leader]){
    const rejected=await send(person,{type:'reminder',subscription},403).then(()=>true,()=>false);
    assert.equal(rejected,true,'権限不足の403を返す必要があります');
  }
  assert.deepEqual(stored(),before);
});
