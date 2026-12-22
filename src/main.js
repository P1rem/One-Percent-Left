import { CONFIG as C } from './config.js';
import { todayIST } from './rng.js';
import { DEFAULT, buildLevel, validateScenario, fallbackFor } from './scenarios.js';
import { createRun, move, peek, canPeek, offer, usePlace, score, clock, carryOver } from './game.js';
import { drawMap, drawGhost } from './render.js';
import { sounds, muted, setMuted } from './audio.js';
import { bindInput } from './input.js';

const $ = (q) => document.querySelector(q);
const MODES = ['daily', 'endless', 'blackout'];
const NAMES = { daily: 'Daily', endless: 'Endless', blackout: 'Blackout' };
const STOPS = { chai: 'chai stall', metro: 'metro', friend: "friend's flat" };
const date = todayIST();

let daily = { source: 'saved', scenario: fallbackFor(date) };
let run = null, peeking = null, streakHomes = 0, endlessBattery = null, dismissed = -1;

// Storage can be unavailable (private windows), so every access is guarded.
const load = () => {
  try { return { best: {}, days: [], ...JSON.parse(localStorage.getItem('onePercent')) }; }
  catch { return { best: {}, days: [] }; }
};
const save = (data) => { try { localStorage.setItem('onePercent', JSON.stringify(data)); } catch { /* optional */ } };

function streak(days) {
  let count = 0;
  const day = new Date(`${date}T00:00:00Z`);
  if (!days.includes(date)) day.setUTCDate(day.getUTCDate() - 1);
  while (days.includes(day.toISOString().slice(0, 10))) { count++; day.setUTCDate(day.getUTCDate() - 1); }
  return count;
}

function show(screen) {
  for (const id of ['home', 'play', 'result']) $(`#${id}`).hidden = id !== screen;
  window.scrollTo(0, 0);
}

function status(battery, cash, time) {
  $('#battery').textContent = `${battery}%`;
  $('#level').style.width = `${Math.min(100, battery)}%`;
  $('#cash').textContent = `Rs ${cash}`;
  $('#clock').textContent = clock(time);
  $('#phone').classList.toggle('low', battery < 5);
}

function home() {
  stopPeek();
  run = null;
  endlessBattery = null;
  streakHomes = 0;
  const s = daily.scenario;
  status(s.startBattery, s.startCash, 0);
  $('#phone').classList.remove('rain', 'fog');
  const data = load();
  const best = MODES.filter((m) => data.best[m]).map((m) => `${NAMES[m]} ${data.best[m]}`).join(' · ');
  $('#stats').textContent = `Daily streak: ${streak(data.days)}${best ? ` · Best: ${best}` : ''}`;
  show('home');
}

async function loadDaily() {
  try {
    const res = await fetch(`api/scenario?date=${date}`, { signal: AbortSignal.timeout(10000) });
    const body = await res.json();
    const scenario = validateScenario(body.scenario);
    if (res.ok && scenario && buildLevel(date, scenario).solution.ok) daily = { source: body.source, scenario };
  } catch { /* the saved scenario is already in place */ }
  const s = daily.scenario;
  $('#source').textContent = `${date} · ${daily.source === 'ai' ? 'AI directed' : 'Saved scenario'} · checked winnable`;
  $('#title').textContent = s.title;
  $('#intro').textContent = s.intro;
  $('[data-mode=daily]').disabled = false;
  if (!run) status(s.startBattery, s.startCash, 0);
}

function levelFor(mode) {
  if (mode === 'daily') return buildLevel(date, daily.scenario);
  if (mode === 'blackout') return buildLevel(`blackout-${date}`, DEFAULT, 'blackout', C.blackoutBattery);
  const battery = endlessBattery ?? C.battery;
  for (let k = 0; k < 200; k++) {
    const level = buildLevel(`endless-${Date.now()}-${k}`, DEFAULT, 'endless', battery);
    if (level.solution.ok) return level;
  }
  return buildLevel('known-good', DEFAULT, 'endless', C.battery);
}

function start(mode) {
  stopPeek();
  run = createRun(levelFor(mode), mode);
  dismissed = -1;
  $('#phone').classList.remove('rain', 'fog');
  if (run.scenario.weather !== 'clear') $('#phone').classList.add(run.scenario.weather);
  show('play');
  update();
}

function update() {
  status(run.battery, run.cash, run.time);
  drawMap($('#map'), run, { all: !!peeking });
  $('#message').textContent = run.message;
  const o = offer(run);
  const open = o && dismissed !== run.pos;
  $('#offer').hidden = !open;
  $('#offer').classList.toggle('top', Math.floor(run.pos / C.size) > C.size / 2);
  if (open) {
    $('#offerName').textContent = o.name;
    $('#offerText').textContent = o.blocked || o.text;
    $('#use').disabled = !!o.blocked;
  }
  $('#peek').disabled = !canPeek(run);
  $('#peek').textContent = run.mode === 'blackout' ? (run.peeks ? 'No peeks left' : 'One peek −2%') : 'Peek −2%';
}

