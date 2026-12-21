import test from 'node:test';
import assert from 'node:assert/strict';
import { mountSuggestions, visitHint } from '../prototype/js/visit-suggestions.mjs';

const day = 86400000;
const initial = Date.parse('2026-12-21T22:00+09:00');
const official = 'https://portal.town.hirono.iwate.jp/event/event-1234/';

// ここでは UI の宛先・引き渡す値だけを検査し、実際の外部通信や班への提案は行わない。
class Element extends EventTarget {
  children = [];
  dataset = {};
  append(...nodes) {
    for (const node of nodes) {
      if (typeof node === 'string') this.textContent += node;
      else { node.parent = this; this.children.push(node); }
    }
  }
  setAttribute(key,value) { this[key] = value; }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  get firstElementChild() { return this.children[0]; }
  replaceWith(node) {
    this.parent.children[this.parent.children.indexOf(this)] = node;
    node.parent = this.parent;
  }
  all() { return [this,...this.children.flatMap(node => node.all())]; }
}

async function fixture(t, { events = [], time = initial, expires = time + 180*day } = {}) {
  const existing = globalThis.document;
  globalThis.document = { createElement:() => new Element() };
  t.after(() => { if (existing) globalThis.document = existing; else delete globalThis.document; });
  const fetch = t.mock.method(globalThis,'fetch', async () => events === null ?
    new Response('',{ status:503 }) : Response.json({ events, checkedAt:time }));
  const host = new Element();
  const fields = {site:{},remote:{},date:{},time:{}};
  const form = { elements:{ namedItem:key => fields[key] }, focus:t.mock.fn(), dispatchEvent:t.mock.fn() };
  await mountSuggestions(host,form,() => time,expires);
  const nodes = host.all();
  return {
    fetch, form, fields, buttons:nodes.filter(el => el.dataset.visit),
    links:nodes.filter(el => el.href), text:nodes.map(el => el.textContent).join(' '),
    advance:ms => {time += ms;}
  };
}

test('町の追加掲載が0件でも締切前の土曜と洋野町公演が選べ、明示的に提案するまで仮入力のみ', async t => {
  const { buttons, text, links, fields, form, fetch } = await fixture(t);
  assert.match(text,/ひろのフォトコンテスト2026/);
  assert.match(text,/応募は不要/);
  assert.match(text,/14時開演/);
  assert.ok(links.every(a => a.rel === 'noopener noreferrer'));
  assert.equal(fields.date.value,undefined);
  for (const [date,time] of [['2027-01-16','10:00'],['2027-02-21','13:00']]) {
    const button = buttons.find(b => b.dataset.visit === date);
    assert.equal(button.type,'button');
    button.dispatchEvent(new Event('click'));
    assert.equal(fields.date.value,date);
    assert.equal(fields.time.value,time);
    assert.equal(fields.remote.value,'town');
    assert.equal(fields.site.value,'0');
  }
  assert.equal(form.focus.mock.callCount(),2);
  assert.equal(form.dispatchEvent.mock.callCount(),2);
  for (const { arguments:[event] } of form.dispatchEvent.mock.calls) {
    assert.equal(event.type,'change');
    assert.equal(event.bubbles,true);
  }
  assert.equal(fetch.mock.callCount(),1);
  const [url,options] = fetch.mock.calls[0].arguments;
  assert.equal(url,'/hirono-events');
  assert.equal(options.credentials,'omit');
  assert.equal(options.referrerPolicy,'no-referrer');
  assert.equal(options.redirect,'error');
  assert.equal(options.body,undefined);
  assert.equal(options.headers,undefined);
});

test('公式の個別ページのみを出し、取得先の不正なリンク、マークアップ、日付を除外', async t => {
  const good = { date:'2027-01-09', title:'海のマルシェ', url:official };
  const { text,links,buttons } = await fixture(t,{ events:[
    good, { ...good,title:'不正な日付',date:'2027-02-29' },
    { ...good,title:'不正なリンク',url:'https://other.invalid/event/event-10/' },
    { ...good,title:'<b>不正な文字</b>' }, { ...good,title:'期限外',date:'2027-07-03' },
    { ...good,title:'直近の行事',date:'2026-12-23' }
  ] });
  assert.doesNotMatch(text,/不正|期限外|直近の行事/);
  assert.equal(buttons[0].dataset.visit,good.date);
  assert.equal(visitHint(good),good.title);
  assert.equal(links.filter(link => link.href === official).length,1);
  assert.match(text,/マルシェ/);
});

test('取得に失敗しても、年末年始を避けた土曜の旬の案から仮入力できる', async t => {
  const { text, buttons, fields } = await fixture(t, {
    events:null, time:Date.parse('2027-12-23T12:00+09:00')
  });
  assert.match(text,/取得できません/);
  assert.doesNotMatch(text,/オズ|フォトコンテスト/);
  assert.equal(buttons[0].dataset.visit,'2028-01-08');
  assert.ok(buttons.every(b => new Date(b.dataset.visit).getUTCDay() === 6));
  buttons.find(b => b['aria-label'].includes('フノリ')).dispatchEvent(new Event('click'));
  assert.equal(fields.site.value,'1');
  assert.equal(fields.date.value,'2028-02-05');
});

test('班の失効時刻と同時の候補を除き、画面を開いたまま期限が近づいたら仮入力しない', async t => {
  const {buttons,form,advance} = await fixture(t,{expires:Date.parse('2027-01-16T10:00+09:00')});
  assert.deepEqual(buttons.map(b => b.dataset.visit),['2026-12-26']);
  advance(4*day);
  buttons[0].dispatchEvent(new Event('click'));
  assert.equal(form.dispatchEvent.mock.callCount(),0);
});

test('手入力でもその月の食材や同日公演を返し、別の年に公演日を繰り返さない', () => {
  for (const [i,food] of ['寒じめ','マツモ','フノリ','マツモ','ホヤ','生ウニ','生ウニ','ホヤ','山ぶどう','山ぶどう','エゾアワビ','寒じめ'].entries()) {
    assert.ok(visitHint({ date:'2028-'+String(i+1).padStart(2,'0')+'-15' }).includes(food));
  }
  assert.match(visitHint({date:'2027-02-21'}),/オズの魔法使い/);
  assert.doesNotMatch(visitHint({date:'2028-02-21'}),/オズ/);
  assert.equal(visitHint({date:'2027-02-29'}),'');
  assert.equal(visitHint({}),'');
});
