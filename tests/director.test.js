import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/scenario.js';
import { DEFAULT } from '../src/scenarios.js';
import { todayIST } from '../src/rng.js';

async function call(reply, { key = 'test-key', date = todayIST() } = {}) {
  process.env.GEMINI_API_KEY = key;
  let calls = 0;
  globalThis.fetch = async () => {
    const r = reply(calls++);
    return { ok: r.status === 200, status: r.status, json: async () => ({ candidates: [{ content: { parts: [{ text: r.text }] } }] }) };
  };
  const res = {
    headers: {}, code: 200,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.code = c; return this; },
    json(b) { this.body = b; return this; },
  };
  await handler({ url: `/api/scenario?date=${date}` }, res);
  return { res, calls };
}
const good = () => ({ status: 200, text: JSON.stringify({ ...DEFAULT, title: 'From the model' }) });

test('a valid model reply is served as AI directed', async () => {
  const { res } = await call(good);
  assert.equal(res.body.source, 'ai');
  assert.equal(res.body.scenario.title, 'From the model');
});

test('broken replies are retried', async () => {
  const { res, calls } = await call((n) => (n ? good() : { status: 200, text: '{}' }));
  assert.equal(res.body.source, 'ai');
  assert.equal(calls, 2);
});

test('a bad key falls back after three tries', async () => {
  const { res, calls } = await call(() => ({ status: 403, text: '' }));
  assert.equal(res.body.source, 'saved');
  assert.equal(calls, 3);
});

test('no key uses a saved scenario without calling the model', async () => {
  const { res, calls } = await call(good, { key: '' });
  assert.equal(res.body.source, 'saved');
  assert.equal(calls, 0);
});

test('other dates are refused', async () => {
  const { res } = await call(good, { date: '2020-01-01' });
  assert.equal(res.code, 400);
});
