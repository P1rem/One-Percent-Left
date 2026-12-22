import { buildLevel, validateScenario, fallbackFor } from '../src/scenarios.js';
import { todayIST } from '../src/rng.js';

const MODEL = () => process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const BUDGET_MS = 9000;

const PROMPT = `You are the City Director of "1% Left", a game where a student goes home from college in a city in India with a nearly dead phone. Invent tonight's situation. Reply with JSON only:
{"title": string up to 40 chars,
 "intro": string up to 140 chars describing tonight,
 "closedPlace": one of "none","chai","stranger","metro","shop","friend",
 "startBattery": integer 12-18,
 "startCash": integer 30-80,
 "strangerTruthChance": number 0.5-0.9,
 "strangerLines": 3 to 5 short lines a stranger says, each containing {direction} exactly once ({direction} becomes north, south, east or west),
 "weather": one of "clear","rain","fog",
 "roadworks": integer 0-6, streets closed tonight}
The intro must agree with the other fields. No brand names, no real people, keep it friendly.`;

// The only provider-specific code. Replace this function to use another provider.
async function askModel(extra, signal) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL()}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ parts: [{ text: PROMPT + extra }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 1 },
    }),
  });
  if (!res.ok) throw new Error(`Model returned ${res.status}`);
  const data = await res.json();
  return JSON.parse(data.candidates[0].content.parts.map((p) => p.text || '').join(''));
}

export default async function handler(req, res) {
  const today = todayIST();
  const date = new URL(req.url, 'http://x').searchParams.get('date');
  if (date !== today) return res.status(400).json({ error: 'Only today is available.' });

  const untilMidnight = 86400 - Math.floor(((Date.now() + 330 * 60000) % 86400000) / 1000);
  let attempts = 0;
  if (process.env.GEMINI_API_KEY) {
    const signal = AbortSignal.timeout(BUDGET_MS);
    let extra = `\nDate: ${date}.`;
    while (attempts < 3 && !signal.aborted) {
      attempts++;
      try {
        const scenario = validateScenario(await askModel(extra, signal));
        if (!scenario) { extra += '\nYour last reply broke the format. Follow it exactly.'; continue; }
        const { solution } = buildLevel(date, scenario);
        if (!solution.ok) { extra += `\nThat level could not be won: ${solution.reason} Make it easier.`; continue; }
        res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${Math.max(1, untilMidnight)}`);
        return res.status(200).json({ source: 'ai', model: MODEL(), attempts, scenario });
      } catch (error) {
        console.error('City Director failed:', error.message);
      }
    }
  }
  // Short cache so the model gets another chance soon.
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
  return res.status(200).json({ source: 'saved', attempts, scenario: fallbackFor(date) });
}
