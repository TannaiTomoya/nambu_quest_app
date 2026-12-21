// docs/authorization.md「またね絵はがきと再会チーム」。
// 拒否時はステータスと、別人のデータを含む部屋全体が変更されないことを検証。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Denied, create, apply, authenticate, change, expire, project, position } from '../team/room.mjs';
import { onRequest as camp } from '../functions/team.js';
import { onRequest as reunion } from '../functions/reunion.js';

const now = Date.UTC(2026, 11, 21, 1); // 12月21日 10時 JST
const hour = 3_600_000;
const life = 180 * 24 * hour;
const inviteLife = 600_000;
const suggestion = { type: 'suggest', site: 0, date: '2027-01-23', time: '13:30', remote: false };
const card = { type: 'card', site: 2, stamp: 'plain' };
const close = { type: 'close', confirm: true };
const point = { type: 'point', lat: 40.41, lng: 141.72, at: now };
const approve = id => ({ type: 'approve', id });
const vote = (id, value = 'yes') => ({ type: 'vote', id, vote: value });
const finalize = id => ({ type: 'finalize', id });
const pick = (round, value = 0) => ({ type: 'pick', round, pick: value });
const present = round => ({ type: 'present', round });
const reopen = round => ({ type: 'reopen', round });

function fixture(isReunion = true) {
  const { room, member: leader } = create({ type: 'create', name: '代表',
    ...(!isReunion && { theme: 1 }) }, now, isReunion);
  const join = (name, invite = room.invite, at = now) => apply(room, null, { type: 'apply', name, invite }, at);
  const act = (p, op, at = now) => change(room, p.id, op, at);
  const see = (p, at = now) => project(room, p.id, at);
  const admit = name => {
    const p = join(name);
    act(leader, approve(p.id));
    return p;
  };
  const peer = admit('仲間');
  const waiting = join('申請者');
  const deny = (p, op, status = 403, at = now) => denied(room, status, () => act(p, op, at));
  return { room, leader, peer, waiting, act, see, join, admit, deny };
}

function denied(room, status, run) {
  const before = structuredClone(room);
  assert.throws(run, e => e instanceof Denied && e.status === status);
  assert.deepEqual(room, before);
}

function plan(team, proposer = team.peer) {
  const { act, see } = team;
  act(proposer, suggestion);
  const proposal = see(proposer).proposals.at(-1);
  assert.equal(proposal.author, proposer.id);
  return proposal.id;
}

function fix(team, voters = [team.leader, team.peer]) {
  const { act, see, leader } = team;
  const id = plan(team);
  for (const p of voters) act(p, vote(id));
  act(leader, finalize(id));
  return see(leader).fixed.id;
}

function protectedActions({ waiting, peer }, id, round) {
  return [
    card, { ...card, stamp: null }, suggestion, vote(id), vote(id, null), { type: 'retract', id },
    finalize(id), reopen(round), pick(round), present(round), approve(waiting.id),
    { type: 'reject', id: waiting.id }, { type: 'kick', id: peer.id }, { type: 'rotate' },
    { type: 'leave' }, close,
  ];
}

function inaccessible(team, p, at = now) {
  const { room, see, deny } = team;
  denied(room, 404, () => authenticate(room, p.secret, at));
  denied(room, 404, () => see(p, at));
  for (const op of [...protectedActions(team, room?.proposals?.[0]?.id, room?.fixed?.id), { type: 'withdraw' }]) {
    deny(p, op, 404, at);
  }
  denied(room, 404, () => position(room, p.id, point, at));
}

