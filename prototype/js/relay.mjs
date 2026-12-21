import { stops, themes } from './camp.mjs';
import { icon } from './icons.mjs';

// Each clue uses its stop's public article. Bars mark the three words to pass on.
// A fixed tile order lets two offline devices solve the same puzzle independently.
const puzzles = [
  [
    ['昔の|駅前|の通りには|魚屋|があり、店先で|焼き魚|を売っていたそうです。', '魚屋 切符 駅前 焼き魚'],
    ['町の|まつり|で食べた|ウニ|の味に感動し、もう一度食べに|再訪|した人たちがいました。', '再訪 まつり 昆布 ウニ'],
    ['洋野町での|ライブ|をきっかけに、関西の|ファン|が、今度は|ウニ|を目当てに町へ戻ってきました。', '切符 ファン ウニ ライブ']
  ],
  [
    ['潮が引いても岩の|くぼみ|には|海水|が残り、そこでは|海藻|が枯れずに育っていました。', '砂浜 海藻 海水 くぼみ'],
    ['岩盤に掘った|増殖溝|に流れ込む|昆布|。それを食べて|ウニ|が育ちます。', '増殖溝 カキ ウニ 昆布'],
    ['知人から|ウニ|をもらい、感動した人が|三重|から宿戸の|直売会|まで来たそうです。', '直売会 三重 ウニ 岩手']
  ],
  [
    ['白い|砂浜|に面した|公園|。町の案内には、周辺の見どころとして|窓岩|も載っています。', '公園 砂浜 灯台 窓岩'],
    ['食卓でもおなじみの|カキ|。公園の周辺には、|種市層|に残ったその|化石|の産地があります。', 'ウニ 化石 カキ 種市層'],
    ['仲間に町の資料を紹介しよう。まずは|公園|の全景、次に|窓岩|、最後はカキの|化石|の話を。', '公園 化石 窓岩 昆布']
  ]
];

export function createRelay(site, theme) {
  if (!Number.isInteger(site) || !Number.isInteger(theme) || !puzzles[site]?.[theme]) {
    throw new RangeError('町の地点とテーマを選んでください');
  }
  const [text, key] = puzzles[site][theme];
  const story = text.split('|');
  const tiles = key.split(' ');
  const words = story.filter((_, i) => i % 2);
  const answer = words.map(word => tiles.indexOf(word) + 1).join('');
  let digits = '', cleared = false;

  return {
    story, tiles,
    get digits() { return digits; },
    press(key) {
      if (cleared) return;
      if (key === 'hide') digits = '';
      else if (key === 'undo') digits = digits.slice(0, -1);
      else if (typeof key === 'string' && /^[1-4]$/.test(key)) digits += key;
      if (digits.length !== 3) return;
      if (digits === answer) {
        cleared = true;
        return 'clear';
      }
      digits = '';
      return 'retry';
    }
  };
}

export function mountRelay(host, {site, theme, onClear, live=false}) {
  const game = createRelay(site, theme);
  const stop = stops[site];
  host.innerHTML = `<section class="relay" aria-label="町の暗号">
    <div class="relay-heading">${icon('people')}町の暗号<span>${stop.name}・${themes[theme].name}</span></div>
    <div class="relay-body" tabindex="-1"></div>
  </section>`;
  const body = host.querySelector('.relay-body');

  function choose(pass) {
    body.innerHTML = `<p>${pass ? '手がかりを隠しました。交代して、次の役を選ぼう。' :
      'Aが言葉を伝え、Bが数字で答えよう。1台なら交代で、ひとりなら両方の役で遊べます。'}</p>
      <div class="relay-roles">
        <button type="button" data-relay="a"><b>A</b>聞き手<small>物語を読む</small></button>
        <button type="button" data-relay="b"><b>B</b>解き手<small>数字に変える</small></button>
      </div>
      <p class="hint">${live?'同じ地点を開いた仲間と手がかりを交換しよう。各自が答えを入力すると、チームに協力印が届きます。':'2台なら同じ地点とテーマを選び、それぞれの端末で同じ答えを入力しよう。自動同期はありません。'}</p>`;
    for (const button of body.querySelectorAll('[data-relay]')) {
      button.onclick = () => play(button.dataset.relay === 'a');
    }
    if (pass) body.focus();
  }

  function play(listener) {
    const story = game.story.map((part, i) => i % 2 ? `<mark>${part}</mark>` : part).join('');
    body.innerHTML = `<div class="relay-bar">
        <strong>${listener ? 'A　聞き手' : 'B　解き手'}</strong>
        <button type="button" data-relay="hide">隠して交代</button>
      </div>
      ${listener ? `<p class="relay-story">${story}</p>
        <a class="source" href="${stop.href}" target="_blank" rel="noopener noreferrer">${stop.source}${icon('out')}</a>
        <p>金色の3語を順に伝え、Bが答えた数字を押そう。</p>` :
        '<p>Aの3語を聞いた順に下の札を押そう。札の数字を同じ順番でAにも伝えてね。</p>'}
      <div class="relay-keys">${game.tiles.map((word, i) =>
        `<button type="button" data-digit="${i + 1}"><b>${i + 1}</b>${listener ? '' : word}</button>`).join('')}</div>
      <div class="relay-code">
        <div class="relay-slots" role="img" aria-label="未入力"><span></span><span></span><span></span></div>
        <button type="button" data-relay="undo" disabled>1字戻す</button>
      </div>
      <p role="status" class="hint">数字を3つ押すと判定します。</p>`;
    const slots = body.querySelector('.relay-slots');
    const undo = body.querySelector('[data-relay="undo"]');
    const status = body.querySelector('[role="status"]');
    body.querySelector('[data-relay="hide"]').onclick = () => {
      game.press('hide');
      choose(true);
    };
    function enter(key) {
      const result = game.press(key);
      if (result === 'clear') {
        body.innerHTML = '<p role="status">正解！　町の暗号が解けました。</p>';
        onClear(game.digits);
        return;
      }
      const digits = game.digits;
      [...slots.children].forEach((slot, i) => { slot.textContent = digits[i] || ''; });
      slots.setAttribute('aria-label', digits ? digits.split('').join('、') : '未入力');
      undo.disabled = !digits;
      status.classList.toggle('relay-error', result === 'retry');
      status.textContent = result === 'retry' ? '惜しい！　言葉の順番を確かめて、もう一度。' :
        digits ? `${digits.split('').join('、')} を入力。あと${3 - digits.length}つ。` : '数字を3つ押すと判定します。';
    }
    undo.onclick = () => enter('undo');
    for (const button of body.querySelectorAll('[data-digit]')) {
      button.onclick = () => enter(button.dataset.digit);
    }
    body.focus();
  }

  choose(false);
}
