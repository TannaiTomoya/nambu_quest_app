import { shiftDate, todayJST } from '../prototype/js/camp-calendar.mjs';
import { jsonResponse } from './_lib/shared.js';

const calendarURL = 'https://portal.town.hirono.iwate.jp/event/';
const eventURL = /^https:\/\/portal\.town\.hirono\.iwate\.jp\/event\/event-\d{1,10}\/$/;
const maxBytes = 768 * 1024;

// 町のカレンダーには募集・相談会・町民限定の案内もある。来訪者が立ち寄れる
// 催しの種類に絞る。個別の参加条件や時間は、必ずリンク先の最新案内で確認する。
const publicEvent = /まつり|祭り|農業祭|感謝祭|交流祭|花火大会|マルシェ|マーケット|市日|朝市|夜市|フェス|山開き|ナニャドヤラ大会|ウニめぐり|夢あかり|イルミネーション|ワイナハツマルクト|なもみが来る/;
const excluded = /中止|延期|休止|休催|休館|休業|休店|営業時間|臨時|変更|取りやめ|見送り|未定|予定|終了|報告|限定|対象|向け|町民|在住|在勤|出身|関係者|会員|学生|高校|児童|親子|子供|子ども|こども|キッズ|[歳才]|募集|申込|申し込|予約|先着|抽選|満員|締切|締め切|講座|教室|セミナー|相談|ツアー/;

function isDate(date) {
  const ms = Date.parse(date + 'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().startsWith(date + 'T');
}

function matchesTitle(date, name) {
  if (!publicEvent.test(name) || excluded.test(name)) return false;
  const year = name.match(/20\d\d/);
  if (year && year[0] !== date.slice(0, 4)) return false;
  const day = name.match(/(?:^|[^\d])(\d{1,2})[\/月](\d{1,2})日?(?:\(([日月火水木金土]))?/);
  if (!day) return true;
  const start = new Date(date + 'T00:00:00Z');
  return +day[1] === start.getUTCMonth() + 1 && +day[2] === start.getUTCDate() &&
    (!day[3] || day[3] === '日月火水木金土'[start.getUTCDay()]);
}

// RSS の掲載日は開催日と異なる。FullCalendar の文字列リテラルだけを読み、
// 配信元の JavaScript は実行しない。複数日や飛び石の催しも初日だけを返す。
function upcoming(html, now) {
  const calendar = html.match(/\bconst\s+events\s*=\s*\[([\s\S]*?)\]\s*;/)?.[1];
  if (calendar === undefined) throw new Error('Missing calendar');
  const today = todayJST(now);
  const last = shiftDate(today, 180);
  const rows = /\{\s*start:\s*'(\d{4}-\d\d-\d\d)',\s*end:\s*'(\d{4}-\d\d-\d\d)? 23:59:59',\s*title:\s*'([^'\r\n]{1,160})',\s*backgroundColor:\s*'[a-z]+',\s*url:\s*'([^'\r\n]{1,160})',/g;
  const candidates = [];
  const withdrawn = new Set();
  let valid = 0;
  for (const [, date, end, raw, url] of calendar.matchAll(rows)) {
    if (!eventURL.test(url) || !isDate(date) || (end && (!isDate(end) || end < date))) continue;
    valid++;
    if (date <= today || date > last || /[<>\p{Cc}\p{Cf}\\]/u.test(raw)) continue;
    const title = raw.trim().replace(/\s+/g, ' ');
    const name = title.normalize('NFKC').replace(/\s/g, '');
    if (excluded.test(name)) withdrawn.add(url);
    if (matchesTitle(date, name)) candidates.push({ date, title, url });
  }
  if (!valid && calendar.trim()) throw new Error('Unrecognised calendar');
  const events = [];
  for (const event of candidates.sort((a, b) => a.date.localeCompare(b.date))) {
    if (withdrawn.has(event.url) || events.some(e => e.url === event.url || (e.date === event.date && e.title === event.title))) continue;
    events.push(event);
    if (events.length === 24) break;
  }
  return events;
}

async function loadCalendar() {
  // 固定の公開ページだけを取得する。呼び出し元の Cookie、ヘッダー、URL は渡さない。
  const response = await fetch(calendarURL, {
    headers: { Accept: 'text/html' },
    credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(5000),
    cf: { cacheEverything: true, cacheTtlByStatus: { 200: 300, '400-599': 0 } },
  });
  if (response.status !== 200 || !/^text\/html(?:;|$)/i.test(response.headers.get('content-type'))) {
    throw new Error('Calendar unavailable');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0, html = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return html + decoder.decode();
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error('Oversized calendar');
    }
    html += decoder.decode(value, { stream: true });
  }
}

export async function onRequest({ request }) {
  if (request.method !== 'GET') {
    const reply = jsonResponse({ error: 'method_not_allowed' }, 405);
    reply.headers.set('Allow', 'GET');
    return reply;
  }
  if (new URL(request.url).search) return jsonResponse({ error: 'unexpected_query' }, 400);
  try {
    const html = await loadCalendar();
    const checkedAt = Date.now();
    const reply = jsonResponse({ events: upcoming(html, checkedAt), checkedAt });
    reply.headers.set('Cache-Control', 'public, max-age=300');
    return reply;
  } catch {
    return jsonResponse({ error: 'calendar_unavailable' }, 503);
  }
}