test('再会班は別の端末認証で作られ、招待・申請・承認は本人と代表に限定する', () => {
  const team = fixture();
  const { room, leader, peer, waiting, see, act, deny, join } = team;
  assert.equal(room.expires, now + life);
  assert.equal(room.inviteUntil, now + inviteLife);
  assert.deepEqual(see(leader).proposals, []);
  assert.equal(see(leader).fixed, null);
  assert.equal(see(leader).invite, room.invite);
  assert.deepEqual(see(leader).pending, [{ id: waiting.id, name: waiting.name, code: waiting.code }]);
  for (const key of ['invite', 'pending', 'secret', 'code']) assert.ok(!(key in see(peer)));
  for (const p of room.people) {
    assert.ok(!JSON.stringify(see(leader)).includes(p.secret));
    assert.ok(!JSON.stringify(see(peer)).includes(p.secret));
    const before = structuredClone(room);
    const repeat = apply(room, p.secret, { name: '別名', invite: room.invite }, now);
    assert.equal(repeat.id, p.id);
    assert.deepEqual(room, before);
  }
  denied(room, 401, () => authenticate(room, null, now));
  for (const invalid of [room.invite, waiting.id, waiting.code, peer.id]) {
    denied(room, 404, () => authenticate(room, invalid, now));
  }
  for (const extra of [{ id: leader.id }, { leader: true }, { cards: { 1: 'again' } }, { proposals: [] },
    { fixed: {} }, { expires: now + 2 * life }, { location: point }, { waiting: false }]) {
    denied(room, 403, () => create({ type: 'create', name: '代表', ...extra }, now, true));
    denied(room, 403, () => apply(room, null, { invite: room.invite, name: '申請', ...extra }, now));
  }
  for (const op of [approve(waiting.id), { type: 'reject', id: waiting.id }, { type: 'kick', id: leader.id },
    { type: 'rotate' }, { type: 'withdraw' }, close]) deny(peer, op);
  for (const op of [{ type: 'leave' }, { type: 'withdraw' }, { type: 'close' }, { ...close, confirm: 'true' }]) {
    deny(leader, op);
  }
  const cancelled = join('取下げ');
  deny(waiting, { type: 'withdraw', id: cancelled.id });
  act(cancelled, { type: 'withdraw' });
  inaccessible(team, cancelled);
  act(leader, { type: 'reject', id: waiting.id });
  inaccessible(team, waiting);
  const oldKey = room.invite;
  const old = join('古い申請');
  act(leader, { type: 'rotate' });
  inaccessible(team, old);
  denied(room, 404, () => join('旧リンク', oldKey));
  const fresh = join('新しい申請');
  inaccessible(team, fresh, now + inviteLife);
  denied(room, 404, () => join('期限切れ', room.invite, now + inviteLife));
  expire(room, now + inviteLife);
  assert.deepEqual(room.people, [leader, peer]);
  assert.equal(see(peer, now + inviteLife).status, 'member');
});

for (const isReunion of [true, false]) {
  test((isReunion ? '再会班' : '町巡り班') + 'の絵はがきは本人が選んだ地点と消印だけを共有し、本人だけが取り下げられる', () => {
    const team = fixture(isReunion);
    const { room, leader, peer, waiting, act, see, deny } = team;
    const shown = (viewer, owner) => see(viewer).members.find(p => p.id === owner.id).cards ?? {};
    assert.equal(room.expires, now + (isReunion ? life : 12 * hour));
    assert.deepEqual(shown(leader, peer), {});
    for (const [self, other] of [[leader, peer], [peer, leader]]) {
      act(self, card);
      act(self, { ...card, site: 0, stamp: 'again' });
      assert.deepEqual(shown(other, self), { 0: 'again', 2: 'plain' });
      act(self, { ...card, stamp: 'again' });
      assert.equal(shown(other, self)[2], 'again');
      assert.deepEqual(shown(other, other), {});
      assert.deepEqual(see(waiting), { status: 'waiting', me: waiting.id, name: waiting.name, code: waiting.code });
      for (const stamp of ['again', null]) {
        const op = { ...card, stamp };
        deny(waiting, op);
        for (const extra of [{ id: self.id }, { member: self.id }, { leader: true }, { text: '自由記述' }, { lat: 40 }]) {
          deny(other, { ...op, ...extra });
        }
      }
      for (const bad of [{ site: -1 }, { site: 3 }, { site: '1' }, { site: '__proto__' },
        { stamp: '自由記述' }, { stamp: 1 }, { stamp: ['plain'] }]) deny(self, { ...card, ...bad }, 400);
      act(self, { ...card, stamp: null });
      assert.deepEqual(shown(other, self), { 0: 'again' });
      act(self, { ...card, site: 0, stamp: null });
      assert.deepEqual(shown(other, self), {});
    }
    act(peer, card);
    act(peer, { type: 'leave' });
    inaccessible(team, peer);
    assert.equal(see(leader).members.length, 1);
    assert.ok(!JSON.stringify(room).includes('plain'));
  });
}

