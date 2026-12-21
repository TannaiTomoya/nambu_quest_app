// ゲーム内の日付は日本時間。日付だけの計算にはUTCを使い、端末の夏時間を避ける。
const dayMs = 86_400_000;
const gameUrl = 'https://nambu-moguri.com/#aftercamp';

function isoDate(ms) {
  const iso = new Date(ms).toISOString();
  if (!/^[0-9]{4}-/.test(iso) || iso.startsWith('0000-')) throw new RangeError('日付が範囲外です');
  return iso.slice(0, 10);
}

export function todayJST(now = Date.now()) {
  return isoDate(new Date(now).getTime() + 9 * 3_600_000);
}

export function shiftDate(iso, days) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isSafeInteger(days)) {
    throw new RangeError('日付または日数が正しくありません');
  }
  const ms = Date.parse(iso + 'T00:00:00Z');
  // Date.parse は 2月30日などを自動的に翌月に繰り越すことがある。
  if (isoDate(ms) !== iso) throw new RangeError('実在する日付を選んでください');
  return isoDate(ms + days * dayMs);
}

const actions = [
  {
    days: 7,
    title: '同期に洋野町の人の記事を1本紹介する',
    detail: '洋野町で暮らす人の記事を一つ選ぼう。合宿で思い出した場面を一言添えて、同期に紹介しよう。',
  },
  {
    days: 30,
    title: '洋野町の催しを選び、仲間に声をかける',
    detail: '町のイベント情報から気になる催しを一つ探そう。日時と参加方法を確認して、合宿の仲間を誘ってみよう。',
  },
  {
    days: 90,
    title: '洋野町とまた関わる日を仲間と決める',
    detail: '洋野町を再訪する日でも、オンラインで町の人の話を聞く日でも大丈夫。候補日を二つ挙げ、仲間と次の一日を決めよう。',
  },
];

export function followups(endDate) {
  return actions.map(action => ({ date: shiftDate(endDate, action.days), ...action }));
}

function text(value) {
  return value.replace(/[\\,;]/g, char => '\\' + char).replace(/\r\n?|\n/g, '\\n');
}

// RFC 5545 §3.1: 継続行の先頭の空白も含めて、UTF-8で75オクテット以内に収める。
function fold(line) {
  const utf8 = new TextEncoder();
  let bytes = 0, folded = '';
  for (const char of line) {
    const size = utf8.encode(char).length;
    if (bytes + size > 75) {
      folded += '\r\n ';
      bytes = 1;
    }
    folded += char;
    bytes += size;
  }
  return folded;
}

export function createICS(endDate, now = Date.now()) {
  const stamp = new Date(now).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nambu Moguri//Hirono Aftercamp//JA'];
  for (const { date, days, title, detail } of followups(endDate)) {
    const start = date.replace(/-/g, '');
    const end = shiftDate(date, 1).replace(/-/g, '');
    lines.push(
      'BEGIN:VEVENT',
      `UID:aftercamp-${start}-day${days}@nambu-moguri.com`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      'TRANSP:TRANSPARENT',
      `SUMMARY:${text(title)}`,
      `DESCRIPTION:${text(`洋野町スパルタキャンプ終了から${days}日後\n${detail}\n${gameUrl}`)}`,
      `URL:${gameUrl}`,
      'END:VEVENT',
    );
  }
  return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n');
}

// A separate, optional reunion on a date chosen by the player. No member data or invitation URL.
export function singleEvent({id,date,title,detail},now=Date.now()){
  const start=shiftDate(date,0).replaceAll('-','');
  const end=shiftDate(date,1).replaceAll('-','');
  const stamp=new Date(now).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  return [
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Nambu Moguri//Hirono Reunion//JA',
    'BEGIN:VEVENT',`UID:${text(id)}-${start}@nambu-moguri.com`,`DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${start}`,`DTEND;VALUE=DATE:${end}`,'TRANSP:TRANSPARENT',
    `SUMMARY:${text(title)}`,`DESCRIPTION:${text(detail+'\n'+gameUrl)}`,`URL:${gameUrl}`,
    'END:VEVENT','END:VCALENDAR',''
  ].map(fold).join('\r\n');
}

// Only the agreed time, place and fixed prompts. No roster, votes or access link.
export function groupEvent({date,time,remote,site},place,detail,now=Date.now()){
  const utc=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
  const at=Date.parse(date+'T'+time+':00+09:00');
  const start=utc(at);
  const alarms=[];
  for(const hours of [24,2]){
    if(at-hours*3600000<=now) continue;
    alarms.push('BEGIN:VALARM','TRIGGER:-'+(hours===24?'P1D':'PT2H'),'ACTION:DISPLAY',
      'DESCRIPTION:再会の予定を確認しよう','END:VALARM');
  }
  const where=remote?'オンライン':'岩手県洋野町 '+place;
  return [
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Nambu Moguri//Hirono Team//JA',
    'BEGIN:VEVENT','UID:reunion-'+start+'-'+site+'-'+Number(remote)+'@nambu-moguri.com',
    'DTSTAMP:'+utc(now),'DTSTART:'+start,'SUMMARY:'+text('洋野町 おかえりミッション・'+place),
    'LOCATION:'+text(where),'DESCRIPTION:'+text(detail+'\n参加したブラウザで「合宿のあと」を開こう。\n'+gameUrl),
    'URL:'+gameUrl,...alarms,'END:VEVENT','END:VCALENDAR',''
  ].map(fold).join('\r\n');
}
