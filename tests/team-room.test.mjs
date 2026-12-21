// Expected permissions come from docs/authorization.md. The HTTP gateway tests
// exercise the cookie boundary. These tests recheck actors inside the room.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  Denied, create, apply, authenticate, actor, expire, project, change, position, score,
} from '../team/room.mjs';

const now = Date.UTC(2026, 11, 21, 1);
const minute = 60_000;
const inviteEnd = now + 10 * minute;
const roomEnd = now + 12 * 60 * minute;
const roomFor = name => create({ type: 'create', name, theme: 0 }, now);
const ask = (room, name, time = now) =>
  apply(room, null, { type: 'apply', name, invite: room.invite }, time);
const solve = (site, method = 'read') =>
  ({ type: 'solve', site, method, answer: ['314', '432', '214'][site] });
const point = { type: 'point', lat: 40.41014927, lng: 141.7155781, at: now };
const stop = { type: 'point', lat: null, lng: null };
const close = { type: 'close', confirm: true };

function fixture() {
  const { room, member: leader } = roomFor('代表');
  const member = ask(room, '仲間');
  change(room, leader.id, { type: 'approve', id: member.id }, now);
  const pending = ask(room, '申請者');
  const other = roomFor('別チーム');
  return { room, leader, member, pending, foreign: other.member, other: other.room };
}

// Check the exact response as well as the absence of any state change.
function denied(room, status, run) {
  const before = structuredClone(room);
  assert.throws(run, err => err instanceof Denied && err.status === status);
  assert.deepEqual(room, before);
}

function protectedActions({ leader, member, pending }) {
  return [
    { type: 'stage', stage: 0 }, { type: 'stamp', site: 2 }, solve(0),
    { type: 'report' }, { type: 'leave' }, { type: 'withdraw' },
    { type: 'kick', id: member.id }, { type: 'kick', id: leader.id },
    { type: 'approve', id: pending.id }, { type: 'reject', id: pending.id },
    { type: 'rotate' }, close,
  ];
}

function inaccessible(team, who, time = now) {
  const { room } = team;
  denied(room, 404, () => authenticate(room, who.secret, time));
  denied(room, 404, () => actor(room, who.id, time));
  denied(room, 404, () => project(room, who.id, time));
  for (const data of protectedActions(team)) {
    denied(room, 404, () => change(room, who.id, data, time));
  }
  for (const data of [point, stop]) {
    denied(room, 404, () => position(room, who.id, data, time));
  }
}

test('登録なしで新規作成でき、別チームを作っても役割・印・手帳は引き継がない', () => {
  const { room, member, leader, pending } = fixture();
  assert.equal(room.expires, roomEnd);
  assert.equal(room.inviteUntil, inviteEnd);
  assert.equal(room.leader, leader.id);
  change(room, member.id, solve(0), now);
  for (const who of [leader, member, pending]) {
    const next = roomFor(who.name);
    assert.equal(next.room.leader, next.member.id);
    assert.equal(next.room.people.length, 1);
    assert.equal(next.member.done | next.member.visits, 0);
    assert.notEqual(next.member.secret, who.secret);
    assert.notEqual(next.room.invite, room.invite);
    denied(room, 404, () => authenticate(room, next.member.secret, now));
  }
});

test('未認証は401、QR・公開ID・確認コード・別チームの秘密では認証できない', () => {
  const team = fixture();
  const { room, leader, member, pending, foreign } = team;
  for (const missing of [undefined, null, '']) denied(room, 401, () => authenticate(room, missing, now));
  for (const secret of [room.invite, leader.id, member.id, pending.code, foreign.secret]) {
    denied(room, 404, () => authenticate(room, secret, now));
  }
  for (const person of [leader, member, pending]) {
    assert.equal(authenticate(room, person.secret, now).id, person.id);
  }
  inaccessible(team, foreign);
});

test('参加は有効な招待だけ。同じセッションで再申請しても別人を作れない', () => {
  const { room, leader, member, pending, other } = fixture();
  for (const invite of [other.invite, leader.id, undefined, null, '', '不正']) {
    denied(room, 404, () => apply(room, null, { name: '新規', invite }, now));
  }
  const form = { name: '別名', invite: room.invite };
  const before = structuredClone(room);
  for (const p of [leader, member, pending]) {
    assert.equal(apply(room, p.secret, form, now).id, p.id);
    denied(room, 404, () => apply(room, p.secret, { ...form, invite: other.invite }, now));
  }
  assert.deepEqual(room, before);
  const another = apply(room, null, form, now);
  assert.ok(another.waiting);
  assert.equal(another.done | another.visits, 0);
  assert.equal(another.reported, false);
});