test('申請中は自分の確認コードだけを受け取る。別班や町巡りの認証・申請・操作は再会班に持ち込めない', () => {
  const team = fixture();
  const { room, leader, peer, waiting, see, act, deny, join } = team;
  act(leader, card);
  const id = plan(team);
  act(peer, vote(id));
  const pending = () => {
    assert.deepEqual(see(waiting), { status: 'waiting', me: waiting.id, name: waiting.name, code: waiting.code });
    for (const op of protectedActions(team, id, room.fixed?.id)) deny(waiting, op);
  };
  pending();
  act(leader, vote(id));
  act(leader, finalize(id));
  act(leader, pick(room.fixed.id));
  pending();
  for (const other of [fixture(), fixture(false)]) {
    for (const p of [other.leader, other.peer, other.waiting]) inaccessible(team, p);
    denied(room, 404, () => join('別の招待', other.room.invite));
    inaccessible(other, leader);
    if (!other.room.reunion) {
      const campView = other.see(other.leader);
      assert.equal('proposals' in campView || 'fixed' in campView, false);
      for (const op of [suggestion, vote(id), finalize(id), { type: 'retract', id },
        pick(room.fixed.id), present(room.fixed.id), reopen(room.fixed.id)]) other.deny(other.leader, op);
    }
  }
});

test('再会班は位置を受信・配信せず、町巡りの進捗や名簿の外部出力も受け付けない', () => {
  const { room, leader, peer, waiting, deny } = fixture();
  for (const self of [leader, peer, waiting]) {
    for (const data of [point, { type: 'point', lat: null, lng: null }]) {
      denied(room, 403, () => position(room, self.id, data, now));
    }
    for (const op of [point, { type: 'stamp', site: 1 }, { type: 'stage', stage: 1 }, { type: 'report' },
      { type: 'solve', site: 0, method: 'read', answer: '314' }, { type: 'export' }, { type: 'list' }]) deny(self, op);
  }
  const online = new Set([leader.id, peer.id]);
  const positions = new Map([[peer.id, { lat: 40, lng: 141, until: now + hour }]]);
  for (const p of [leader, peer]) {
    const state = project(room, p.id, now, online, positions);
    assert.deepEqual(state.members, [leader, peer].map(({ id, name }) => ({ id, name })));
    for (const key of ['theme', 'location', 'talked', 'covered', 'ready']) assert.ok(!(key in state));
  }
});

test('承認された全員が候補と出欠を見られる。代表も他人の撤回・回答・取消はできない', () => {
  const team = fixture();
  const { leader, peer, act, see, deny } = team;
  const foreign = plan(fixture());
  for (const [self, other] of [[peer, leader], [leader, peer]]) {
    const id = plan(team, self);
    assert.deepEqual(see(other).proposals, [
      { id, author: self.id, site: 0, date: suggestion.date, time: suggestion.time, remote: false, votes: {} },
    ]);
    for (const field of [{ author: other.id }, { votes: { [other.id]: 'yes' } }, { id }, { name: '追加' }]) {
      deny(self, { ...suggestion, ...field });
    }
    for (const op of [vote(foreign), finalize(foreign), { type: 'retract', id: foreign }]) deny(leader, op, 404);
    deny(other, { type: 'retract', id });
    deny(self, { type: 'retract', id, author: other.id });
    act(other, vote(id, 'maybe'));
    for (const value of ['yes', 'no', 'maybe', null]) {
      act(self, vote(id, value));
      const votes = see(other).proposals[0].votes;
      assert.deepEqual(votes, { [other.id]: 'maybe', ...(value && { [self.id]: value }) });
      for (const field of [{ member: other.id }, { userId: other.id }, { votes: {} }]) {
        deny(self, { ...vote(id, value), ...field });
      }
    }
    for (const bad of [false, '参加', ['yes'], 1]) deny(self, vote(id, bad), 400);
    act(self, { type: 'retract', id });
    assert.deepEqual(see(other).proposals, []);
    deny(self, vote(id), 404);
  }
});

