import test from 'node:test';
import assert from 'node:assert/strict';
import { stops, themes } from '../prototype/js/camp.mjs';
import { talkCards, mountTalkCards } from '../prototype/js/talk-cards.mjs';

// Small DOM stand-ins keep the interaction tests runnable with plain node --test.
function table(site, theme, direct, peer='相棒') {
  const button = () => ({setAttribute(key,value) { this[key] = value; }, focus() { this.focused = true; }});
  const topics = [button(),button()], replies = [button(),button()];
  const elements = {
    '.tc-consent':direct ? {} : null, '.tc-turn':{}, '.tc-replies':{hidden:true},
    '.tc-line':{}, '.tc-replies p':{}, '.tc-answer':{}, '[data-turn]':{hidden:true}
  };
  const panel = {
    dataset:{talkSite:String(site),talkTheme:String(theme),peer},
    querySelector:selector => elements[selector],
    querySelectorAll:selector => ({'[data-topic]':topics,'[data-reply]':replies})[selector]
  };
  mountTalkCards({querySelector:() => panel});
  return {topics, replies, elements, turn:elements['[data-turn]']};
}

test('現地では同意とお礼を明示。資料だけでも遊べて、会話の入力やミッション操作は含まない', () => {
  for (const site of stops.keys()) for (const theme of themes.keys()) {
    for (const direct of [true,false]) for (const coop of [true,false]) {
      const html = talkCards({site, theme, direct, coop});
      assert.ok(html.includes(themes[theme].name));
      assert.equal((html.match(/data-topic=/g) || []).length, 2);
      assert.equal((html.match(/data-reply=/g) || []).length, 2);
      assert.doesNotMatch(html, /<(form|input|textarea|a)\b|data-camp=|data-team=|data-to=/);
      if (direct) {
        for (const word of ['接客中','作業中','撮影','個人情報','同意','1問','断られたら','お礼','資料で交流する']) assert.ok(html.includes(word));
      } else assert.doesNotMatch(html, /tc-consent|伺っても/);
    }
  }
});

test('3地点の全テーマで1枚目は元の質問。話題を替えると一言と質問が替わり、返し方の選択を解除する', () => {
  for (const site of stops.keys()) for (const theme of themes.keys()) {
    const {topics,replies,elements,turn} = table(site,theme,true);
    const line = elements['.tc-line'], answer = elements['.tc-answer'];
    topics[0].onclick();
    const original = line.innerHTML;
    assert.ok(original.includes(stops[site].ask[theme]));
    assert.equal(elements['.tc-replies'].hidden,false);
    for (const reply of replies) {
      reply.onclick();
      assert.match(answer.textContent,/ありがとうございます/);
    }
    topics[1].onclick();
    assert.notEqual(line.innerHTML,original);
    assert.ok(!line.innerHTML.includes(stops[site].ask[theme]));
    assert.equal((line.innerHTML.match(/？/g) || []).length,1);
    assert.equal(answer.textContent,'');
    assert.equal(turn.hidden,true);
    assert.ok(replies.every(button => button['aria-pressed'] === 'false'));
  }
});

test('交代は仲間同士。もう一枚に切り替え、町の人に追加の質問をしない', () => {
  for (const direct of [true,false]) for (const choice of [0,1]) {
    const {topics,replies,elements,turn} = table(1,1,direct);
    topics[choice].onclick();
    replies[0].onclick();
    assert.equal(turn.hidden,false);
    turn.onclick();
    assert.equal(topics[1-choice].focused,true);
    assert.match(elements['.tc-turn'].textContent,/相棒の番/);
    if (direct) assert.equal(elements['.tc-consent'].hidden,true);
    replies[1].onclick();
    assert.doesNotMatch(elements['.tc-answer'].textContent,/ありがとうございます/);
    turn.onclick();
    assert.match(elements['.tc-turn'].textContent,/自分の番/);
    assert.ok(!elements['.tc-line'].innerHTML.includes(stops[1].ask[1]));
  }
});

test('出発前、帰着時、別の画面では表示も操作も変えない', () => {
  for (const i of [-1,3,undefined,'1']) {
    assert.equal(talkCards({site:i,theme:0}), '');
    assert.equal(talkCards({site:0,theme:i}), '');
  }
  assert.doesNotThrow(() => mountTalkCards({querySelector:()=>null}));
});
