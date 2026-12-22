import { CONFIG as C } from './config.js';
import { generateCity, withRoadworks } from './map.js';
import { solve } from './solver.js';
import { hash } from './rng.js';

export const CLOSABLE = ['none', 'chai', 'stranger', 'metro', 'shop', 'friend'];
export const WEATHER = ['clear', 'rain', 'fog'];

export const DEFAULT = {
  title: 'Ordinary evening', intro: 'Classes are over. Your phone is nearly dead. Get home.',
  closedPlace: 'none', startBattery: C.battery, startCash: C.cash, strangerTruthChance: 0.7,
  strangerLines: ['I think you go {direction}.', 'Head {direction}, I am fairly sure.', 'Try {direction} from here.'],
  weather: 'clear', roadworks: 0,
};

const make = (title, intro, extra) => ({ ...DEFAULT, title, intro, ...extra });

export const FALLBACKS = [
  make('Rainy walk', 'It is pouring. The chai stall has pulled its shutter down.', { weather: 'rain', closedPlace: 'chai' }),
  make('Metro down', 'Signal trouble. No trains tonight.', { closedPlace: 'metro', startCash: 60 }),
  make('Long day', 'You forgot to charge at lunch.', { startBattery: 13, startCash: 40 }),
  make('Foggy night', 'The fog is thick and people are unsure of directions.', { weather: 'fog', strangerTruthChance: 0.55 }),
  make('Road works', 'Half the lanes are dug up again.', { roadworks: 4 }),
  make('Friend is out', 'Your friend is not home tonight.', { closedPlace: 'friend', startBattery: 16 }),
  make('Month end', 'Your wallet is as thin as your battery.', { startCash: 30, closedPlace: 'shop' }),
];

// Turns untrusted JSON into a safe scenario, or returns null.
export function validateScenario(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const text = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
  const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
  const lines = Array.isArray(raw.strangerLines)
    ? raw.strangerLines.map((l) => text(l, 100)).filter((l) => l && l.includes('{direction}')).slice(0, 5)
    : [];
  const s = {
    title: text(raw.title, 40),
    intro: text(raw.intro, 140),
    closedPlace: CLOSABLE.includes(raw.closedPlace) ? raw.closedPlace : null,
    startBattery: num(raw.startBattery, 12, 18),
    startCash: num(raw.startCash, 30, 80),
    strangerTruthChance: num(raw.strangerTruthChance, 0.5, 0.9),
    strangerLines: lines.length ? lines : null,
    weather: WEATHER.includes(raw.weather) ? raw.weather : null,
    roadworks: num(raw.roadworks, 0, 6),
  };
  if (Object.values(s).includes(null)) return null;
  for (const k of ['startBattery', 'startCash', 'roadworks']) s[k] = Math.round(s[k]);
  return s;
}

// Builds the city for a scenario and asks the solver whether it can be won.
export function buildLevel(seed, scenario, mode = 'daily', battery = scenario.startBattery) {
  const city = withRoadworks(generateCity(seed), scenario.roadworks, seed);
  const solution = solve(city, {
    battery, cash: scenario.startCash, closed: scenario.closedPlace, need: C.margin[mode],
  });
  return { city, scenario, solution, battery };
}

// Some saved scenarios (road works) do not suit every city, so take the first that the solver passes.
export function fallbackFor(date) {
  const first = hash(date) % FALLBACKS.length;
  for (let k = 0; k < FALLBACKS.length; k++) {
    const scenario = FALLBACKS[(first + k) % FALLBACKS.length];
    if (buildLevel(date, scenario).solution.ok) return scenario;
  }
  return DEFAULT;
}
