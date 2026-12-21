import { count, has } from './guide.mjs';
import { todayJST, shiftDate, followups } from './camp-calendar.mjs';

export const hubs = {
  base:'https://hirono-nigiwai.com/',
  access:'https://hirono-nigiwai.com/shisetsu#access',
  origin:'https://hirono-shiori.jp/yomimono/にぎわいが生まれる場所に/',
  stories:'https://hirono-shiori.jp/article/',
  voices:'https://portal.town.hirono.iwate.jp/voice/',
  events:'https://portal.town.hirono.iwate.jp/event/',
  guide:'https://portal.town.hirono.iwate.jp/guide/',
  tourism:'https://hirono-dmo.net/',
  disaster:'https://www.town.hirono.iwate.jp/bosaimap/',
  alerts:'https://www.jma.go.jp/bosai/map.html',
  rail:'https://www.jreast.co.jp/'
};

export const themes = [
  {name:'暮らし', role:'町の案内人', idea:'初めて来た人が迷わない、駅からの案内地図'},
  {name:'食と仕事', role:'仕事の聞き手', idea:'旬の食材と、届ける人の仕事がわかるカレンダー'},
  {name:'人のつながり', role:'交流の仕掛け人', idea:'町の催しに同期を誘える、小さな掲示板'}
];

// Index matches the existing field map. Only public stories are used as source material.
export const stops = [
  {
    name:'種市駅前', mark:'切符', title:'また降りたい駅',
    place:'駅前の商店街を見渡そう。旅の人を迎える工夫を一つ探してみよう。',
    ask:['この駅前で、昔と今で変わった景色はありますか？','駅に着いた友達に、最初にどんな味を紹介しますか？','町を離れた人が、またここに集まるのはどんな時ですか？'],
    reading:'洋野町でのライブが縁で、遠くのファンがこの町を再訪。取材記事には、駅前の魚屋の店先で焼き魚を売っていた頃の記憶も登場します。',
    source:'ひろのの栞「この町を駆け巡る」', href:'https://hirono-shiori.jp/yomimono/この町を駆け巡る/',
    prompt:'あなたがもう一度、種市駅で降りたいと思う理由を一つ挙げよう。',
    token:'人が戻ってくるきっかけ'
  },
  {
    name:'ウニーク', mark:'貝殻', title:'海の幸が届くまで',
    place:'ひろの水産会館ウニークの展示や売り場で、地元の食材を一つ探そう。見学は開館時に。買い物は任意です。',
    ask:['この辺りの家庭でよく食べる、地元の一品はありますか？','この食材をおいしく届けるために、どんな工夫がありますか？','町外の人に紹介したい、地元の食べ方はありますか？'],
    reading:'宿戸の漁協の方が語るのは、干潮時にも岩のくぼみに残る水を見た人の発想。岩盤に溝を掘り、ウニの餌になる海藻を育てる工夫につながりました。',
    source:'ひろのの栞「宝の海」へ', href:'https://hirono-shiori.jp/yomimono/「宝の海」へ/',
    prompt:'食材が食卓に届くまでの工夫を、初めて聞く人にどう説明する？',
    token:'海の恵みを支える仕事'
  },
  {
    name:'種市海浜公園', mark:'波', title:'次の人に残したい海',
    place:'海に近づかず、陸側の安全な場所か町の紹介ページで景色を確かめよう。交流は町の催しや拠点でもできます。',
    ask:['次の世代にも見せたい海の景色はありますか？','海の景色を守るために、町の人が続けていることはありますか？','初めて公園を訪れる人に、知っておいてほしいことはありますか？'],
    reading:'洋野町は、公園周辺の見どころに「窓岩」や種市層のカキ化石産地を挙げています。自然の形をそのまま次の人に伝えるには、どんな案内があるとよいでしょう。',
    source:'洋野町「種市海浜公園」', href:'https://www.town.hirono.iwate.jp/doc/2022041400012/',
    prompt:'現地で見たり触ったりせずに、海の魅力を伝える方法を考えよう。',
    token:'海の景色を守る工夫'
  }
];

