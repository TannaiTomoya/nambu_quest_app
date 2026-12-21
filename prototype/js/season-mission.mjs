import { singleEvent } from './camp-calendar.mjs';
import { dayCode, stops } from './camp.mjs';
import { letters, siteOK, encodePlan } from './return-trip.mjs';

// 創作のお題。順番は letters と同じ。札の順序は班で共有する選択番号に対応する。
const missions={
  春:[
    {
      mission:'はじめの一歩案内所',
      action:'種市駅前で立ち止まり、この春初めて降りた人に見せたい景色を探そう。',
      remote:'駅前の物語を読んで、初めて種市駅で降りたつもりで景色を思い描こう。',
      prompt:'春の案内板にひとつ描くなら？',
      tokens:['駅の看板','魚屋の店先','空へ続く道'],
      encore:'札の景色をひとつずつ「ようこそ」の後につなげよう。初めて来た仲間にどんな一歩を踏み出してほしい？'
    },
    {
      mission:'春の海のお弁当',
      action:'ウニークの開館日を確かめて、春の遠足に持っていきたい海の幸を探そう。買わずに遊べるよ。',
      remote:'海藻とウニの話を読んで、洋野の海をひと箱に詰めたお弁当を想像しよう。',
      prompt:'ふたを開けて、最初に楽しみたいのは？',
      tokens:['磯の香り','海藻の緑','ウニの甘み'],
      encore:'それぞれの札からおかずを一品ずつ考えよう。全部詰めたら、春のお弁当に名前をつけてみよう。'
    },
    {
      mission:'窓岩の向こうの春',
      action:'海に近づかず、安全な陸側か町の写真で海を眺めよう。窓岩を春の絵の額縁に見立ててみて。',
      remote:'公園案内で窓岩の形を見て、そこからのぞいてみたい春の景色を想像しよう。',
      prompt:'春の絵にひとつ描き足すなら？',
      tokens:['旅立つ鳥','ほどける雲','きらめく波'],
      encore:'「窓の向こうに」から始めて、札の景色を一つずつ描写しよう。絵ができたら春の題名をつけてね。'
    }
  ],
  夏:[
    {
      mission:'駅前の十秒ラジオ',
      action:'種市駅前で通行の邪魔にならない場所に立ち止まって、十秒だけ耳を澄まそう。録音はいらないよ。',
      remote:'昔の駅前の話を読んで、夏の日に魚屋さんの店先を通ったらどんな音がするか想像しよう。',
      prompt:'駅前の夏を音で伝えるなら？',
      tokens:['列車のガタン','魚を焼くジュッ','風のサワサワ'],
      encore:'選んだ音を声で重ねて、最後は「次は種市！」。十秒の番組にして、思い浮かんだ景色を話そう。'
    },
    {
      mission:'ウニの旅の実況席',
      action:'ウニークの開館日を確認し、海から食卓までの道のりを想像しよう。買い物は自由だよ。',
      remote:'海藻とウニの物語を読んで、ウニの目線で海から食卓までをたどろう。',
      prompt:'夏のウニの旅、どこから実況する？',
      tokens:['水が残る溝','海藻の間','食卓の一皿'],
      encore:'札の場所でウニが言いそうな一言を作ろう。海に近い順に声をつなげて、旅の物語を完成させよう。'
    },
    {
      mission:'洋野の青い色見本',
      action:'海に近づかず、安全な陸側か町の写真で、白い砂浜のそばにどんな青が見えるか探そう。',
      remote:'町の公園案内から、白い砂浜に似合う夏の青を探そう。',
      prompt:'夏の青を一色、どこから借りる？',
      tokens:['波の先','窓岩の向こう','水平線の上'],
      encore:'「ラムネ色」みたいに札の場所の青に名前をつけてみよう。名前を並べて、次に見たい青を選ぼう。'
    }
  ],
  秋:[
    {
      mission:'帰りの列車の短編',
      action:'種市駅前から秋の夕暮れに帰る人を想像して、思い出に残りそうなものを一つ探そう。',
      remote:'昔の駅前の物語を読んで、帰りの列車から振り返りたい風景を思い描こう。',
      prompt:'秋の旅の主人公が持ち帰るのは？',
      tokens:['焼き魚の匂い','夕焼けの色','見送りの声'],
      encore:'「列車が動き出した」の続きに、札から一文ずつ添えよう。最後は次に種市で会う約束で結んでね。'
    },
    {
      mission:'秋のおすそわけ便',
      action:'開館日を確認して、ウニークで大切な人に紹介したい食材を探そう。実際に買ったり送ったりしなくて大丈夫。',
      remote:'海の幸を育てる物語を読んで、秋の食卓に誰かを招くなら何を作るか想像しよう。',
      prompt:'洋野の味に一言添えるなら？',
      tokens:['海での工夫','家の食べ方','一緒に食べた記憶'],
      encore:'選んだ話を一言ずつ持ち寄ろう。全部を一枚の手紙にしたら、誰にどんな一品を届けたい？'
    },
    {
      mission:'小さな海の博物館',
      action:'海に近づかず、安全な陸側か町の写真で公園を眺めよう。秋の一日だけ開く博物館を想像してね。',
      remote:'公園案内の窓岩やカキの化石の話を読んで、画面の中に秋の博物館を開こう。',
      prompt:'海の時間を伝える展示、どれを担当する？',
      tokens:['昔のカキの化石','今の窓岩','未来の砂浜'],
      encore:'札を昔から未来の順に並べて、一人一言ずつ展示を案内しよう。未来の人にも見せたい景色は何かな？'
    }
  ],
  冬:[
    {
      mission:'冬の待ち合わせ',
      action:'暖かい場所で種市駅前の絵はがきを開こう。冬に久しぶりに降りる仲間を迎える場面を考えてみて。',
      remote:'駅前の絵はがきを一緒に開いて、冬の種市で仲間と落ち合う場面を想像しよう。',
      prompt:'「おかえり」と一緒に渡したいものは？',
      tokens:['温かい飲み物','手描きの地図','昔の駅前の話'],
      encore:'札の品に添える一言を考えよう。迎える役と帰ってきた役を入れ替えて、心に残った言葉を伝え合おう。'
    },
    {
      mission:'みんなのひと鍋',
      action:'ウニークの開館日を確認して、冬の鍋に入れてみたい海の幸を見つけよう。買い物は自由だよ。',
      remote:'海の幸の物語を読んで、食卓の真ん中に大きな鍋を一つ思い浮かべよう。',
      prompt:'冬の鍋にひとつ、何を足す？',
      tokens:['海藻のだし','魚のつみれ','地元の野菜'],
      encore:'札の具材を加えるたびに、家での食べ方を一言。できあがった鍋に名前をつけて、誰を誘うか話そう。'
    },
    {
      mission:'冬の海の音便り',
      action:'暖かい屋内で種市海浜公園の絵はがきを開こう。冬の海の音を想像するだけで遊べるよ。',
      remote:'公園の写真を一緒に眺めて、冬の海の音を想像しよう。目を閉じたら何が聞こえるかな？',
      prompt:'冬の海から春の自分に届ける音は？',
      tokens:['窓岩を抜ける風','寄せて返す波','砂を踏む足音'],
      encore:'札の音を一つずつ声にして重ねよう。最後に「春になったら」の続きを一言ずつ添えて、音便りを完成させよう。'
    }
  ]
};

