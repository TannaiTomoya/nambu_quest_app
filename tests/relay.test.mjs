import test from 'node:test';
import assert from 'node:assert/strict';
import { createRelay } from '../prototype/js/relay.mjs';

const solutions = [['314','241','423'], ['432','143','321'], ['214','342','132']];

test('同じ地点とテーマなら別々の端末でも物語の3語を同じ数字に変換できる', () => {
  solutions.forEach((row, site) => row.forEach((answer, theme) => {
    const a = createRelay(site, theme);
    const b = createRelay(site, theme);
    assert.equal(new Set(b.tiles).size, 4);
    const words = a.story.filter((_, i) => i % 2);
    assert.equal(words.length, 3);
    assert.equal(words.map(word => b.tiles.indexOf(word) + 1).join(''), answer);
    for (const game of [a,b]) {
      assert.deepEqual([...answer].map(key => game.press(key)), [undefined, undefined, 'clear']);
      assert.equal(game.press(answer[2]), undefined);
    }
  }));
});

test('正しい3桁が揃ったときだけ達成し、違う数字や並びなら再挑戦できる', () => {
  solutions.forEach((row, site) => row.forEach((answer, theme) => {
    for (const a of '1234') for (const b of '1234') for (const c of '1234') {
      if (a+b+c === answer) continue;
      const game = createRelay(site, theme);
      assert.deepEqual([a,b,c].map(key => game.press(key)), [undefined, undefined, 'retry']);
      assert.equal(game.digits, '');
      assert.equal([...answer].map(key => game.press(key)).at(-1), 'clear');
    }
  }));
});

test('戻すと末尾だけが消え、受け渡し時には全桁が消える', () => {
  const game = createRelay(0,0);
  for (const key of [undefined, 2, '0', '5', '314', '', 'undo']) game.press(key);
  assert.equal(game.digits, '');
  game.press('3');
  game.press('4');
  game.press('undo');
  assert.equal(game.digits, '3');
  game.press('hide');
  assert.equal(game.digits, '');
  assert.equal(game.press('1'), undefined);
  assert.equal(game.press('4'), undefined);
});

test('未選択のテーマや対象外の地点で問題を開始しない', () => {
  for (const key of [-1, 3, '0', 1.1, undefined]) {
    assert.throws(() => createRelay(key, 0), RangeError);
    assert.throws(() => createRelay(2, key), RangeError);
  }
});
