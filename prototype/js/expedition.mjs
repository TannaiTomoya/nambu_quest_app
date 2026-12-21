import { count, has } from './guide.mjs';
import { advance } from './camp.mjs';

// Both play styles use the same story stamps. A relay seal requires its matching story stamp.
// Bits 0–2: solved relays. Bit 3: cooperative play. Bit 4: group presentation.
export const isCoop=bits=>!!(bits&8);
export function progress(trail,bits){
  if(!isCoop(bits)) return trail;
  const done=trail.done & bits & 7;
  return {...trail,done,talked:trail.talked&done,returned:trail.returned && !!(bits&16) && count(done)>=2};
}
export function move(trail,bits,action,i,solved=false){
  const same={trail,bits};
  const coop=isCoop(bits);
  if(action==='solo') return {trail,bits:bits&~8};
  if(action==='coop') return {trail,bits:bits|8};
  if(action==='return' && count(progress(trail,bits).done)<2) return same;
  if((action==='talk'||action==='read') && coop && !solved) return same;
  const next=advance(trail,action,i);
  if(next===trail) return same;
  if(action==='start') bits&=8;
  if(action==='undo') bits&=~(16|(1<<i));
  if(coop && action==='return') bits|=16;
  if(coop && solved && (action==='talk'||action==='read') && has(next.done,i)) bits|=1<<i;
  return {trail:next,bits};
}

export const hosts=[
  {name:'ハル',role:'旅好きの写真家',line:'おかえりと言いたくなる、駅前の風景を探そう。誰かに会いに、何度もここで降りる人がいるんだ。'},
  {name:'ナギ',role:'海の幸の語り手',line:'おいしさの秘密は、海の中から始まるよ。食卓に届くまでの工夫を一つ、見つけておくれ。'},
  {name:'ミオ',role:'海岸の観察家',line:'海に近づかなくても、昔の海の手がかりが見つかるよ。町の資料を開いて、一緒に確かめよう。'},
  {name:'リク',role:'先輩エンジニア',line:'ヒロノットへようこそ！ 町の人に聞きたいことを選ぼう。みんなの発見が次の作品の種になるよ。'}
];
export const returnLine='おかえり！ まちで聞いたことから、誰のために何を作る？ 30秒で仲間に伝えてみよう。';