test('候補は定型の3地点、会い方、日本時間の未来かつ班の期限前のみ。過去の提案は確定できない', () => {
  const { leader, peer, act, see, deny } = fixture();
  for (const extra of [{ site: 3 }, { site: -1 }, { site: '1' }, { remote: 'false' }, { date: '2027-02-29' },
    { date: '2026-12-21', time: '10:00' }, { date: '2027-06-19', time: '10:00' }, { date: '2027-1-01' },
    { time: '23:60' }, { time: '24:00' }, { time: ['11:00'] }, { date: [suggestion.date] }]) {
    deny(peer, { ...suggestion, ...extra }, 400);
  }
  act(leader, { ...suggestion, site: 2, date: '2027-06-19', time: '09:59' });
  act(peer, { ...suggestion, site: 1, date: '2026-12-21', time: '10:01', remote: true });
  const [later, soon] = see(peer).proposals;
  assert.equal(soon.remote, true);
  for (const p of [leader, peer]) {
    act(p, vote(soon.id));
    act(p, vote(later.id));
  }
  deny(leader, finalize(soon.id), 400, now + 60_000);
  act(leader, finalize(later.id), now + 60_000);
  assert.equal(see(peer).fixed.proposal, later.id);
});

test('代表は参加可2人から確定でき、確定中は提案・撤回・出欠変更ができない。解除すると札と発表をリセットする', () => {
  const team = fixture();
  const { leader, peer, act, see, deny, admit } = team;
  const third = admit('三人目');
  const id = plan(team);
  const other = plan(team, leader);
  for (const op of [pick(id), present(id), reopen(id)]) deny(leader, op);
  deny(leader, finalize(id));
  act(leader, vote(id));
  act(leader, vote(id));
  for (const value of ['no', 'maybe', null]) {
    act(peer, vote(id, value));
    deny(leader, finalize(id));
  }
  act(peer, vote(id));
  act(third, vote(id, 'maybe'));
  deny(peer, finalize(id));
  deny(leader, { ...finalize(id), players: [third.id] });
  act(leader, finalize(id));
  const round = see(leader).fixed;
  assert.deepEqual(new Set(round.players), new Set([leader.id, peer.id]));
  assert.equal(round.proposal, id);
  for (const self of [leader, peer]) {
    for (const op of [suggestion, vote(id, 'no'), vote(other, null), { type: 'retract', id },
      { type: 'retract', id: other }, finalize(id)]) deny(self, op);
    act(self, pick(round.id, 2));
  }
  act(peer, present(round.id));
  deny(peer, reopen(round.id));
  deny(leader, { ...reopen(round.id), id: peer.id });
  act(leader, reopen(round.id));
  assert.equal(see(peer).fixed, null);
  act(leader, finalize(id));
  const again = see(peer).fixed;
  assert.notEqual(again.id, round.id);
  assert.deepEqual(again.picks, {});
  assert.deepEqual(again.reported, []);
  assert.equal(again.cleared, false);
  for (const op of [reopen(round.id), pick(round.id), present(round.id)]) deny(leader, op, 404);
});

