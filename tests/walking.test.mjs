import test from 'node:test';
import assert from 'node:assert/strict';
import { extractRoads } from '../scripts/build-walking.mjs';
import { roads, vertices } from '../prototype/data/hirono-roads.mjs';
import { sites, metres } from '../prototype/js/geo.mjs';
import { routeFrom } from '../prototype/js/walking.mjs';

const edges = roads.flatMap(([, ...ids]) =>
  ids.slice(1).map((id, i) => [vertices[ids[i]], vertices[id]]));
const key = (a, b) => a.join(',') + '/' + b.join(',');
const connections = new Set(edges.flatMap(([a, b]) => [key(a, b), key(b, a)]));

// The first and last points can lie strictly inside an OSM segment.
function onSegment(point, [a, b]) {
  return Math.abs(metres(point, a) + metres(point, b) - metres(a, b)) < 0.001;
}

test('4地点間の全12経路は道路の接続に沿う。両端の空白区間を道路距離に足さない', () => {
  assert.equal(sites.length, 4);
  for (const [i, origin] of sites.entries()) {
    for (const [j, destination] of sites.entries()) {
      if (i === j) continue;
      const route = routeFrom(origin, j);
      assert.ok(route, `${i} → ${j}`);
      const { points, startGap, endGap } = route;
      assert.ok(points.length > 2);
      assert.ok(startGap <= 100 && endGap <= 100);
      assert.ok(Math.abs(startGap - metres(points[0], origin)) < 0.001);
      assert.ok(Math.abs(endGap - metres(points.at(-1), destination)) < 0.001);
      let length = 0;
      for (let k = 1; k < points.length; k++) {
        const a = points[k - 1], b = points[k];
        if (k === 1 || k === points.length - 1) {
          assert.ok(edges.some(edge => onSegment(a, edge) && onSegment(b, edge)));
        } else {
          assert.ok(connections.has(key(a, b)), '登録のない近道を生成しない');
        }
        length += metres(a, b);
      }
      assert.ok(Math.abs(route.metres - length) < 0.001);
      assert.ok(Math.abs(route.metres - routeFrom(destination, i).metres) < 0.01);
    }
  }
});

test('同じ道路区間の途中からは端の交差点を経由せず、同一点では0 m', () => {
  const same = routeFrom(sites[1], 1);
  assert.equal(same.metres, 0);
  assert.equal(same.points.length, 1);
  const near = routeFrom([40.4064, 141.71975], 1);
  assert.equal(near.points.length, 2);
  assert.ok(near.metres > 15 && near.metres < 18);
  assert.ok(Math.abs(near.metres - metres(...near.points)) < 0.001);
  // A similar distance on the opposite side of the destination crosses one bend.
  assert.equal(routeFrom([40.4061, 141.71977], 1).points.length, 3);
});

test('対象範囲外、道路から遠い地点、分断された道、無効な入力で直線を捏造しない', () => {
  for (const input of [null, [], '種市', [NaN, 141.72], [40.405, Infinity],
    [40.405, '141.72'], [40.405, 141.72, 1], [35.68, 139.76],
    [40.418, 141.758], [40.369742, 141.734557]]) {
    assert.equal(routeFrom(input), null);
  }
  for (const index of [-1, 4, 0.25, '1', null, NaN]) assert.equal(routeFrom(sites[0], index), null);
});

test('計算結果を書き換えても、道路データや次の経路は変わらない', () => {
  const expected = routeFrom(sites[1]);
  const changed = routeFrom(sites[1]);
  for (const p of changed.points) p[0] = 0;
  assert.deepEqual(routeFrom(sites[1]), expected);
});

const nodes = Array.from({ length: 5 }, (_, i) => ({
  type: 'node', id: i, lat: 40.40 + i * 0.0001, lon: 141.72,
}));
const way = { type: 'way', id: 10, nodes: [0, 1, 2, 3, 4], tags: { highway: 'residential' } };

test('道路抽出時に専用道、立入制限、私有地、駐車場、工事中区間などを除外する', () => {
  for (const tags of [
    { highway: 'motorway' }, { highway: 'trunk' }, { highway: 'motorway_link' },
    { highway: 'service', service: 'parking_aisle' }, { highway: 'steps' },
    { access: 'private' }, { access: 'customers' }, { foot: 'no' }, { foot: 'use_sidepath' },
    { 'access:conditional': 'no @ (winter)' }, { 'oneway:foot': 'yes' },
    { construction: 'yes' }, { tunnel: 'yes' }, { sidewalk: 'no' }, { motorroad: 'yes' },
  ]) {
    const blocked = { ...way, tags: { ...way.tags, ...tags } };
    assert.equal(extractRoads({ elements: [...nodes, blocked] }).roads.length, 0);
  }
  assert.equal(extractRoads({ elements: [...nodes, way] }).roads.length, 1);
});

test('ゲート、欠損、範囲外の点をまたいで道路を直結しない', () => {
  for (const middle of [{ ...nodes[2], tags: { barrier: 'gate' } }, { ...nodes[2], lat: 40.5 }, null]) {
    const input = { elements: [nodes[0], nodes[1], middle, nodes[3], nodes[4], way].filter(Boolean) };
    const graph = extractRoads(input);
    assert.deepEqual(graph.roads, [['residential', 0, 1], ['residential', 2, 3]]);
    assert.deepEqual(extractRoads({ elements: input.elements.reverse() }), graph);
  }
  assert.throws(() => extractRoads({ elements: [], remark: 'timeout' }));
});