export function seasonalLetter(site,date){
  if(!siteOK(site)) throw new RangeError('行き先を選んでください');
  // Use the agreed civil date in Japan, independent of each player's timezone or play date.
  const month=Math.floor(dayCode(date)/100)%100;
  const season=['冬','春','夏','秋'][Math.floor((month%12)/3)];
  const task=missions[season][site], base=letters[site];
  return {...base,...task,season,tokens:[...task.tokens],choices:[...base.choices]};
}
// Individual exports contain fixed text for the chosen season only.
export function seasonalInvite({site,date,remote}){
  encodePlan(site,date,remote);
  const task=seasonalLetter(site,date);
  const when=date.split('-').map(Number).join('/');
  return `${task.memory}　${when}に${remote?'オンラインで':stops[site].name+'で'}「${task.mission}」を一緒にやってみない？\n${remote?task.remote:task.action}\n${stops[site].href}\nhttps://nambu-moguri.com/#aftercamp`;
}
export function seasonalCalendar({site,date,remote},now=Date.now()){
  encodePlan(site,date,remote);
  const task=seasonalLetter(site,date);
  return singleEvent({
    id:`reunion-${site}-${remote?'online':'town'}`,date,
    title:`洋野町でまた会おう｜${stops[site].name}${remote?'の話をオンラインで':'へ'}`,
    detail:`${task.mission}\n${remote?task.remote:task.action}\n${task.encore}\n${stops[site].href}`
  },now);
}
