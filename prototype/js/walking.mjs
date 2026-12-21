// Static graph only. The caller's point and the computed path never leave this call.
import { bounds, vertices, roads } from '../data/hirono-roads.mjs';
import { sites, metres } from './geo.mjs';

const weights = {
  footway: 1, pedestrian: 1, living_street: 1.05, residential: 1.1,
  unclassified: 1.15, tertiary: 1.25, secondary: 1.5,
};
const adjacency = vertices.map(() => []);
const segments = [];
for (const [type, ...chain] of roads) {
  for (let i = 1; i < chain.length; i++) {
    const a = chain[i - 1], b = chain[i];
    const weight = weights[type];
    const cost = metres(vertices[a], vertices[b]) * weight;
    if (!(cost > 0)) continue;
    adjacency[a].push([b, cost]);
    adjacency[b].push([a, cost]);
    segments.push({ a, b, weight });
  }
}

// Local equirectangular projection for snapping only. Lengths use the haversine formula.
function snap([lat, lon]) {
  const scale = Math.cos(lat * Math.PI / 180);
  let nearest, best = Infinity;
  for (const segment of segments) {
    const [ay, ax] = vertices[segment.a], [by, bx] = vertices[segment.b];
    const dx = (bx - ax) * scale, dy = by - ay;
    const t = Math.min(1, Math.max(0, ((lon - ax) * scale * dx + (lat - ay) * dy) / (dx * dx + dy * dy)));
    const point = [ay + t * dy, ax + t * (bx - ax)];
    const gap = metres([lat, lon], point);
    // Prefer a parallel footpath over the road centreline when within 5 m.
    const score = gap - (segment.weight === 1 ? 5 : 0);
    if (gap <= 100 && score < best) {
      nearest = { segment, point, gap };
      best = score;
    }
  }
  return nearest;
}

const destinations = sites.map(snap);
function connectors({ segment, point }) {
  return [segment.a, segment.b].map(i => [i, metres(point, vertices[i]) * segment.weight]);
}

// Dijkstra seeded at both ends of the first segment. Stop once no cheaper
// path to either end of the final segment can be found.
function findPath(start, end) {
  if (start.segment === end.segment) return [start.point, end.point];
  const costs = new Float64Array(vertices.length).fill(Infinity);
  const parent = new Int32Array(vertices.length).fill(-1);
  const open = new Set();
  for (const [i, cost] of connectors(start)) {
    open.add(i);
    costs[i] = cost;
  }
  const goals = new Map(connectors(end));
  let last = -1, best = Infinity;
  while (open.size) {
    let current = -1;
    for (const i of open) if (current === -1 || costs[i] < costs[current]) current = i;
    open.delete(current);
    const cost = costs[current];
    if (cost >= best) break;
    if (goals.has(current) && cost + goals.get(current) < best) {
      last = current;
      best = cost + goals.get(current);
    }
    for (const [next, extra] of adjacency[current]) {
      if (cost + extra >= costs[next]) continue;
      costs[next] = cost + extra;
      parent[next] = current;
      open.add(next);
    }
  }
  if (last < 0) return null;
  const points = [end.point];
  for (let i = last; i !== -1; i = parent[i]) points.push(vertices[i]);
  points.push(start.point);
  return points.reverse();
}

// Gaps to the road are metadata, never drawn as shortcuts or counted as walked.
export function routeFrom(origin, spotIndex = 0) {
  if (!Array.isArray(origin) || origin.length !== 2 || !Number.isFinite(origin[0]) || !Number.isFinite(origin[1])
    || !Number.isInteger(spotIndex) || !destinations[spotIndex]) return null;
  const [south, west, north, east] = bounds;
  if (origin[0] < south || origin[0] > north || origin[1] < west || origin[1] > east) return null;
  const start = snap(origin), end = destinations[spotIndex];
  if (!start) return null;
  const path = findPath(start, end);
  if (!path) return null;
  const points = [];
  let distance = 0;
  for (const point of path) {
    const step = points.length ? metres(points[points.length - 1], point) : 0;
    if (points.length && step < 0.001) continue;
    points.push([...point]);
    distance += step;
  }
  return { points, metres: distance, startGap: start.gap, endGap: end.gap };
}
