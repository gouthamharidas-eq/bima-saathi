'use strict';

// Smoke tests for the HTTP contract in the KEYLESS boot mode — the mode a judge
// (and Render's health check) hits first. Proves the app starts with no secret,
// serves the policy, and degrades the voice endpoints to 503 instead of 500.
// The app is imported (listen is guarded by require.main), bound to an ephemeral
// port, and torn down after.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

delete process.env.SARVAM_API_KEY; // force the keyless path for this suite
const app = require('../server');

let server;
let base;

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      base = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(() => new Promise((resolve) => server.close(resolve)));

test('GET /api/health → 200 and keySet:false with no key', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.keySet, false);
});

test('GET /api/policy → 200 with title and clauses carrying visuals', async () => {
  const res = await fetch(`${base}/api/policy`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(typeof body.title, 'string');
  assert.ok(Array.isArray(body.clauses) && body.clauses.length > 0);
  const c = body.clauses[0];
  assert.ok(c.id && c.title && c.text);
  assert.ok(body.clauses.some((x) => x.visual), 'at least one clause has a visual');
});

test('POST /api/chat → 503 key_not_set with no key', async () => {
  const res = await fetch(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ question: 'hi', language: 'hi-IN' }),
  });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'key_not_set');
});

test('POST /api/tts → 503 key_not_set with no key', async () => {
  const res = await fetch(`${base}/api/tts`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: 'hi', language: 'hi-IN' }),
  });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'key_not_set');
});

test('security headers are present on API responses', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(res.headers.get('x-powered-by'), null); // express signature removed
});

// --- Policy upload (works with voice OFF, like /api/policy) -----------------

test('POST /api/policy/upload → 415 when the file is not a PDF', async () => {
  const form = new FormData();
  form.append('file', new Blob(['hello, not a pdf'], { type: 'text/plain' }), 'note.txt');
  const res = await fetch(`${base}/api/policy/upload`, { method: 'POST', body: form });
  assert.equal(res.status, 415);
  assert.equal((await res.json()).error, 'not_pdf');
});

test('POST /api/policy/upload → 400 when no file is sent', async () => {
  const res = await fetch(`${base}/api/policy/upload`, { method: 'POST', body: new FormData() });
  assert.equal(res.status, 400);
});

test('POST /api/policy/upload → parses a real PDF into the policy shape with text-derived cards', async () => {
  const pdfBytes = fs.readFileSync(path.join(__dirname, 'fixtures', 'sample-policy.pdf'));
  const form = new FormData();
  form.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'sample-policy.pdf');
  const res = await fetch(`${base}/api/policy/upload`, { method: 'POST', body: form });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(typeof body.policy_id, 'string');
  assert.ok(Array.isArray(body.clauses) && body.clauses.length > 0);

  const byId = Object.fromEntries(body.clauses.map((c) => [c.id, c.visual]));
  // numbers come from the UPLOADED text (7,50,000 / 15% / 48m), not the bundled sample
  assert.equal(byId['1.1'].kind, 'amount');
  assert.equal(byId['1.1'].primary.value, 750000);
  assert.equal(byId['4.1'].kind, 'split');
  assert.equal(byId['4.1'].parts.find((p) => /you/i.test(p.label)).percent, 15);
  assert.equal(byId['8.1'].kind, 'coverage');
  assert.equal(byId['8.1'].covered, false);
});