test('札と発表は確定時に参加可の本人だけ。全員選択までは他人の札を秘匿し、全員の発表で達成', () => {
  const team = fixture();
  const { leader, peer, act, see, deny, admit } = team;
  const second = admit('参加者2');
  const third = admit('参加者3');
  const players = [peer, second, third];
  const round = fix(team, players);
  const late = admit('確定後の仲間');
  for (const observer of [leader, late]) deny(observer, pick(round));
  for (const value of [-1, 3, 0.5, '2']) deny(peer, pick(round, value), 400);
  const everyone = [...players, leader, late];
  const picks = {};
  for (const [index, self] of players.entries()) {
    for (const viewer of everyone) {
      const state = see(viewer).fixed;
      assert.equal(state.revealed, false);
      assert.equal(state.cleared, false);
      assert.deepEqual(state.picks, Object.hasOwn(picks, viewer.id) ? { [viewer.id]: picks[viewer.id] } : {});
      assert.deepEqual(new Set(state.picked), new Set(Object.keys(picks)));
      deny(viewer, present(round));
    }
    deny(self, { ...pick(round), id: leader.id });
    act(self, pick(round, index));
    picks[self.id] = index;
    deny(self, pick(round, (index + 1) % 3));
  }
  for (const viewer of everyone) {
    const state = see(viewer).fixed;
    assert.equal(state.revealed, true);
    assert.deepEqual(state.picks, picks);
    assert.equal(state.cleared, false);
  }
  for (const observer of [leader, late]) deny(observer, present(round));
  for (const [index, self] of players.entries()) {
    deny(self, { ...present(round), id: leader.id });
    act(self, present(round));
    deny(self, present(round));
    for (const viewer of everyone) {
      const state = see(viewer).fixed;
      assert.equal(state.reported.length, index + 1);
      assert.equal(state.cleared, index + 1 === players.length);
    }
  }
});

for (const type of ['leave', 'kick']) {
  test((type === 'leave' ? '退出' : '除外') + 'でその人の絵はがき・提案・回答・札・発表を消し、残る2人の確定予定は保つ', () => {
    const team = fixture();
    const { room, leader, peer, admit, act, see } = team;
    const third = admit('残る仲間');
    const personal = plan(team);
    const byLeader = plan(team, leader);
    act(peer, vote(byLeader, 'maybe'));
    act(peer, card);
    const round = fix(team, [leader, peer, third]);
    for (const p of [leader, peer, third]) act(p, pick(round, 1));
    act(peer, present(round));
    if (type === 'leave') act(peer, { type });
    else act(leader, { type, id: peer.id });
    inaccessible(team, peer);
    const view = see(leader);
    for (const value of [peer.id, peer.secret, personal, 'plain']) assert.ok(!JSON.stringify(room).includes(value));
    assert.equal(view.fixed.id, round);
    assert.deepEqual(view.fixed.players, [leader.id, third.id]);
    assert.deepEqual(view.fixed.picks, { [leader.id]: 1, [third.id]: 1 });
    assert.deepEqual(view.fixed.reported, []);
    const confirmed = view.proposals.find(p => p.id === view.fixed.proposal);
    assert.ok(confirmed);
    assert.equal(confirmed.author, null);
    const back = admit(peer.name);
    assert.notEqual(peer.id, back.id);
    assert.equal(see(back).members.find(p => p.id === back.id).cards, undefined);
    team.deny(back, present(round));
    if (type === 'leave') act(third, { type });
    else act(leader, reopen(round));
    assert.equal(see(leader).fixed, null);
    assert.deepEqual(see(leader).proposals.map(p => p.id), [byLeader]);
  });
}

test('解散または180日後は清掃前の接続やセッションからも一切閲覧・変更できない', () => {
  const team = fixture();
  const { leader, peer, room, act, join, see } = team;
  const round = fix(team);
  act(peer, pick(round));
  act(leader, card);
  const end = now + life;
  act(leader, { type: 'rotate' }, end - 120_000);
  assert.equal(room.inviteUntil, end);
  const last = join('直前', room.invite, end - 1);
  for (const p of [leader, peer, last]) {
    assert.equal(see(p, end - 1).me, p.id);
    inaccessible(team, p, end);
  }
  assert.equal(expire(room, end), null);
  assert.equal(act(leader, close, end - 1), 'close');
});