test('申請時・作成時に本人ID、認可状態、既存の進捗を持ち込めない', () => {
  const { room, leader } = fixture();
  for (const field of [{ id: leader.id }, { secret: leader.secret }, { leader: true },
    { waiting: false }, { done: 7 }, { stage: 2 }, { visits: 15 }, { reported: true }]) {
    denied(room, 403, () => create({ name: '代表', theme: 0, ...field }, now));
    denied(room, 403, () => apply(room, null, { name: '申請', invite: room.invite, ...field }, now));
  }
  denied(room, 403, () => apply(room, null, { name: '申請', invite: room.invite, theme: 2 }, now));
  for (const theme of [-1, 3, '0', 1.1]) denied(room, 400, () => create({ name: '代表', theme }, now));
  for (const name of [' ', '1234567890123', '<b>', '制御\u0000文字', null]) {
    denied(room, 400, () => create({ name, theme: 1 }, now));
    denied(room, 400, () => ask(room, name));
  }
});

test('承認前は本人の申請状態だけを見られ、チーム操作・位置共有・他人の取下げはできない', () => {
  const team = fixture();
  const { room, member, pending } = team;
  const another = ask(room, '二人目');
  const online = new Set([member.id, pending.id]);
  const positions = new Map([[member.id, position(room, member.id, point, now)]]);
  assert.deepEqual(project(room, pending.id, now, online, positions),
    { status: 'waiting', name: pending.name, me: pending.id, code: pending.code });
  for (const data of protectedActions(team).filter(d => d.type !== 'withdraw')) {
    denied(room, 403, () => change(room, pending.id, data, now));
  }
  for (const data of [point, stop]) denied(room, 403, () => position(room, pending.id, data, now));
  denied(room, 403, () => change(room, pending.id, { type: 'withdraw', id: another.id }, now));
  change(room, pending.id, { type: 'withdraw' }, now);
  assert.ok(room.people.includes(another));
  inaccessible(team, pending);
});

test('代表だけに招待と有効な申請一覧を返し、共有情報からセッション・対話方法を除く', () => {
  const { room, leader, member, pending, foreign } = fixture();
  change(room, member.id, solve(0, 'talk'), now);
  change(room, member.id, { type: 'stamp', site: 3 }, now);
  change(room, leader.id, { type: 'stage', stage: 1 }, now);
  const online = new Set([member.id, foreign.id, pending.id]);
  const positions = new Map([...online].map(id => [id, { lat: 40.41, lng: 141.72, until: now + minute, socket: '非公開' }]));
  const view = id => project(room, id, now, online, positions);
  const admin = view(leader.id);
  assert.equal(admin.leader, true);
  assert.equal(admin.invite, room.invite);
  assert.deepEqual(admin.pending, [{ id: pending.id, name: pending.name, code: pending.code }]);
  const participant = view(member.id);
  for (const k of ['invite', 'inviteUntil', 'pending', 'code', 'secret']) assert.ok(!(k in participant));
  assert.equal(participant.leader, false);
  assert.equal(participant.talked, 1);
  assert.equal(admin.talked, 0);
  assert.deepEqual(admin.members, participant.members);
  assert.deepEqual(admin.members, [
    { id: leader.id, name: leader.name, done: 0, visits: 0, stage: 1, reported: false, online: false, location: null },
    { id: member.id, name: member.name, done: 1, visits: 8, stage: 0, reported: false,
      online: true, location: { lat: 40.41, lng: 141.72, until: now + minute } },
  ]);
  for (const p of room.people) {
    for (const viewer of [admin, participant]) assert.ok(!JSON.stringify(viewer).includes(p.secret));
  }
});

test('仲間は承認・拒否・招待再発行・除外・解散・申請取下げができない', () => {
  const { room, member, leader, pending } = fixture();
  for (const data of [
    { type: 'approve', id: pending.id }, { type: 'reject', id: pending.id },
    { type: 'kick', id: leader.id }, { type: 'rotate' }, close,
    { type: 'withdraw' }, { type: 'withdraw', id: pending.id },
  ]) denied(room, 403, () => change(room, member.id, data, now));
});

