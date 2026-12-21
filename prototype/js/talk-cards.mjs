import { stops, themes } from './camp.mjs';

// Each pair has a familiar object or scene, a personal opener and a question for a friend.
// The first card uses the stop's original question when speaking with a local resident.
const card = (label, opener, friend, local) => ({label, opener, friend, local});
const pairs = [
  [
    [
      card('魚屋の店先', '駅前の焼き魚の話、香りまで想像しちゃいます。', '子どもの頃を思い出すお店ってある？'),
      card('待ち合わせ', '初めての駅では、まず目印を探すんです。', 'ここで待ち合わせるなら、何を目印にする？', 'この辺りで、昔から目印にしているものはありますか？')
    ],
    [
      card('焼き魚', '私は焼き魚の匂いがすると、つい足を止めちゃいます。', '駅に着いてすぐ食べたいものって何？'),
      card('手みやげ', '旅先では、家で一緒に食べるお土産を探すのが好きです。', 'この町の味を一つ持ち帰るなら何にする？', 'お土産にもらってうれしい地元の味は何ですか？')
    ],
    [
      card('ライブ', '好きな曲を聴くと、ライブで行った町を思い出します。', '音楽がきっかけで出かけたこと、ある？'),
      card('おかえり', '駅に迎えに来てもらうと、ほっとするんです。', '久しぶりに会う友達に、最初に何て声をかける？', '帰ってきた友達と、まず立ち寄りたい場所はありますか？')
    ]
  ],
  [
    [
      card('海藻の一品', '私はみそ汁にわかめが入っているとうれしいです。', '家でよく食べる海藻料理ってある？'),
      card('朝ごはん', '朝から海のものが食卓に並ぶと、ちょっとぜいたくな気分です。', '朝ごはんに海の幸を一つ足すなら何にする？', '朝ごはんによく登場する海の幸はありますか？')
    ],
    [
      card('ウニの餌', 'ウニが海藻を食べて育つところを想像していました。', 'ウニを届ける仕事で、一日だけ見学するならどの場面？'),
      card('岩のくぼみ', '小さなくぼみが工夫のヒントになるのが面白いです。', '身近な不便を、ひと工夫で解決したことはある？', '海の仕事で、知って驚いた工夫はありますか？')
    ],
    [
      card('食べ方', '地元の食べ方を教わるのも、旅の楽しみなんです。', '友達を招いたら、海の幸をどんな料理で出したい？'),
      card('食卓の話', 'ウニを食べながら、海に溝を掘った話をしたくなりました。', '誰かに話すなら、海藻と岩のくぼみ、どっちの話から始める？', '友達にウニを出すとき、どんな話を添えたいですか？')
    ]
  ],
  [
    [
      card('窓岩', '窓岩って名前を聞くと、向こうの景色を想像しちゃいます。', '一枚の絵にするなら、窓岩の向こうに何を描く？'),
      card('海の色', '私は夕方の海の色が好きです。', '海を一色で描くなら、どんな色を選ぶ？', 'この辺りの海は、いつの色がお好きですか？')
    ],
    [
      card('海の手入れ', 'きれいな公園を見ると、手入れをする人が気になります。', '公園を気持ちよく使うために、普段何をしてる？'),
      card('貝の化石', '食卓で見るカキが化石にもなるって、なんだか不思議です。', '化石をそのまま残して伝えるなら、どんな案内を作る？', 'この海の自然を伝えるために、大切にしていることはありますか？')
    ],
    [
      card('公園の案内', '初めての場所では、案内図があると安心します。', '初めて来る仲間に、地図で何を先に伝えたい？'),
      card('窓岩の名前', '窓岩という名前だけで、形が目に浮かびました。', '公園の案内に一言添えるなら、何て書く？', '人に話したくなる、面白い地名や岩の名前はありますか？')
    ]
  ]
];

const thanks = [
  '今度この駅で降りたら、今日のお話を思い出しそうです。',
  '次に海の幸を食べるとき、今日のお話を思い出します。',
  '海の景色を見る楽しみが、一つ増えました。'
];
const friendly = ['「〇〇っていうところ、私も気になったよ」', '「次に来たら、今の話を思い出しそう！」'];

