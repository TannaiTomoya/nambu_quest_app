import { hubs, stops } from './camp.mjs';
import { shiftDate, todayJST } from './camp-calendar.mjs';

// 食材を話題にする時期の目安。店舗の在庫や、当日の漁の有無を示すものではない。
const foods = [
  {
    title:'寒じめほうれんそう', months:[12,1,2], site:0,
    detail:'久慈地方の冬の味。甘みを生かす料理を考えよう。',
    url:'https://www.pref.iwate.jp/kenpoku/kuji_noukai/1025033.html'
  },
  {
    title:'マツモ・フノリ', months:[2,3,4], site:1,
    detail:'岩手で出荷できる時期。どんな汁物に合わせる？',
    url:'https://www.iwate-syokuzaiclub.com/shokuzai/data.php?n=27'
  },
  {
    title:'ホヤ', months:[5,6,7,8], site:1,
    detail:'三陸の旬。初めて食べる仲間に味をどう伝える？',
    url:'https://portal.town.hirono.iwate.jp/feature/feature-370/'
  },
  {
    title:'生ウニ', months:[6,7,8], site:1,
    detail:'洋野の生ウニの季節。ウニを育てる海の工夫を探そう。',
    url:'https://portal.town.hirono.iwate.jp/feature/feature-59783/'
  },
  {
    title:'山ぶどう', months:[9,10], site:0,
    detail:'岩手県北沿岸の収穫期。実の色に似た町の色を探そう。',
    url:'https://www.iwate-syokuzaiclub.com/junjou/page.php?n=3188'
  },
  {
    title:'エゾアワビ', months:[11,12], site:1,
    detail:'岩手の主な漁期。地元での食べ方を調べよう。',
    url:'https://www.pref.iwate.jp/kensei/profile/1000655/1016282.html'
  }
];

// 年度と日程を個別に確認した案。募集締切と公演日を区別し、翌年に繰り返さない。
const highlights = [
  {
    date:'2027-01-16', time:'10:00', site:0, title:'町の風景に題名を',
    detail:'ひろのフォトコンテスト2026の締切（1/22）前に遊ぶ案。撮影・応募は不要。',
    url:'https://www.town.hirono.iwate.jp/doc/2026120700055/'
  },
  {
    date:'2027-02-21', time:'13:00', site:0, title:'劇団ゆう「オズの魔法使い」',
    detail:'洋野町民文化会館で14時開演。鑑賞方法は主催者に確認しよう。',
    url:'https://www.gekidan-yuu.com/kouen'
  }
];
const portalURL = /^https:\/\/portal\.town\.hirono\.iwate\.jp\/event\/event-\d{1,10}\/$/;
const day = date => new Date(date + 'T00:00:00Z').getUTCDay();
const season = date => foods.filter(food => food.months.includes(Number(date.slice(5,7))));
const start = plan => Date.parse(plan.date + 'T' + plan.time + ':00+09:00');
const holiday = date => /^....-(12-(29|30|31)|01-0[1-3])$/.test(date);

function officialEvents(data) {
  if (!Array.isArray(data?.events) || !Number.isFinite(data.checkedAt)) throw new Error('Calendar unavailable');
  return data.events.slice(0,24).filter(item => {
    if (typeof item?.title !== 'string' || !item.title.trim() || item.title.length > 160 ||
        /[<>\p{Cc}\p{Cf}]/u.test(item.title) || typeof item.url !== 'string' || !portalURL.test(item.url)) return false;
    try { return shiftDate(item.date,0) === item.date; } catch { return false; }
  }).map(({date,title,url}) => ({
    date, title, url, site:0, time:'10:00', detail:'町のカレンダー掲載の初日。時間と会場は案内を確認しよう。'
  }));
}

let calendar = []; // 公開された催しだけ。班やフォームの情報は含めない。
export function visitHint(plan) {
  const date = plan?.date;
  try { shiftDate(date,0); } catch { return ''; }
  const event = [...highlights,...calendar].find(item => date === item.date);
  return event?.title ?? season(date).map(food => food.title).join('、');
}

function eligible(plan, now, expires) {
  const at = start(plan);
  return !holiday(plan.date) && at >= now + 3 * 86400000 && at < expires &&
    plan.date <= shiftDate(todayJST(now),180);
}

