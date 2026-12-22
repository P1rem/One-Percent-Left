import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG as C } from '../src/config.js';
import { generateCity, distances, neighbour, DIRS } from '../src/map.js';
import { solve } from '../src/solver.js';
import { DEFAULT, FALLBACKS, fallbackFor, buildLevel, validateScenario } from '../src/scenarios.js';
import { createRun, move, peek, offer, usePlace, carryOver } from '../src/game.js';

const dates = Array.from({ length: 200 }, (_, i) => new Date(Date.UTC(2026, 11, 22 + i)).toISOString().slice(0, 10));
const dirTo = (city, a, b) => Object.keys(DIRS).find((d) => neighbour(city.road, a, d) === b);

test('200 dates give a winnable city', () => {
  for (const date of dates) {
    const { city, solution } = buildLevel(date, DEFAULT);
    assert.ok(solution.ok, `${date}: ${solution.reason}`);
    assert.ok(distances(city.road, city.start)[city.home] >= 18);
  }
});

test('same seed, same city', () => {
  assert.deepEqual(generateCity('2026-12-22'), generateCity('2026-12-22'));
});

test('the saved scenario chosen for each date is valid and winnable', () => {
  for (const s of FALLBACKS) assert.ok(validateScenario(s), s.title);
  for (const date of dates) assert.ok(buildLevel(date, fallbackFor(date)).solution.ok, date);
});

test('the solver rejects an impossible level', () => {
  const city = generateCity('2026-12-22');
  assert.equal(solve(city, { battery: 3, cash: 0, closed: 'friend', need: 9 }).ok, false);
});

test('replaying the solver route wins the real game', () => {
  for (const date of dates) {
    const level = buildLevel(date, DEFAULT);
    const run = createRun(level, 'daily');
    const path = level.solution.path;
    for (let k = 1; k < path.length && !run.over; k++) {
      const dir = dirTo(level.city, run.pos, path[k]);
      if (dir && run.pos !== path[k]) move(run, dir);
      while (run.pos !== path[k] && usePlace(run));
      // A use that does not move (chai, friend) shows up as a battery jump.
      const next = path[k + 1];
      if (next !== undefined && !dirTo(level.city, run.pos, next)) usePlace(run);
    }
    assert.ok(run.won, `${date}: ${run.ending}`);
  }
});

test('peeks cost battery and can end the run', () => {
  const run = createRun(buildLevel('2026-12-22', DEFAULT, 'daily', 4), 'daily');
  peek(run);
  assert.equal(run.battery, 2);
  peek(run);
  assert.equal(run.battery, 0);
  assert.ok(run.over);
  assert.equal(move(run, 'up'), false);
});

test('blackout allows one peek', () => {
  const run = createRun(buildLevel('x', DEFAULT, 'blackout', 12), 'blackout');
  assert.equal(peek(run), true);
  assert.equal(peek(run), false);
});

test('places charge the listed price once', () => {
  const level = buildLevel('2026-12-22', DEFAULT);
  const run = createRun(level, 'daily');
  run.pos = level.city.places.chai;
  usePlace(run);
  assert.deepEqual([run.battery, run.cash, run.time], [C.battery + 6, C.cash - 20, 8]);
  assert.equal(offer(run), null);
});

test('closed places cannot be used', () => {
  const level = buildLevel('2026-12-22', { ...DEFAULT, closedPlace: 'chai' });
  const run = createRun(level, 'daily');
  run.pos = level.city.places.chai;
  assert.equal(usePlace(run), false);
});

test('bad AI output is refused and numbers are clamped', () => {
  assert.equal(validateScenario({}), null);
  assert.equal(validateScenario({ ...DEFAULT, closedPlace: 'bank' }), null);
  assert.equal(validateScenario({ ...DEFAULT, startBattery: 99 }).startBattery, 18);
});

test('endless carry-over stays within limits', () => {
  assert.equal(carryOver(0), 10);
  assert.equal(carryOver(40), 30);
});
