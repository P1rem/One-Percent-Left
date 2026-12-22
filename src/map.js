import { CONFIG } from './config.js';
import { rng } from './rng.js';

const N = CONFIG.size;
export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export const id = (x, y) => y * N + x;
export const xy = (i) => [i % N, Math.floor(i / N)];

export function neighbour(road, i, dir) {
  const [x, y] = xy(i);
  const nx = x + DIRS[dir][0], ny = y + DIRS[dir][1];
  if (nx < 0 || ny < 0 || nx >= N || ny >= N) return -1;
  return road[id(nx, ny)] ? id(nx, ny) : -1;
}

export function distances(road, from, blocked = -1) {
  const d = new Array(N * N).fill(Infinity);
  d[from] = 0;
  const queue = [from];
  for (let k = 0; k < queue.length; k++) {
    for (const dir in DIRS) {
      const n = neighbour(road, queue[k], dir);
      if (n >= 0 && n !== blocked && d[n] === Infinity) {
        d[n] = d[queue[k]] + 1;
        queue.push(n);
      }
    }
  }
  return d;
}

export function shortestPath(road, from, to) {
  const d = distances(road, to);
  if (d[from] === Infinity) return null;
  const path = [from];
  while (path.at(-1) !== to) {
    const here = path.at(-1);
    path.push(Object.keys(DIRS).map((k) => neighbour(road, here, k)).find((n) => n >= 0 && d[n] === d[here] - 1));
  }
  return path;
}

// Streets on an 8x8 lattice: a random spanning tree, then extra links for loops.
function streets(rand) {
  const road = new Array(N * N).fill(false);
  const seen = new Set([id(0, 0)]);
  const stack = [[0, 0]];
  road[0] = true;
  while (stack.length) {
    const [x, y] = stack.at(-1);
    const next = Object.values(DIRS)
      .map(([dx, dy]) => [x + dx * 2, y + dy * 2])
      .filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && !seen.has(id(a, b)));
    if (!next.length) { stack.pop(); continue; }
    const [a, b] = next[Math.floor(rand() * next.length)];
    road[id((x + a) / 2, (y + b) / 2)] = true;
    road[id(a, b)] = true;
    seen.add(id(a, b));
    stack.push([a, b]);
  }
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if ((x + y) % 2 === 1 && rand() < 0.45) road[id(x, y)] = true;
    }
  }
  return road;
}

function placeThings(rand, road, start, home) {
  const fromStart = distances(road, start);
  const toHome = distances(road, home);
  const direct = fromStart[home];
  const taken = new Set([start, home]);
  const pick = (test) => {
    const options = road.map((r, i) => i).filter((i) => road[i] && !taken.has(i) && test(i));
    if (!options.length) return -1;
    const i = options[Math.floor(rand() * options.length)];
    taken.add(i);
    return i;
  };
  const detour = (i) => fromStart[i] + toHome[i] - direct;
  return {
    friend: pick((i) => detour(i) >= 8 && detour(i) <= 22),
    metroA: pick((i) => fromStart[i] >= 3 && fromStart[i] <= 7),
    metroB: pick((i) => toHome[i] >= 3 && toHome[i] <= 7),
    chai: pick((i) => detour(i) <= 4 && fromStart[i] >= 6 && toHome[i] >= 6),
    stranger: pick((i) => detour(i) <= 4 && fromStart[i] >= 4 && toHome[i] >= 6),
    shop: pick((i) => detour(i) <= 6 && toHome[i] >= 8),
  };
}

// The city depends only on the seed, so everyone with the same seed gets the same streets.
export function generateCity(seed) {
  const start = id(0, N - 1), home = id(N - 1, 0);
  for (let attempt = 0; attempt < 100; attempt++) {
    const rand = rng(`${seed}#${attempt}`);
    const road = streets(rand);
    const path = shortestPath(road, start, home);
    if (!path || path.length - 1 > CONFIG.maxShortest) continue;
    // A second, different route must exist.
    if (distances(road, start, path[Math.floor(path.length / 2)])[home] === Infinity) continue;
    const places = placeThings(rand, road, start, home);
    if (Object.values(places).includes(-1)) continue;
    return { seed, attempt, road, start, home, places };
  }
  if (seed !== 'known-good') return generateCity('known-good');
  throw new Error('No city found');
}

// Roadworks close up to `count` road tiles, never a place, start or home.
export function withRoadworks(city, count, seed) {
  const rand = rng(`${seed}:roadworks`);
  const road = city.road.slice();
  const keep = new Set([city.start, city.home, ...Object.values(city.places)]);
  const works = [];
  const options = road.map((r, i) => i).filter((i) => road[i] && !keep.has(i));
  while (works.length < count && options.length) {
    const i = options.splice(Math.floor(rand() * options.length), 1)[0];
    road[i] = false;
    works.push(i);
  }
  return { ...city, road, works };
}
