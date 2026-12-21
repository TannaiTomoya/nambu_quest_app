// All destination URLs and learning content are authored here, never taken from the player.
export const missions = [
  ['海底の観察','光の柱をたどり、岩場に隠れた生き物を見つけよう。','初級','潮だまりの観察者'],
  ['港の点検','岸壁を支える柱や鎖に近づき、職人の目で点検しよう。','中級','港の見守り役'],
  ['沈船の調査','錨から船尾へ。海底に散らばる船の痕跡をたどろう。','上級','海の語り部'],
];
export const spots = ['種市駅南側','ウニーク','種市海浜公園','ヒロノット'];
export const lessons = [
  {
    tag:'種市駅', title:'港町への入口', question:'種市駅を通る鉄道路線は？',
    choices:['三陸鉄道リアス線','JR八戸線','JR山田線'], correct:1,
    fact:'種市駅は八戸と久慈を結ぶ八戸線の駅。2024年に開業100周年を迎えました。次に訪れるなら、車窓から見える海にも注目してみてください。',
    source:'ひろのポータル｜種市駅の100周年', url:'https://portal.town.hirono.iwate.jp/info/info-9363/'
  },
  {
    tag:'ウニーク', title:'船のかたちの建物', question:'ひろの水産会館ウニークの建物のモデルは？',
    choices:['客船','灯台','大きなウニ'], correct:0,
    fact:'建物のモデルは客船。地元の水産物に出会える直売所があり、町の産物も紹介しています。買い物の前に、外観のどこが船らしいか探してみましょう。',
    source:'洋野町｜ひろの水産会館ウニーク', url:'https://www.town.hirono.iwate.jp/doc/2015070700031/'
  },
  {
    tag:'海浜公園', title:'地層が伝える海', question:'種市海浜公園の周辺に産地がある、貝の化石は？',
    choices:['アサリ','ホタテ','カキ'], correct:2,
    fact:'三陸ジオパークの種市海浜公園周辺には、種市層カキ化石産地があります。昔の海の痕跡は、岩に残る貝の形からも読み取れます。町の紹介で確かめてみましょう。',
    source:'洋野町｜種市海浜公園', url:'https://www.town.hirono.iwate.jp/doc/2022041400012/'
  },
  {
    tag:'海の仕事', title:'ウニを育む溝', question:'種市でウニの餌になる海藻を育てるため、岩盤に溝を掘った機械は？',
    choices:['田植え機','水陸両用ブルドーザー','除雪車'], correct:1,
    fact:'漁協の方によると、潮が引いても海水が残るように岩盤に溝を掘りました。そこでウニの餌になる海藻が育ちます。海の恵みを支える、建設機械の仕事です。',
    source:'ひろのの栞｜「宝の海」へ', url:'https://hirono-shiori.jp/yomimono/「宝の海」へ/'
  },
  {
    tag:'潜水技術', title:'船と海底の間', question:'ヘルメット式潜水で、潜水士に空気を届けるのは？',
    choices:['船や陸からの送気ホース','手に持つ空気袋','ヘルメットの中の植物'], correct:0,
    fact:'船上や陸上の仲間がホースを通じて空気を送ります。重い装備で海底を歩く潜水士は、港や橋を造る工事でも活躍しています。',
    source:'ひろのポータル｜南部もぐりの仕組み', url:'https://portal.town.hirono.iwate.jp/feature/feature-61884/'
  },
  {
    tag:'歴史', title:'南部もぐりの始まり', question:'技術が伝わるきっかけとなった、1898年に種市沖で座礁した船は？',
    choices:['咸臨丸','日本丸','名護屋丸'], correct:2,
    fact:'種市高校の年表では、1898年に名護屋丸が座礁。翌1899年、引き揚げのため千葉から来た三村小太郎が、地元の磯崎定吉に潜水技術を伝えました。ゲームの沈船は架空の船です。',
    source:'岩手県立種市高等学校｜ヘルメット式潜水について', url:'https://tan-hs.note.jp/n/n4f487b03218a'
  },
  {
    tag:'継承', title:'海の仕事を学校で', question:'種市で専門の潜水教育が始まったのはいつ？',
    choices:['1952年','1898年','2001年'], correct:0,
    fact:'1952年、種市で専門の潜水教育が始まりました。技術を伝える場は今の種市高校海洋開発科に続いています。',
    source:'岩手県立種市高等学校｜潜水教育の歩み', url:'https://tan-hs.note.jp/n/n4f487b03218a'
  },
  {
    tag:'装備', title:'海底を歩く靴', question:'ヘルメット式潜水の重い潜水靴。靴底に使われる金属は？',
    choices:['アルミニウム','鉄','銀'], correct:1,
    fact:'潜水靴の底は鉄製。銅製のヘルメットや体の前後の鉛など、海底で作業するための装備を仲間の手も借りながら身につけます。',
    source:'岩手県立種市高等学校｜潜水の装備と仕事', url:'https://tan-hs.note.jp/n/n0f6e0b73718a'
  },
  {
    tag:'ヒロノット', title:'人と人を結ぶ場所', question:'「ヒロノット」の「ノット」に込められた意味は？',
    choices:['海の深さ','結び目や絆','港の灯り'], correct:1,
    fact:'洋野と、結び目や縁を表す英語の knot を合わせた愛称です。旧宿戸中学校を活用した交流施設で、洋野町スパルタキャンプの会場にもなりました。',
    source:'洋野町｜にぎわい創造交流施設の愛称の決定', url:'https://www.town.hirono.iwate.jp/doc/2022020100094/'
  }
];
export const paths = [
  ['読む','一人の仕事を、人に伝える','「ひろのの栞」で町の人の話を一つ読もう。意外だったことを、家族や友人に自分の言葉で話してみよう。','町の人の話を読む','https://hirono-shiori.jp/article/','話を伝えた'],
  ['訪ねる','次に行きたい日を決める','町の催しを見て、一つ選んでみよう。開催日や参加条件を確認して、自分の予定表に書き込もう。','町のイベントを探す','https://portal.town.hirono.iwate.jp/event/','日程を決めた'],
  ['参加する','海や漁業に関わる','洋野町観光協会で、海の体験や清掃活動の案内を探そう。参加できる機会があれば、主催者の案内に沿って申し込もう。','観光協会の最新情報へ','https://hirono-dmo.net/','活動に参加した'],
  ['学ぶ','海の技を次の世代へ','種市高校の「各種体験講座」を開いてみよう。気になる講座を選び、誰が、いつ参加できるか調べよう。','種市高校で講座を調べる','https://www2.iwate-ed.jp/tan-h/','参加条件を調べた']
];
export const count = n => (n >>> 0).toString(2).replaceAll('0','').length;
export const has = (bits,index) => !!(bits & (1<<index));
export function titleFor(wins,answers,actions){
  if(wins===7 && answers===(1<<lessons.length)-1 && actions) return '洋野の語り部';
  if(wins===7) return '種市の潜水名人';
  if(count(answers)>=4) return '海の物知り';
  if(wins) return '一人前の潜水士';
  if(actions) return '洋野の応援団';
  return '見習い潜水士';
}

