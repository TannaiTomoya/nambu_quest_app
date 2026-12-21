import { stops, dayCode, endFromCode } from './camp.mjs';
import { shiftDate, todayJST, singleEvent } from './camp-calendar.mjs';

// Prompts are suggestions, never quotations from residents. Only fixed game text goes into a card.
export const letters = [
  {
    title:'あの駅で、もう一度', scene:'列車の走る町', caption:'次は、駅前の好きな景色をひとつずつ。', stamp:'駅前',
    question:'昔の駅前の魚屋さん。店先に並んだのは？',
    choices:['焼いた魚','木の切符','貝殻の笛'], answer:0,
    prompt:'次に駅で降りる人に伝えたいのは？', tokens:['魚屋の香り','駅からの景色','待ち合わせの記憶'],
    reason:'お互いの「ただいま」の風景を探す',
    memory:'駅前の店先の話、覚えてる？',
    visit:'種市駅前を一緒に歩いて、初めて来る友達に見せたい景色を一つずつ選ばない？',
    remote:'駅前の昔の話を一緒に読んで、ふるさとで思い出す匂いを話さない？',
    action:'駅前の風景を一つ選んで、初めて来る人への案内を一緒に考えよう。',
    encore:'前に思い浮かべた駅前と、今の印象はどう違う？　次に降りる人に伝える一文を考えよう。'
  },
  {
    title:'海から食卓まで', scene:'海藻とウニ', caption:'また会ったら、ふるさとの味を教えて。', stamp:'食卓',
    question:'干潮でも海藻が残る手がかりになったのは？',
    choices:['砂の山','水の残るくぼみ','沖の灯り'], answer:1,
    prompt:'海の幸と一緒に誰かに届けたい話は？', tokens:['家の定番料理','海藻の育つ岩場','漁を支える仕事'],
    reason:'旬の一品を見つけて、食卓の話をする',
    memory:'ウニを育てる海の工夫、覚えてる？',
    visit:'ウニークで今の季節の食材を探して、お互いの家での食べ方を話さない？',
    remote:'ウニを育てる海の話を一緒に読んで、今食べたい地元の一品を教え合わない？',
    action:'開館日を確認して、気になる食材を一つ探そう。買い物は自由。自分の家での食べ方も話してみよう。',
    encore:'前に気になった食材と、今選びたい一品は同じ？　食卓までの工夫を一つ添えて、仲間に紹介しよう。'
  },
  {
    title:'波の向こうの手紙', scene:'白い砂浜と岩のある海', caption:'次の季節には、何色の海だろう。', stamp:'海辺',
    question:'町の公園案内で、窓岩と一緒に紹介される化石は？',
    choices:['アンモナイト','恐竜','カキ'], answer:2,
    prompt:'海の景色を一つだけ言葉で残すなら？', tokens:['海の色','窓岩の形','遠い昔の化石'],
    reason:'季節の違う海を、言葉で描き合う',
    memory:'あの白い砂浜の話、覚えてる？',
    visit:'種市海浜公園の景色を陸側の安全な場所から見て、今の海の色に名前をつけてみない？',
    remote:'町の公園案内を一緒に見て、写真から思い浮かぶ海の色に名前をつけてみない？',
    action:'天候と現地の案内を確認。海には近づかず、陸側の安全な場所か町の写真で色を一つ選ぼう。',
    encore:'前回思い浮かべた海と、今の色にどんな違いがある？　写真を使わずに伝わるよう、短い言葉を一つずつ選ぼう。'
  }
];
export function siteOK(site){
  return Number.isInteger(site) && site>=0 && site<letters.length;
}
export const solved=tiles=>Array.isArray(tiles) && tiles.length===6 && [0,1,2,3,4,5].every(i=>tiles[i]===i);
export function shuffle(random=Math.random){
  // Each of the six pieces starts out of place. A single cycle takes five swaps.
  const tiles=[0,1,2,3,4,5];
  for(let i=5;i>0;i--){
    const j=Math.floor(random()*i);
    [tiles[i],tiles[j]]=[tiles[j],tiles[i]];
  }
  return tiles;
}
export function swap(tiles,i,j){
  if(![i,j].every(n=>Number.isInteger(n) && n>=0 && n<6)) return tiles;
  const next=tiles.slice();
  [next[i],next[j]]=[next[j],next[i]];
  return next;
}
export function hintPair(tiles){
  const from=tiles.findIndex((v,i)=>v!==i);
  return from<0?[]:[from,tiles.indexOf(from)];
}
export function encodePlan(site,date,remote){
  if(!siteOK(site) || typeof remote!=='boolean') throw new RangeError('行き先を選んでください');
  return dayCode(date)*10+site+1+(remote?3:0);
}
export function decodePlan(number){
  if(!Number.isInteger(number)) return null;
  const date=endFromCode(Math.floor(number/10)), kind=number%10;
  if(!date || kind<1 || kind>6) return null;
  return {site:(kind-1)%3,date,remote:kind>3};
}
export function daysLeft(date,today=todayJST()){
  return (Date.parse(shiftDate(date,0))-Date.parse(shiftDate(today,0)))/86400000;
}
export function inviteText({site,date,remote}){
  encodePlan(site,date,remote);
  const v=letters[site];
  return `${v.memory}　${date.split('-').map(Number).join('/')}に${remote?'オンラインで、':''}${remote?v.remote:v.visit}\n${stops[site].href}\nhttps://nambu-moguri.com/#aftercamp`;
}
export function tripCalendar({site,date,remote},now=Date.now()){
  encodePlan(site,date,remote);
  const v=letters[site], stop=stops[site];
  return singleEvent({
    id:`reunion-${site}-${remote?'online':'town'}`,date,
    title:`洋野町でまた会おう｜${stop.name}${remote?'の話をオンラインで':'へ'}`,
    detail:`${remote?v.remote:v.action}\n${v.encore}\n${stop.href}`
  },now);
}