const key = 'a'.repeat(32);
const session = 'b'.repeat(64);
const cookie = (prefix, id = key) => '__Secure-' + prefix + '-' + id + '=' + session;
async function gate(handler, { op, socket, headers, key: room = key } = {}) {
  const origin = 'https://test.invalid';
  const path = handler === reunion ? '/reunion' : '/team';
  const request = new Request(origin + path + (socket ? '?room=' + room : ''), {
    headers: { Origin: origin, 'Content-Type': 'application/json', ...(socket && { Upgrade: 'websocket' }), ...headers },
    method: socket ? 'GET' : 'POST',
    body: socket ? undefined : JSON.stringify({ type: 'status', room, ...op }),
  });
  let sent;
  const env = { ROOMS: { idFromName: s => s, get: name => ({ fetch(url, init) {
    sent = { name, headers: init.headers, body: init.body && JSON.parse(init.body) };
    return new Response('');
  } }) } };
  const { status } = await handler({ request, env });
  if (status !== 200) assert.equal(sent, undefined);
  return { status, sent };
}

test('再会班の全入口は未認証401、別班404。町巡りのCookieや偽装ヘッダーではHTTP・WebSocketに入れない', async () => {
  const team = fixture();
  const other = 'c'.repeat(32);
  const operations = [...protectedActions(team, key, key), { type: 'withdraw' }, { type: 'status' }];
  for (const [handler, prefix, foreign] of [[camp, 'nambu', 'reunion'], [reunion, 'reunion', 'nambu']]) {
    const fake = { 'X-Team-Session': 'd'.repeat(64), 'X-Team-Key': other, 'X-Reunion': handler === camp ? '1' : '0' };
    for (const op of [...operations, null]) {
      const invoke = headers => gate(handler, { op, socket: !op, headers });
      assert.equal((await invoke(fake)).status, 401);
      assert.equal((await invoke({ Cookie: cookie(prefix, other) })).status, 404);
      assert.equal((await invoke({ Cookie: cookie(foreign) })).status, 401);
      assert.equal((await invoke({ Cookie: cookie(prefix).slice(0, -1) })).status, 404);
      assert.equal((await invoke({ Cookie: cookie(prefix), Origin: 'https://other.invalid' })).status, 403);
      const { sent, status } = await invoke({ ...fake, Cookie: cookie(prefix) });
      assert.equal(status, 200);
      assert.equal(sent.name, handler === camp ? key : 'reunion:' + key);
      assert.equal(sent.headers.get('x-team-key'), key);
      assert.equal(sent.headers.get('x-team-session'), session);
      assert.equal(sent.headers.get('x-reunion'), handler === camp ? null : '1');
      assert.equal(sent.headers.get('upgrade'), op ? null : 'websocket');
      assert.equal(sent.headers.get('cookie'), null);
      if (op) assert.deepEqual(sent.body, op);
    }
  }
  const made = await gate(reunion, { op: { type: 'create', name: '代表' }, headers: { Cookie: cookie('reunion') } });
  assert.match(made.sent.name, /^reunion:[a-f0-9]{32}$/);
  assert.notEqual(made.sent.name, 'reunion:' + key);
  assert.equal(made.sent.headers.get('x-team-session'), null);
  const applied = await gate(reunion, { op: { type: 'apply', invite: other, name: '仲間' } });
  assert.equal(applied.sent.name, 'reunion:' + key);
  assert.equal(applied.sent.headers.get('x-team-session'), null);
});