// Original, fictional notes from diver No. 6. Rotate each Monday at 00:00 JST.
const letters = [
  ['潮が引いたあと','船から見ると、岩場にまっすぐな線がいくつも見える。あれを掘ろうと思った人は、潮が引いたときの何に気づいたんだろう。一緒に漁師さんの話を読んでみないか。','漁師さんの話を読む',lessons[3].url,3],
  ['次の休みの話','今度は陸で会おうよ。町の催しを一つ選んで、誰と、どんな列車で行きたいか考えてみて。駅で待ち合わせるなら、僕が目印になるよ。','町の催しを探す',paths[1][4],0],
  ['重い靴を脱いだら','帰りの船で、僕の靴を持った仲間がびっくりした。海の底では頼もしい重さなんだ。種市高校の紹介から、ほかにも重たい道具を一つ探してみて。','潜水装備を見てみる',lessons[7].url,7],
  ['海をつなぐ人たち','船で空気を送ってくれた相棒と、次は浜でできることを話したよ。町の体験や活動を調べて、きみも一人、誘いたい人を思い浮かべてみて。','町の体験を探す',paths[2][4],4]
];
export function weeklyLetter(now=Date.now()){
  const week = Math.floor((now-Date.parse('2020-01-06T00:00:00+09:00')) / 604800000);
  return letters[((week % letters.length) + letters.length) % letters.length];
}
