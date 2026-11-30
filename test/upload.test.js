'use strict';

// Unit tests for the pure uploaded-policy parsing (lib/upload). No PDF, no
// network — these run on extracted TEXT and prove the accuracy guarantee:
// every number on a card comes from the clause text, never from a model.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildPolicyFromText, splitClauses, visualFromText } = require('../lib/upload');

const SAMPLE = [
  'MY HEALTH POLICY',
  '',
  '1.1 Sum Insured: the total cover under this policy is Rs 7,50,000 for the year.',
  '3.1 Room Rent: room rent is covered up to Rs 6,000 per day.',
  '4.1 Co-payment: a co-payment of 15% applies to every claim. You pay 15%.',
  '7.1 Waiting Period: pre-existing diseases are covered after 48 months.',
  '8.1 Exclusions: cosmetic surgery is not covered unless due to an accident.',
  '9.1 Grievance: contact the insurer helpline for any query you have.',
].join('\n');

test('buildPolicyFromText: returns the /api/policy shape', () => {
  const p = buildPolicyFromText(SAMPLE, 'my-policy.pdf');
  assert.equal(typeof p.title, 'string');
  assert.ok(Array.isArray(p.clauses) && p.clauses.length === 6);
  for (const c of p.clauses) {
    assert.ok(c.id && typeof c.title === 'string' && typeof c.text === 'string');
    assert.ok(c.visual && typeof c.visual.kind === 'string');
  }
  assert.equal(p.title, 'MY HEALTH POLICY'); // the heading line, not the filename
});

test('splitClauses: keys on numbered markers and joins wrapped lines', () => {
  const wrapped = '1.1 Sum Insured: the total cover is Rs\n7,50,000 for the year.\n2.1 Next clause here.';
  const cs = splitClauses(wrapped);
  assert.equal(cs.length, 2);
  assert.equal(cs[0].id, '1.1');
  assert.match(cs[0].text, /Rs 7,50,000/); // the wrapped figure was rejoined
});

test('visualFromText: numbers come from the clause text (uploaded, not sample)', () => {
  const p = buildPolicyFromText(SAMPLE);
  const byId = Object.fromEntries(p.clauses.map((c) => [c.id, c.visual]));

  assert.equal(byId['1.1'].kind, 'amount');
  assert.equal(byId['1.1'].primary.value, 750000); // uploaded figure, not sample's 5,00,000

  assert.equal(byId['3.1'].kind, 'limit');
  assert.equal(byId['3.1'].primary.value, 6000);
  assert.equal(byId['3.1'].primary.suffix, '/day');

  assert.equal(byId['4.1'].kind, 'split');
  const you = byId['4.1'].parts.find((x) => /you/i.test(x.label));
  const pol = byId['4.1'].parts.find((x) => /policy/i.test(x.label));
  assert.equal(you.percent, 15);
  assert.equal(pol.percent, 85); // 100 - 15, computed, not from the model

  assert.equal(byId['7.1'].kind, 'waiting');
  assert.equal(byId['7.1'].primary.value, 48);
  assert.equal(byId['7.1'].primary.unit, 'months');

  assert.equal(byId['8.1'].kind, 'coverage');
  assert.equal(byId['8.1'].covered, false);
  assert.ok(byId['8.1'].exceptions.length >= 1);
});

test('visualFromText: a clause with no trustworthy number becomes a quote card', () => {
  const v = visualFromText({ id: '9.1', title: 'Grievance', text: 'Contact the insurer helpline for any query.' });
  assert.equal(v.kind, 'quote');
  assert.ok(v.quote && v.quote.length > 0);
  assert.equal(v.primary, undefined); // no invented numeric card
});

test('visualFromText: a bare percent without co-pay context does NOT fake a split', () => {
  const v = visualFromText({ id: 'x', title: 'Discount', text: 'A 10% discount may apply on renewal.' });
  assert.notEqual(v.kind, 'split');
});

test('buildPolicyFromText: no extractable text → null (scanned/garbled PDF)', () => {
  assert.equal(buildPolicyFromText('', 'x.pdf'), null);
  assert.equal(buildPolicyFromText('   \n\n  ', 'x.pdf'), null);
  assert.equal(buildPolicyFromText('\u0007\u0007 \u0001', 'x.pdf'), null);
});

test('splitClauses: falls back to paragraphs when there are no numbered headings', () => {
  const prose = 'Room rent is capped at Rs 5,000 per day.\n\nCosmetic surgery is not covered.';
  const cs = splitClauses(prose);
  assert.equal(cs.length, 2);
  assert.equal(cs[0].id, '1');
  assert.equal(cs[1].id, '2');
});
