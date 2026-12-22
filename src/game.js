import { CONFIG as C } from './config.js';
import { DIRS, neighbour, xy } from './map.js';
import { placeAt } from './solver.js';
import { rng } from './rng.js';

export function createRun(level, mode) {
  const { city, scenario, battery } = level;
  return {
    mode, level, city, scenario,
    pos: city.start, battery, cash: scenario.startCash, time: 0, walked: 0,
    peeks: 0, used: new Set(), usedNames: [], path: [city.start], mapBought: false,
    over: false, won: false, ending: '', message: scenario.intro,
  };
}

function lose(run, ending) {
  run.over = true;
  run.won = false;
  run.ending = ending;
}

function check(run) {
  if (run.battery <= 0) { run.battery = 0; return lose(run, 'Your phone died on the way.'); }
  if (run.time > C.timeLimit) return lose(run, 'It is past 10 PM. You are too late.');
  if (run.pos === run.city.home) {
    if (run.battery < C.callCost) return lose(run, "You're outside your own door with a dead phone.");
    run.battery -= C.callCost;
    run.over = true;
    run.won = true;
    run.ending = 'Your flatmate picks up. You are home.';
  }
}

export function move(run, dir) {
  if (run.over || !DIRS[dir]) return false;
  const n = neighbour(run.city.road, run.pos, dir);
  if (n < 0) return false;
  run.pos = n;
  run.walked++;
  run.time++;
  if (run.walked % C.drainEvery === 0) run.battery--;
  run.path.push(n);
  run.message = '';
  check(run);
  return true;
}

export function canPeek(run) {
  return !run.over && !(run.mode === 'blackout' && run.peeks >= 1);
}

export function peek(run) {
  if (!canPeek(run)) return false;
  run.peeks++;
  run.battery -= C.peekCost;
  run.time++;
  check(run);
  return true;
}

// What the place under your feet offers, or null if there is nothing to use.
export function offer(run) {
  if (run.over) return null;
  const place = placeAt(run.city, run.pos);
  if (!place || run.used.has(place)) return null;
  const info = {
    chai: ['Chai stall', `Charger: +${C.chai.gain}%. Costs Rs ${C.chai.cash} and ${C.chai.time} min.`],
    stranger: ['Stranger', `Ask the way. ${C.stranger.time} min. They may be wrong.`],
    metro: ['Metro station', `Ride across town. Pay ${C.metro.battery}% battery, ${C.metro.time} min.`],
    shop: ['Paper map shop', `Keep the streets near home visible. Rs ${C.shop.cash}, ${C.shop.time} min.`],
    friend: ["Friend's flat", `Charge up to ${C.friend.to}%. ${C.friend.time} min.`],
  }[place];
  let blocked = '';
  if (run.scenario.closedPlace === place) blocked = 'Closed tonight.';
  else if (place === 'chai' && run.cash < C.chai.cash) blocked = 'Not enough cash.';
  else if (place === 'shop' && run.cash < C.shop.cash) blocked = 'Not enough cash.';
  return { place, name: info[0], text: info[1], blocked };
}

function direction(run) {
  const open = Object.keys(DIRS).filter((d) => neighbour(run.city.road, run.pos, d) >= 0);
  const [x, y] = xy(run.pos), [hx, hy] = xy(run.city.home);
  // Truth is the first step of the shortest walk home.
  const seen = new Set([run.pos]);
  let frontier = open.map((d) => [neighbour(run.city.road, run.pos, d), d]);
  let truth = open[0] ?? (hx > x ? 'right' : hy < y ? 'up' : 'down');
  while (frontier.length) {
    const hit = frontier.find(([i]) => i === run.city.home);
    if (hit) { truth = hit[1]; break; }
    const next = [];
    for (const [i, first] of frontier) {
      seen.add(i);
      for (const d in DIRS) {
        const n = neighbour(run.city.road, i, d);
        if (n >= 0 && !seen.has(n)) { seen.add(n); next.push([n, first]); }
      }
    }
    frontier = next;
  }
  const rand = rng(`${run.city.seed}:stranger`);
  const honest = rand() < run.scenario.strangerTruthChance;
  const wrong = open.filter((d) => d !== truth);
  const said = honest || !wrong.length ? truth : wrong[Math.floor(rand() * wrong.length)];
  const lines = run.scenario.strangerLines;
  const words = { up: 'north', down: 'south', left: 'west', right: 'east' };
  return lines[Math.floor(rand() * lines.length)].replace('{direction}', words[said]);
}

export function usePlace(run) {
  const o = offer(run);
  if (!o || o.blocked) return false;
  run.used.add(o.place);
  run.usedNames.push(o.name);
  if (o.place === 'chai') {
    run.cash -= C.chai.cash; run.time += C.chai.time; run.battery += C.chai.gain;
    run.message = `Chai in hand. +${C.chai.gain}%.`;
  } else if (o.place === 'stranger') {
    run.time += C.stranger.time;
    run.message = `Stranger: "${direction(run)}"`;
  } else if (o.place === 'metro') {
    const { metroA, metroB } = run.city.places;
    run.pos = run.pos === metroA ? metroB : metroA;
    run.battery -= C.metro.battery; run.time += C.metro.time;
    run.path.push(run.pos);
    run.message = 'Paid and riding. You are across town.';
  } else if (o.place === 'shop') {
    run.cash -= C.shop.cash; run.time += C.shop.time; run.mapBought = true;
    run.message = 'You now have a paper map of the area around home.';
  } else {
    run.battery = Math.max(run.battery, C.friend.to); run.time += C.friend.time;
    run.message = 'Plugged in at your friend\'s place.';
  }
  check(run);
  return true;
}

export function score(run) {
  if (!run.won) return 0;
  const s = C.score;
  return Math.max(0, 1000 + Math.min(run.battery, s.batteryCap) * s.battery
    + (C.timeLimit - run.time) * s.minute + run.cash * s.cash - run.peeks * s.peek);
}

export function clock(minutes) {
  const total = 21 * 60 + minutes;
  return `${(Math.floor(total / 60) % 12) || 12}:${String(total % 60).padStart(2, '0')} PM`;
}

export function carryOver(battery) {
  const { bonus, cap, floor } = C.endless;
  return Math.min(cap, Math.max(floor, battery + bonus));
}