// Cloudflare の実行環境だけを差し替え、Worker 本体の永続化、配信、再起動を確認する。
test('再会班のWorkerは別種の部屋を隠し、権限喪失時に接続を閉じ、解散・期限で保存内容を削除する', async t => {
  const { register, registerHooks } = await import('node:module');
  const moduleURL = source => 'data:text/javascript,' + encodeURIComponent(source);
  const stub = moduleURL('export class DurableObject { constructor(ctx) { this.ctx = ctx; } }');
  if (registerHooks) {
    const hooks = registerHooks({ resolve(name, context, next) {
      return name === 'cloudflare:workers' ? { url: stub, shortCircuit: true } : next(name, context);
    } });
    t.after(() => hooks.deregister());
  } else {
    // Node.js 22.12–22.14
    register(moduleURL(`export async function resolve(name, context, next) {
      if (name === 'cloudflare:workers') return { url: ${JSON.stringify(stub)}, shortCircuit: true };
      return next(name, context);
    }`));
  }
  const { QuestRoom } = await import('../team/worker.mjs');
  let clock = now;
  t.mock.method(Date, 'now', () => clock);

  for (const byExpiry of [false, true]) {
    clock = now;
    let alarm;
    const sockets = [];
    const connect = id => {
      const ws = { readyState: WebSocket.OPEN, messages: [], deserializeAttachment: () => ({ id }),
        send(raw) { this.messages.push(JSON.parse(raw)); },
        close(code) { this.code = code; this.readyState = WebSocket.CLOSED; } };
      sockets.push(ws);
      return ws;
    };
    const saved = new Map();
    const storage = {
      kv: { get: k => structuredClone(saved.get(k)), put: (k, v) => saved.set(k, structuredClone(v)), delete: k => saved.delete(k) },
      setAlarm(at) { alarm = at; }, deleteAlarm() { alarm = null; },
    };
    const ctx = { storage, waitUntil() {}, getWebSockets: () => sockets };
    let worker = new QuestRoom(ctx, {});
    t.after(() => clearTimeout(worker.timer));
    async function send(op, secret, expected = 200, isReunion = true) {
      const headers = { 'X-Team-Key': key, ...(isReunion && { 'X-Reunion': '1' }),
        ...(secret && { 'X-Team-Session': secret }) };
      const response = await worker.fetch(new Request('https://room.invalid/', {
        method: 'POST', headers, body: JSON.stringify(op),
      }));
      assert.equal(response.status, expected);
      const token = response.headers.get('set-cookie');
      if (expected === 200 && ['create', 'apply'].includes(op.type)) {
        // Even an applicant joining later must not learn the creation time from Max-Age.
        const ttl = life / 1000;
        assert.match(token, new RegExp('^__Secure-reunion-' + key + '=[0-9a-f]{64}; Path=/reunion; Max-Age=' +
          ttl + '; Secure; HttpOnly; SameSite=Strict$'));
      } else if (expected === 200 && op.type === 'close') assert.match(token, /Max-Age=0;/);
      else assert.equal(token, null);
      return { ...(await response.json()), secret: token?.split(';')[0].split('=')[1] };
    }
    const leader = await send({ type: 'create', name: '代表' });
    const status = { type: 'status' };
    const host = connect(leader.state.me);
    assert.equal(alarm, now + inviteLife);
    await send(status, leader.secret, 404, false);
    await send(status, null, 401);
    await send(status, session, 404);
    await send({ type: 'create', name: '別人' }, null, 404);
    clock += 60_000;
    const applicant = await send({ type: 'apply', name: '参加', invite: leader.state.invite });
    const ws = connect(applicant.state.me);
    await send(card, leader.secret);
    assert.equal(ws.messages.length, 0);
    await send(approve(applicant.state.me), leader.secret);
    assert.equal(ws.messages.at(-1).state.members[0].cards[2], 'plain');
    worker.webSocketMessage(ws, JSON.stringify({ ...point, at: clock }));
    assert.deepEqual(ws.messages.at(-1), { error: 403 });
    assert.equal(worker.positions.size, 0);
    await send(suggestion, applicant.secret);
    worker = new QuestRoom(ctx, {});
    assert.equal((await send(status, leader.secret)).state.proposals.length, 1);
    await send({ type: 'kick', id: applicant.state.me }, leader.secret);
    assert.equal(ws.code, 4001);
    assert.deepEqual(ws.messages.at(-1), { ended: true });
    assert.ok(!JSON.stringify(saved.get('room')).includes(applicant.state.me));
    await send(status, applicant.secret, 404);
    await send(card, applicant.secret, 404);
    clock = now + inviteLife;
    worker.alarm();
    assert.equal(alarm, now + life);
    if (byExpiry) {
      clock = now + life;
      worker.alarm();
    } else await send(close, leader.secret);
    assert.equal(alarm, null);
    assert.equal(saved.size, 0);
    assert.equal(host.code, 4001);
    assert.deepEqual(host.messages.at(-1), { ended: true });
    worker = new QuestRoom(ctx, {});
    await send(status, leader.secret, 404);
  }
});