test('代表が申請を個別に承認・拒否できる。別チーム、誤った状態、自分は対象にできない', () => {
  const team = fixture();
  const { room, leader, member, pending, foreign } = team;
  const another = ask(room, '承認対象');
  for (const type of ['approve', 'reject', 'kick']) {
    denied(room, 404, () => change(room, leader.id, { type, id: foreign.id }, now));
    denied(room, 403, () => change(room, leader.id, { type, id: leader.id }, now));
    const id = type === 'kick' ? pending.id : member.id;
    denied(room, 403, () => change(room, leader.id, { type, id }, now));
  }
  denied(room, 403, () => change(room, leader.id, { type: 'withdraw' }, now));
  change(room, leader.id, { type: 'approve', id: another.id }, now);
  assert.equal(project(room, another.id, now).status, 'member');
  change(room, leader.id, { type: 'reject', id: pending.id }, now);
  inaccessible(team, pending);
  assert.deepEqual(project(room, leader.id, now).pending, []);
});

test('招待は10分ちょうどで失効し、清掃前の申請や接続も使えなくなる', () => {
  const team = fixture();
  const { room, leader, pending, member } = team;
  const last = ask(room, '期限直前', inviteEnd - 1);
  assert.equal(project(room, leader.id, inviteEnd - 1).invite, room.invite);
  assert.equal(project(room, last.id, inviteEnd - 1).status, 'waiting');
  denied(room, 404, () => ask(room, '期限後', inviteEnd));
  denied(room, 404, () => change(room, leader.id, { type: 'approve', id: pending.id }, inviteEnd));
  inaccessible(team, pending, inviteEnd);
  const view = project(room, leader.id, inviteEnd);
  assert.equal(view.invite, null);
  assert.deepEqual(view.pending, []);
  assert.deepEqual(expire(room, inviteEnd).people, [leader, member]);
  assert.equal(room.invite, null);
  assert.equal(project(room, member.id, inviteEnd).status, 'member');
});

test('招待再発行で旧QRと全旧申請を無効化し、既存参加者は維持する', () => {
  const team = fixture();
  const { room, leader, pending, member } = team;
  const extra = ask(room, '再発行前');
  const invite = room.invite;
  change(room, leader.id, { type: 'rotate' }, now + minute);
  assert.notEqual(room.invite, invite);
  assert.equal(room.inviteUntil, inviteEnd + minute);
  assert.deepEqual(room.people, [leader, member]);
  denied(room, 404, () => apply(room, null, { invite, name: '旧QR' }, now + minute));
  for (const old of [pending, extra]) inaccessible(team, old, now + minute);
  assert.equal(ask(room, '新QR', now + minute).waiting, true);
  change(room, leader.id, { type: 'rotate' }, roomEnd - minute);
  assert.equal(room.inviteUntil, roomEnd);
});

test('代表も参加者も他人の位置・進捗・発表・退出を操作できず、一覧出力や代表譲渡もできない', () => {
  const { room, leader, member, pending, foreign } = fixture();
  change(room, leader.id, solve(0), now);
  change(room, member.id, solve(1), now);
  for (const [self, other] of [[leader, member], [member, leader]]) {
    for (const field of [{ id: other.id }, { id: foreign.id }, { secret: other.secret },
      { leader: true }, { done: 7 }, { reported: true }, { theme: 1 }]) {
      for (const data of [{ type: 'stage', stage: 2 }, { type: 'stamp', site: 0 },
        solve(2), { type: 'report' }, { type: 'leave' }]) {
        denied(room, 403, () => change(room, self.id, { ...data, ...field }, now));
      }
      for (const data of [point, stop]) {
        denied(room, 403, () => position(room, self.id, { ...data, ...field }, now));
      }
    }
    for (const type of ['export', 'list', 'transfer', 'point', 'unknown']) {
      denied(room, 403, () => change(room, self.id, { type }, now));
    }
  }
  for (const data of [close, { type: 'rotate' }, { type: 'approve', id: pending.id },
    { type: 'reject', id: pending.id }, { type: 'kick', id: member.id }]) {
    denied(room, 403, () => change(room, leader.id, { ...data, secret: member.secret }, now));
  }
});

