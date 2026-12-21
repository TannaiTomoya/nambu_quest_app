import test from 'node:test';
import assert from 'node:assert/strict';
import { sites, measure, withinSite, metres } from '../prototype/js/geo.mjs';

test('地球上の直線距離をメートル換算し、種市駅周辺と宿戸の4地点を区別する', () => {
  assert.ok(Math.abs(metres([0, 0], [1, 0]) - 111195) < 1);
  assert.ok(Math.abs(metres(sites[0], sites[1]) - 548) < 3);
  assert.ok(Math.abs(metres(sites[2], sites[1]) - 396) < 2);
  assert.equal(sites.length, 4);
  assert.ok(metres(sites[0], sites[3]) > 5000);
  for (const [i, [latitude, longitude]] of sites.entries()) {
    const result = measure({ latitude, longitude, accuracy: 5 });
    assert.equal(result.closest, i);
    assert.equal(result.distances[i], 0);
    assert.equal(result.arrived, true);
    assert.deepEqual(Object.keys(result).sort(), ['arrived', 'closest', 'distances']);
  }
});

test('離れた地点や測位が粗い場合には現地スタンプを発行しない', () => {
  const tokyo = measure({ latitude: 35.68, longitude: 139.76, accuracy: 4 });
  assert.equal(tokyo.arrived, false);
  assert.ok(Math.min(...tokyo.distances) > 500000);
  assert.equal(measure({ latitude: 40.41015, longitude: 141.71558, accuracy: 100 }).arrived, false);
});

test('誤差を含めて120m以内、かつ精度半径60m以内のときだけ判定する', () => {
  assert.equal(withinSite(60, 60), true);
  assert.equal(withinSite(115, 5), true);
  assert.equal(withinSite(115.01, 5), false);
  assert.equal(withinSite(0, 60.01), false);
  for (const invalid of [NaN, Infinity, -1, undefined, null, '0']) {
    assert.equal(withinSite(invalid, 10), false);
    assert.equal(withinSite(10, invalid), false);
  }
});

test('無効な緯度・経度・精度の組み合わせには結果を返さない', () => {
  for (const invalid of [{ latitude: 91 }, { latitude: NaN }, { longitude: -181 },
    { accuracy: 0 }, { accuracy: -1 }, { accuracy: Infinity }, { longitude: null }]) {
    assert.equal(measure({ latitude: 40.41015, longitude: 141.71558, accuracy: 3, ...invalid }), null);
  }
});