const consent = `<div class="tc-consent">
  <p>接客中・作業中など、忙しい方には声をかけません。撮影・録音・個人情報の聞き取りや記録は禁止です。</p>
  <p>「こんにちは。洋野町スパルタキャンプの参加者です。今、一つだけ伺ってもいいですか？」</p>
  <p>相手の同意があれば1問だけ。断られたらお礼を伝えて「資料で交流する」へ。</p>
</div>`;

export function talkCards({site, theme, direct, coop}) {
  if (!Number.isInteger(site) || !Number.isInteger(theme) || !pairs[site]?.[theme]) return '';
  const topics = pairs[site][theme];
  return `<section class="talk-cards" aria-label="話のきっかけ" data-talk-site="${site}" data-talk-theme="${theme}" data-peer="${coop ? '相棒' : '仲間'}">
    <div class="tc-head"><strong>話のきっかけ</strong><span>${themes[theme].name}・任意</span></div>
    ${direct ? consent : ''}
    <p class="tc-turn">${direct ? '自分の話から始めるなら、どっち？' :
      coop ? '相棒と一枚ずつ。先に話したいのは？' : '仲間と一枚ずつ。ひとりなら想像してみよう。'}</p>
    <div class="tc-topics" role="group" aria-label="話題を一つ選ぶ">
      ${topics.map(({label},i) => `<button type="button" data-topic="${i}" aria-pressed="false"><span aria-hidden="true">0${i+1}</span>${label}</button>`).join('')}
    </div>
    <div class="tc-line" aria-live="polite"></div>
    <div class="tc-replies" hidden>
      <p>${direct ? 'お礼でおしまい。返し方の例を見る' : '聞いたら、どう返す？'}</p>
      <div class="tc-options" role="group" aria-label="返し方の例を選ぶ">
        <button type="button" data-reply="0" aria-pressed="false">言葉を拾う</button>
        <button type="button" data-reply="1" aria-pressed="false">次につなぐ</button>
      </div>
    </div>
    <div class="tc-answer" role="status"></div>
    <button type="button" data-turn hidden></button>
  </section>`;
}

export function mountTalkCards(root, {chime} = {}) {
  const panel = root.querySelector('.talk-cards');
  if (!panel) return;
  const $ = selector => panel.querySelector(selector);
  const topics = [...panel.querySelectorAll('[data-topic]')];
  const replies = [...panel.querySelectorAll('[data-reply]')];
  const handoff = $('[data-turn]');
  const {talkSite:site, talkTheme:theme, peer} = panel.dataset;
  let selected, otherTurn = false, local = Boolean($('.tc-consent'));
  const press = (list, index) => list.forEach((button,i) => button.setAttribute('aria-pressed', String(i === index)));

  function pick(index) {
    selected = index;
    press(topics, index);
    press(replies, -1);
    const topic = pairs[site][theme][index];
    const ask = local ? topic.local || stops[site].ask[theme] : topic.friend;
    $('.tc-line').innerHTML = `<small>一言の例　自分の言葉でどうぞ</small><p>${topic.opener}</p><strong>${ask}</strong>`;
    $('.tc-replies').hidden = false;
    $('.tc-answer').textContent = '';
    handoff.hidden = true;
    chime?.(494);
  }

  topics.forEach((button,i) => { button.onclick = () => pick(i); });
  replies.forEach((button,i) => {
    button.onclick = () => {
      press(replies, i);
      const gratitude = ['「〇〇のお話、心に残りました。ありがとうございます」', '「'+thanks[site]+'ありがとうございます」'];
      $('.tc-answer').textContent = (local ? gratitude : friendly)[i];
      handoff.textContent = otherTurn ? '自分の番へ' : peer+'に交代してもう一枚';
      handoff.hidden = false;
      chime?.(622);
    };
  });
  handoff.onclick = () => {
    otherTurn = !otherTurn;
    if (local) {
      local = false;
      $('.tc-consent').hidden = true;
      $('.tc-replies p').textContent = '聞いたら、どう返す？';
    }
    $('.tc-turn').textContent = (otherTurn ? peer : '自分')+'の番。ここからは仲間同士で話そう。';
    pick(1-selected);
    topics[selected].focus();
  };
}