test('本人の進捗と印だけ更新し、重複した印や課題は二重計上しない', () => {
  const { room, member, leader } = fixture();
  for (const [self, other] of [[leader, member], [member, leader]]) {
    const before = structuredClone(other);
    for (const stage of [0, 1, 2, 3, -1]) {
      change(room, self.id, { type: 'stage', stage }, now);
      assert.equal(self.stage, stage);
    }
    for (const site of [0, 1, 2, 3, 0]) change(room, self.id, { type: 'stamp', site }, now);
    assert.equal(self.visits, 15);
    assert.equal(self.done, 0);
    change(room, self.id, solve(2, 'talk'), now);
    change(room, self.id, solve(2, 'talk'), now);
    change(room, self.id, solve(1, 'read'), now);
    assert.equal(self.done, 6);
    assert.equal(self.stage, 1);
    assert.equal(self.talked, 4);
    assert.deepEqual(other, before);
  }
});

test('画面・地点・回答形式を検証し、テーマに合わない解答では課題を達成できない', () => {
  const { room, leader, member } = fixture();
  for (const self of [leader, member]) {
    for (const stage of [-2, 4, 0.5, '1']) {
      denied(room, 400, () => change(room, self.id, { type: 'stage', stage }, now));
    }
    for (const site of [-1, 4, 0.5, '2']) {
      denied(room, 400, () => change(room, self.id, { type: 'stamp', site }, now));
    }
    for (const field of [{ site: 3 }, { site: -1 }, { site: '1' }, { method: 'skip' },
      { answer: 314 }, { answer: '315' }, { answer: '3141' }]) {
      denied(room, 400, () => change(room, self.id, { ...solve(0), ...field }, now));
    }
    denied(room, 422, () => change(room, self.id, { ...solve(0), answer: '111' }, now));
  }
  const second = create({ theme: 1, name: '別テーマ' }, now);
  denied(second.room, 422, () => change(second.room, second.member.id, solve(0), now));
});

test('2人以上・全員の課題達成・班で2地点を満たして発表でき、全員の振り返りで達成となる', () => {
  const { room, member, leader, pending } = fixture();
  const report = { type: 'report' };
  const locked = () => {
    assert.equal(score(room).ready, false);
    for (const p of [member, leader]) denied(room, 403, () => change(room, p.id, report, now));
  };
  locked();
  change(room, member.id, solve(0), now);
  change(room, leader.id, solve(0), now);
  locked();
  change(room, member.id, solve(1), now);
  assert.deepEqual(score(room), { covered: 3, ready: true, cleared: false });
  change(room, leader.id, report, now);
  assert.equal(member.reported, false);
  assert.equal(score(room).cleared, false);
  change(room, member.id, report, now);
  for (const p of [leader, member]) {
    const view = project(room, p.id, now);
    assert.ok(view.cleared && view.ready);
    assert.ok(view.members.every(m => m.reported && m.stage === 3));
  }
  change(room, leader.id, { type: 'approve', id: pending.id }, now);
  locked();
  assert.equal(score(room).cleared, false);
  denied(room, 403, () => change(room, pending.id, report, now));
});

test('代表1人では2地点を達成しても発表できない', () => {
  const { room, member: leader } = roomFor('ひとり');
  change(room, leader.id, solve(1), now);
  change(room, leader.id, solve(2), now);
  assert.deepEqual(score(room), { covered: 6, ready: false, cleared: false });
  denied(room, 403, () => change(room, leader.id, { type: 'report' }, now));
});

test('位置は本人の概略座標のみ。オンラインかつ最終更新から60秒未満の最新位置だけを共有する', () => {
  const { room, leader, member } = fixture();
  const before = structuredClone(room);
  for (const [self, peer] of [[leader, member], [member, leader]]) {
    const loc = position(room, self.id, point, now);
    assert.deepEqual(loc, { lat: 40.4101, lng: 141.7156, until: now + minute });
    const positions = new Map([[self.id, loc]]);
    const online = new Set([self.id, peer.id]);
    const read = (viewer, time) => project(room, viewer.id, time, online, positions)
      .members.find(p => p.id === self.id).location;
    for (const viewer of [self, peer]) {
      assert.deepEqual(read(viewer, now + minute - 1), loc);
      assert.equal(read(viewer, now + minute), null);
    }
    online.delete(self.id);
    assert.equal(read(peer, now), null);
    online.add(self.id);
    const updated = position(room, self.id, { ...point, lng: 141.71779, at: now + 20 }, now + 20);
    positions.set(self.id, updated);
    assert.deepEqual(read(peer, now + 20), { lat: 40.4101, lng: 141.7178, until: now + minute + 20 });
    assert.equal(position(room, self.id, stop, now + 30), null);
    positions.delete(self.id);
    assert.equal(read(peer, now + 30), null);
    assert.deepEqual(room, before);
  }
});