// A single number stores the theme, completed stops, how each was explored and the debrief.
export const initialTrail = { theme:-1, done:0, talked:0, returned:false };
export function pack(trail){
  return (trail.theme+1) | (trail.done<<2) | (trail.talked<<5) | (trail.returned?256:0);
}
export function unpack(value){
  if(!Number.isInteger(value) || value<0 || value>511 || !(value&3)) return {...initialTrail};
  const done=(value>>2)&7;
  return {theme:(value&3)-1, done, talked:((value>>5)&done), returned:!!(value&256) && count(done)>=2};
}
export function advance(trail,action,i){
  if(action==='start' && Number.isInteger(i) && themes[i] && trail.theme!==i) return {...initialTrail,theme:i};
  if(trail.theme<0) return trail;
  if(action==='return' && count(trail.done)>=2) return {...trail,returned:true};
  if(!Number.isInteger(i) || !stops[i]) return trail;
  const bit=1<<i;
  if(action==='undo' && (trail.done&bit)) return {...trail, done:trail.done&~bit, talked:trail.talked&~bit,returned:false};
  if(action==='talk' || action==='read') return {
    ...trail,done:trail.done|bit, talked:action==='talk'?trail.talked|bit:trail.talked&~bit
  };
  return trail;
}
export function campReport(trail){
  const topics=stops.filter((_,i)=>has(trail.done,i)).map(s=>s.token);
  if(trail.theme<0 || topics.length<2) return '';
  const theme=themes[trail.theme];
  return `「${theme.name}」をテーマに、${topics.join('、')}を調べました。次は「${theme.idea}」を試してみたいです。まず誰に使ってほしいか、一緒に考えませんか？`;
}

export function dayCode(iso){
  const start=shiftDate(iso,0);
  if(start<'2000-01-01' || start>'9998-12-31') throw new RangeError('日付を確認してください');
  return Number(start.replaceAll('-',''));
}
export function endFromCode(n){
  try{
    const s=String(n), date=s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6);
    return dayCode(date)===n?date:'';
  }catch{ return ''; }
}
export function schedule(end,progress,today=todayJST()){
  const dates=followups(end||today);
  return dates.map(({date,...task},index)=>({
    ...task,date:end?date:'',done:has(progress,index),due:!!end && date<=today
  }));
}

// Monthly invitations rotate independently of camp dates. No visit history or personal details.
const monthly=[
  ['新年に会いたい人','町の人の取材を読み、その人の仕事で知りたいことを同期と一つずつ交換しよう。','stories'],
  ['冬の町の話題','町の近況から冬の話題を一つ探そう。同期に自分の地域との違いを話してみよう。','voices'],
  ['校舎の次の使い方','ヒロノット誕生の話を読んで、空き教室で開いてみたい交流会を仲間に提案しよう。','origin'],
  ['新しい仲間を迎える','次の参加者に渡したい、宿戸駅から会場までの案内を公式情報と照らして同期に見てもらおう。','access'],
  ['町の催しに誘う','イベント一覧から一つ選んで、参加条件と見どころを一言ずつ添えて仲間を誘おう。','events'],
  ['ウニの物語を伝える','ウニを育む溝が生まれたきっかけを、初めて聞く人に自分の言葉で伝えよう。','sea'],
  ['海の体験を探す','観光協会の体験案内で、地域の人から学べそうなことを一つ見つけて同期に紹介しよう。','tourism'],
  ['次に戻る理由','音楽が町への再訪につながった記事を読み、次に集まるとしたらどこがいいか仲間と話そう。','station'],
  ['合宿の発見を形に','町の人の発信から一つ選び、紹介ページの見出しを試作して同期に感想を聞こう。公開はせず手元で試そう。','voices'],
  ['小さな同窓会','ヒロノットの利用案内から、次の集まりで使いたい部屋を選んで同期と相談しよう。','base'],
  ['町の声を追う','町のポータルの利用案内を読み、気になる団体の発信を一つ仲間に薦めよう。','guide'],
  ['今年の一話を選ぶ','町の人の記事から一番印象に残った話を選び、来年また洋野町でしたいことを同期に伝えよう。','stories']
];
export function monthlyTask(iso=todayJST()){
  const key=Math.floor(dayCode(iso)/100);
  const [title,task,src]=monthly[key%100-1];
  return {key,title,task,url:src==='sea'?stops[1].href:src==='station'?stops[0].href:hubs[src]};
}
export function completeMonth(previous,total,key){
  return key>previous ? {last:key,total:Math.min(99999,total+1)} : {last:previous,total};
}
