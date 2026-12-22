export const CONFIG = {
  size: 15,
  battery: 15,
  cash: 50,
  timeLimit: 60,          // minutes after 9:00 PM
  drainEvery: 10,         // tiles walked per 1% idle drain
  peekCost: 2,
  peekMs: 3000,
  callCost: 3,
  maxShortest: 32,        // longest allowed shortest path, college to home
  margin: { daily: 9, blackout: 5, endless: 5 }, // battery the solver must have on arrival
  blackoutBattery: 12,
  endless: { bonus: 5, cap: 30, floor: 10 },
  score: { batteryCap: 10, battery: 40, minute: 15, cash: 2, peek: 100 },
  chai: { gain: 6, cash: 20, time: 8 },
  stranger: { time: 2 },
  metro: { battery: 2, time: 3 },
  shop: { cash: 30, time: 2, radius: 2 },
  friend: { to: 30, time: 15 },
};