test('位置共有で不正な送信形式・座標・時刻を拒否し、遅延や時計のずれで有効期限が延びない', () => {
  const { room, member } = fixture();
  const send = data => position(room, member.id, data, now);
  denied(room, 403, () => send({ ...point, type: 'stage' }));
  denied(room, 403, () => send(null));
  for (const field of [{ lat: 91 }, { lng: -181 }, { lat: NaN }, { lng: Infinity },
    { lat: '40' }, { lng: '141' }, { lat: null }, { lng: null }, { at: now + 0.5 },
    { at: undefined }, { at: now - minute }, { at: now + 5001 }]) {
    denied(room, 400, () => send({ ...point, ...field }));
  }
  assert.equal(send({ ...point, at: now - minute + 1 }).until, now + 1);
  assert.equal(send({ ...point, at: now + 5000 }).until, now + minute);
});

for (const type of ['leave', 'kick']) {
  test((type === 'leave' ? '参加者の退出' : '代表による除外') + 'で本人の情報と権限が失われ、再申請しても復元しない', () => {
    const team = fixture();
    const { room, leader, member } = team;
    change(room, leader.id, solve(0), now);
    change(room, member.id, solve(1), now);
    change(room, member.id, { type: 'stamp', site: 3 }, now);
    for (const p of [leader, member]) change(room, p.id, { type: 'report' }, now);
    const online = new Set([leader.id, member.id]);
    const positions = new Map([[member.id, position(room, member.id, point, now)]]);
    if (type === 'leave') change(room, member.id, { type }, now);
    else change(room, leader.id, { type, id: member.id }, now);
    inaccessible(team, member);
    assert.ok(!room.people.some(p => p.id === member.id));
    assert.ok(!JSON.stringify(room).includes(member.secret));
    const view = project(room, leader.id, now, online, positions);
    assert.deepEqual(view.members.map(p => p.id), [leader.id]);
    assert.deepEqual(score(room), { covered: 1, ready: false, cleared: false });
    const again = apply(room, member.secret, { invite: room.invite, name: member.name }, now);
    assert.ok(again.waiting);
    assert.notEqual(again.id, member.id);
    assert.notEqual(again.secret, member.secret);
    assert.equal(again.done | again.visits, 0);
    assert.equal(again.reported, false);
    inaccessible(team, member);
  });
}

test('代表の退出は明示確認付きの終了だけ。終了後は申請・閲覧・更新が全員に対して失効する', () => {
  const team = fixture();
  const { room, leader, member, pending } = team;
  denied(room, 403, () => change(room, leader.id, { type: 'leave' }, now));
  for (const confirm of [undefined, false, 1, 'true', null]) {
    denied(room, 403, () => change(room, leader.id, { type: 'close', confirm }, now));
  }
  assert.equal(change(room, leader.id, close, now), 'close');
  // The worker handles the signal by deleting the room.
  const removed = { ...team, room: null };
  for (const p of [leader, member, pending]) inaccessible(removed, p);
  denied(null, 404, () => apply(null, null, { invite: room.invite, name: '再申請' }, now));
  assert.equal(expire(null, now), null);
});

test('作成から12時間ちょうどで清掃前のセッションや接続を含め全員の権限が失効する', () => {
  const team = fixture();
  const { room, leader, member } = team;
  change(room, leader.id, { type: 'rotate' }, roomEnd - minute);
  const last = ask(room, '期限直前', roomEnd - 1);
  assert.equal(expire(room, roomEnd - 1), room);
  for (const p of [leader, member, last]) {
    assert.equal(authenticate(room, p.secret, roomEnd - 1).id, p.id);
    assert.equal(project(room, p.id, roomEnd - 1).me, p.id);
    inaccessible(team, p, roomEnd);
  }
  denied(room, 404, () => ask(room, '期限後', roomEnd));
  assert.equal(expire(room, roomEnd), null);
});

test('チームの期限と招待の有効性は別々に検証し、期限情報に不整合があっても参加できない', () => {
  const { room } = fixture();
  const ended = { ...room, inviteUntil: roomEnd + minute };
  denied(ended, 404, () => ask(ended, '終了後', roomEnd));
  for (const invite of [null, '', '不正']) {
    const revoked = { ...room, invite };
    denied(revoked, 404, () => ask(revoked, '失効後'));
  }
});