function act(action) {
  if (!run || run.over || peeking) return;
  const before = run.battery;
  if (!action()) return;
  if (run.over) return finish();
  if (run.battery < 5 && run.battery < before) sounds.low();
  update();
}

function stopPeek() {
  if (peeking) clearInterval(peeking);
  peeking = null;
  $('#ring').hidden = true;
  $('#play').classList.remove('peeking');
}

function doPeek() {
  if (!run || run.over || peeking || !canPeek(run)) return;
  peek(run);
  if (run.over) return finish();
  sounds.peek();
  const end = Date.now() + C.peekMs;
  const tick = () => {
    const left = end - Date.now();
    if (left <= 0) { stopPeek(); update(); return; }
    $('#count').textContent = Math.ceil(left / 1000);
    $('#ring').style.setProperty('--turn', `${(left / C.peekMs) * 360}deg`);
  };
  peeking = setInterval(tick, 50);
  $('#ring').hidden = false;
  $('#play').classList.add('peeking');
  tick();
  update();
}

function finish() {
  stopPeek();
  status(run.battery, run.cash, run.time);
  const points = score(run);
  const data = load();
  if (run.won) {
    sounds.win();
    data.best[run.mode] = Math.max(points, data.best[run.mode] || 0);
    if (run.mode === 'daily' && !data.days.includes(date)) data.days.push(date);
    if (run.mode === 'endless') { streakHomes++; endlessBattery = carryOver(run.battery); }
    save(data);
  } else sounds.lose();

  $('#outcome').textContent = run.won ? 'Home.' : 'Not home.';
  $('#ending').textContent = run.ending;
  const rows = [
    ['Score', points], ['Battery left', `${run.battery}%`], ['Minutes to spare', Math.max(0, C.timeLimit - run.time)],
    ['Peeks', run.peeks], ['Places used', run.usedNames.join(', ') || 'None'],
  ];
  if (run.mode === 'endless') rows.push(['Homes reached', streakHomes]);
  $('#numbers').replaceChildren(...rows.flatMap(([k, v]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k;
    dd.textContent = v;
    return [dt, dd];
  }));
  $('#again').textContent = run.mode !== 'endless' ? 'Retry' : run.won ? `Next city (start at ${endlessBattery}%)` : 'New endless run';
  $('#shared').textContent = '';
  drawGhost($('#ghost'), run, run.level.solution.path);
  const stops = run.level.solution.actions.filter((a) => a.use).map((a) => STOPS[a.use]);
  $('#bestStops').textContent = `Best route stops: ${stops.join(', ') || 'none'}`;
  show('result');
}

function shareText() {
  const what = run.won ? `Home with ${run.battery}%` : 'Phone 1, me 0';
  const extra = run.mode === 'endless' ? ` | ${streakHomes} homes` : '';
  return `1% Left | ${NAMES[run.mode]} ${date} | ${what} | ${run.peeks} peek${run.peeks === 1 ? '' : 's'}${extra} | ${location.origin}${location.pathname}`;
}

document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => start(b.dataset.mode)));
bindInput({
  canvas: $('#map'),
  playing: () => !$('#play').hidden,
  move: (dir) => act(() => { const moved = move(run, dir); if (moved) { sounds.step(); dismissed = -1; } return moved; }),
  peek: doPeek,
});
$('#peek').addEventListener('click', doPeek);
$('#use').addEventListener('click', () => act(() => { const used = usePlace(run); if (used) sounds.use(); return used; }));
$('#skip').addEventListener('click', () => { dismissed = run.pos; update(); });
$('#quit').addEventListener('click', home);
$('#back').addEventListener('click', home);
$('#mute').addEventListener('click', () => {
  setMuted(!muted);
  $('#mute').textContent = muted ? 'Sound off' : 'Sound on';
  $('#mute').setAttribute('aria-pressed', String(muted));
});
$('#again').addEventListener('click', () => {
  if (run.mode === 'endless' && !run.won) { endlessBattery = null; streakHomes = 0; }
  start(run.mode);
});
$('#next').addEventListener('click', () => {
  const mode = MODES[(MODES.indexOf(run.mode) + 1) % MODES.length];
  endlessBattery = null;
  streakHomes = 0;
  start(mode);
});
$('#share').addEventListener('click', async () => {
  const text = shareText();
  try { await navigator.clipboard.writeText(text); $('#shared').textContent = 'Copied.'; }
  catch { $('#shared').textContent = text; }
});

home();
loadDaily();
