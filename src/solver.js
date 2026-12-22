import { CONFIG as C } from './config.js';
import { DIRS, neighbour } from './map.js';

const BIT = { chai: 1, metro: 2, friend: 4, shop: 8 };

export function placeAt(city, pos) {
  const p = city.places;
  if (pos === p.metroA || pos === p.metroB) return 'metro';
  return ['chai', 'stranger', 'shop', 'friend'].find((k) => p[k] === pos) || null;
}

// Searches every legal way home without peeking or trusting the stranger.
export function solve(city, { battery, cash, closed = 'none', need }) {
  const best = new Map(); // key -> labels that no other label beats
  const queue = [];
  const push = (s) => {
    if (s.battery <= 0 || s.time > C.timeLimit) return;
    const key = `${s.pos},${s.used},${s.walked % C.drainEvery}`;
    const list = best.get(key) || [];
    if (list.some((o) => o.battery >= s.battery && o.cash >= s.cash && o.time <= s.time)) return;
    list.push(s);
    best.set(key, list);
    queue.push(s);
  };
  push({ pos: city.start, used: 0, walked: 0, battery, cash, time: 0, prev: null });

  let goal = null, goalScore = -Infinity, bestArrival = -Infinity;
  for (let k = 0; k < queue.length; k++) {
    const s = queue[k];
    if (s.pos === city.home) {
      bestArrival = Math.max(bestArrival, s.battery);
      const w = C.score;
      const score = Math.min(s.battery - C.callCost, w.batteryCap) * w.battery
        + (C.timeLimit - s.time) * w.minute + s.cash * w.cash;
      if (s.battery >= need && score > goalScore) { goal = s; goalScore = score; }
      continue;
    }
    for (const dir in DIRS) {
      const n = neighbour(city.road, s.pos, dir);
      if (n < 0) continue;
      const walked = s.walked + 1;
      const drain = walked % C.drainEvery === 0 ? 1 : 0;
      push({ ...s, use: null, pos: n, walked, time: s.time + 1, battery: s.battery - drain, prev: s });
    }
    const place = placeAt(city, s.pos);
    if (!place || place === 'stranger' || place === closed || s.used & BIT[place]) continue;
    const next = { ...s, used: s.used | BIT[place], prev: s, use: place };
    if (place === 'chai' && s.cash >= C.chai.cash) {
      push({ ...next, battery: s.battery + C.chai.gain, cash: s.cash - C.chai.cash, time: s.time + C.chai.time });
    } else if (place === 'friend') {
      push({ ...next, battery: Math.max(s.battery, C.friend.to), time: s.time + C.friend.time });
    } else if (place === 'metro') {
      const to = s.pos === city.places.metroA ? city.places.metroB : city.places.metroA;
      push({ ...next, pos: to, battery: s.battery - C.metro.battery, time: s.time + C.metro.time });
    }
    // The paper map shop never helps a solver that already knows the streets.
  }

  if (!goal) {
    const reason = bestArrival === -Infinity
      ? 'No route gets home in time with the phone alive.'
      : `Best arrival is ${bestArrival}%, below the ${need}% required.`;
    return { ok: false, reason, path: [] };
  }
  const path = [], actions = [];
  for (let s = goal; s.prev; s = s.prev) {
    if (s.pos !== s.prev.pos) path.unshift(s.pos);
    actions.unshift(s.use ? { use: s.use } : { to: s.pos });
  }
  path.unshift(city.start);
  return { ok: true, reason: 'Winnable', path, actions, battery: goal.battery, time: goal.time };
}