function seasonDates(now, expires) {
  const first = shiftDate(todayJST(now),3);
  const last = todayJST(Math.min(expires-1,now+180*86400000));
  const choices = [];
  for (let date = shiftDate(first,6-day(first)); date <= last; date = shiftDate(date,7)) {
    const plan = { date, time:'10:00' };
    if (!eligible(plan,now,expires)) continue;
    const food = season(date).find(f => !choices.some(c => c.title === f.title));
    if (food) choices.push({ ...food, ...plan });
  }
  return choices;
}

function node(tag, text = '', className = '') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function source(url, label) {
  const link = node('a',label);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function group(title, options, pick, isFood = false) {
  const section = node('section');
  section.append(node('h5',title));
  if (!options.length) section.append(node('p','班の期限内に提案できる日がありません。','rn-note'));
  const extra = node('details');
  extra.append(node('summary','ほかの候補を見る'));
  options.forEach((plan,i) => {
    const {date,time,site,title,detail,url} = plan;
    const label = date.slice(5).split('-').map(Number).join('/') + '（' + '日月火水木金土'[day(date)] + '）';
    const article = node('div','','rn-visit');
    const choose = node('button');
    choose.type = 'button';
    choose.dataset.visit = date;
    choose.append(node('b',label),node('span',title));
    choose.setAttribute('aria-label',date + ' ' + title + 'の集合案を入力');
    choose.addEventListener('click',() => pick(plan));
    const copy = node('p',detail + ' ','rn-note');
    copy.append(source(url,isFood?'食材の出典':'公式案内'));
    const info = node('span','集合案　' + stops[site].name + ' ' + time,'rn-meet');
    article.append(choose,info,copy);
    (i < 2 ? section : extra).append(article);
  });
  if (options.length > 2) section.append(extra);
  return section;
}

let requestNumber=0;
export async function mountSuggestions(host, form, now, expires) {
  const request=++requestNumber;
  const stale=()=>host.isConnected===false || request!==requestNumber;
  const grid = node('div','','rn-visit-grid');
  const feedback = node('p','','rn-note rn-visit-message');
  feedback.setAttribute('role','status');
  const status = node('span','町のカレンダーを確認中…');
  const note = node('p','','rn-note');
  note.append(status,' ',source(hubs.events,'町の催し一覧'));
  const pick = plan => {
    if (!eligible(plan,now(),expires)) {
      feedback.textContent = 'この案は期限外です。別の日を選んでください。';
      return;
    }
    for (const [name,value] of Object.entries({site:plan.site,remote:'town',date:plan.date,time:plan.time})) {
      form.elements.namedItem(name).value = String(value);
    }
    feedback.textContent = '集合案を入力しました。班に提案する前に日時と場所を確認しよう。';
    form.dispatchEvent(new Event('change',{ bubbles:true }));
    form.tabIndex = -1;
    form.focus();
  };
  const events = () => {
    const current = now();
    const options = [...highlights,...calendar].filter(plan => eligible(plan,current,expires))
      .sort((a,b) => start(a) - start(b));
    return group('町の催しに合わせる',options,pick);
  };
  grid.append(events(),group('旬の食材から選ぶ土曜',seasonDates(now(),expires),pick,true));
  host.replaceChildren(
    node('p','日付を押すと仮入力。「この候補を出す」で班に共有します。','rn-note'),
    grid, node('p','集合案は班の待ち合わせ用です。会場・開演時刻・参加条件、施設の営業や入荷は事前にご確認ください。','rn-note'),
    note, feedback
  );
  try {
    const reply = await fetch('/hirono-events',{
      credentials:'omit', referrerPolicy:'no-referrer', redirect:'error', signal:AbortSignal.timeout(8000)
    });
    if (!reply.ok) throw new Error('Calendar unavailable');
    const data = await reply.json();
    if(stale()) return;
    calendar = officialEvents(data);
    status.textContent = calendar.length ? '町の掲載情報を反映しました。' : '町のカレンダーからの追加候補はありません。';
  } catch {
    if(stale()) return;
    calendar = [];
    status.textContent = '町のカレンダーを取得できませんでした。';
  }
  grid.firstElementChild.replaceWith(events());
}
