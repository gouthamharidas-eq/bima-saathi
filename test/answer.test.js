'use strict';

// Unit tests for the pure grounding/parsing logic. No network, no server.
// Run with: npm test   (uses Node's built-in test runner, zero dependencies.)

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  parseAnswer,
  policyClauseIds,
  clauseContextBlock,
  extractUserAmount,
  visualForClause,
} = require('../lib/answer');

const POLICY = {
  title: 'Test Policy',
  clauses: [
    { id: '3.1', title: 'Room Rent Limit', text: 'Up to ₹5,000/day.', visual: { kind: 'limit' } },
    {
      id: '3.3',
      title: 'Proportionate Deduction',
      text: 'Room above limit scales the bill.',
      visual: { kind: 'deduction', accepts_user_value: true, example: { cut: 20000 } },
    },
    { id: '4.1', title: 'Co-payment', text: '5% co-pay.' }, // no visual
  ],
};

test('parseAnswer: clean JSON', () => {
  const r = parseAnswer('{"answer":"Yes, up to ₹5,000.","cited_id":"3.1"}');
  assert.equal(r.answer, 'Yes, up to ₹5,000.');
  assert.equal(r.cited_id, '3.1');
});

test('parseAnswer: JSON wrapped in code fences / prose', () => {
  const r = parseAnswer('Sure!\n```json\n{"answer":"Hello","cited_id":"4.1"}\n```');
  assert.equal(r.answer, 'Hello');
  assert.equal(r.cited_id, '4.1');
});

test('parseAnswer: non-JSON prose falls back to answer with null citation', () => {
  const r = parseAnswer('I could not find that in your policy.');
  assert.equal(r.answer, 'I could not find that in your policy.');
  assert.equal(r.cited_id, null);
});

test('parseAnswer: empty / numeric cited_id normalises', () => {
  assert.equal(parseAnswer('{"answer":"x","cited_id":""}').cited_id, null);
  assert.equal(parseAnswer('{"answer":"x","cited_id":3.1}').cited_id, '3.1');
});

test('parseAnswer: never throws on junk input', () => {
  for (const junk of [null, undefined, '', '{', '}{', '[]', '   ']) {
    assert.doesNotThrow(() => parseAnswer(junk));
  }
});

test('policyClauseIds: returns the set of string ids', () => {
  const ids = policyClauseIds(POLICY);
  assert.ok(ids.has('3.1') && ids.has('3.3') && ids.has('4.1'));
  assert.equal(ids.has('9.9'), false);
  assert.equal(policyClauseIds({}).size, 0);
});

test('clauseContextBlock: includes every clause id and title', () => {
  const block = clauseContextBlock(POLICY);
  assert.match(block, /\[3\.1\] Room Rent Limit/);
  assert.match(block, /\[4\.1\] Co-payment/);
});

test('extractUserAmount: reads the user-stated rupee figure, not the LLM', () => {
  assert.equal(extractUserAmount('Why was ₹20,000 deducted?'), 20000);
  assert.equal(extractUserAmount('they cut Rs 1,50,000 from my claim'), 150000);
  assert.equal(extractUserAmount('what is not covered?'), null);
});

test('visualForClause: numbers come from the policy; null when no visual', () => {
  const v = visualForClause('3.1', POLICY, null);
  assert.equal(v.kind, 'limit');
  assert.equal(v.clause_id, '3.1');
  assert.equal(v.clause_title, 'Room Rent Limit');
  assert.equal(visualForClause('4.1', POLICY, null), null); // clause has no visual
  assert.equal(visualForClause('9.9', POLICY, null), null); // unknown clause
});

test('visualForClause: labels the user amount only when the clause accepts it', () => {
  const withUser = visualForClause('3.3', POLICY, 20000);
  assert.deepEqual(withUser.user_value, { label: 'You mentioned', value: 20000, unit: '₹' });
  // 3.1 does not accept a user value -> none attached even if provided
  assert.equal(visualForClause('3.1', POLICY, 20000).user_value, undefined);
  // the trusted example number is untouched by the user input
  assert.equal(withUser.example.cut, 20000);
});
