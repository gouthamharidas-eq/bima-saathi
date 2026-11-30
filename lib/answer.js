'use strict';

// Pure answer/grounding logic for Bima Saathi — no I/O, no network, no globals.
// Kept separate from server.js so it is unit-testable and so the HTTP layer
// stays thin. Every function here takes its data as arguments and returns a
// value; none of them read the filesystem, the environment, or a clock.

// Robustly pull {answer, cited_id} out of a possibly-messy LLM reply.
// Accepts raw JSON, JSON wrapped in prose/code fences, or plain prose (which
// becomes the answer with a null citation). Never throws.
function parseAnswer(content) {
  const tryParse = (s) => {
    try {
      return JSON.parse(s);
    } catch {
      return null;
    }
  };
  const text = (content || '').trim();
  let obj = tryParse(text);
  if (!obj) {
    // Strip code fences / prose and grab the outermost JSON object.
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start !== -1 && end > start) obj = tryParse(text.slice(start, end + 1));
  }
  if (obj && typeof obj.answer === 'string' && obj.answer.trim()) {
    const citedRaw = obj.cited_id;
    const cited =
      citedRaw === null || citedRaw === undefined || citedRaw === ''
        ? null
        : String(citedRaw);
    return { answer: obj.answer.trim(), cited_id: cited };
  }
  // Fallback: treat the whole reply as the answer.
  return { answer: text, cited_id: null };
}

// The set of valid clause ids for a loaded policy (as strings).
function policyClauseIds(policy) {
  return new Set(((policy && policy.clauses) || []).map((c) => String(c.id)));
}

// The clause context block injected into the system prompt — the ONLY grounding
// source the model is given.
function clauseContextBlock(policy) {
  const clauses = (policy && policy.clauses) || [];
  const lines = clauses.map((c) => `[${c.id}] ${c.title}: ${c.text}`);
  return `Policy: ${policy && policy.title}\nClauses:\n${lines.join('\n')}`;
}

// Deterministic rupee-figure reader. Numbers come from TEXT via regex, NEVER
// from the LLM. Shared by extractUserAmount (the user's own stated figure) and
// the uploaded-policy parser (lib/upload) so both read amounts the same way —
// this is the single source of truth behind the "card numbers never come from
// the model" guarantee, for the bundled policy AND for uploads.
const RUPEE_RE = /(?:₹|rs\.?\s*|inr\s*)\s*([\d,]{2,})/i;
function extractAmount(text, re) {
  const m = String(text || '').match(re || RUPEE_RE);
  if (!m) return null;
  const n = parseInt(m[1].replace(/,/g, ''), 10);
  return Number.isFinite(n) ? n : null;
}

// Pull a rupee figure the USER stated (never the LLM). Used only to label the
// user's own amount on a visual card.
function extractUserAmount(question) {
  return extractAmount(question);
}

// Build the visual-answer card purely from the trusted clause data — numbers
// NEVER come from the LLM. The only user-derived value is the user's own stated
// amount, clearly labelled. Returns null when the cited clause has no visual.
function visualForClause(citedId, policy, userAmount) {
  const clause = ((policy && policy.clauses) || []).find(
    (c) => String(c.id) === String(citedId),
  );
  if (!clause || !clause.visual) return null;
  const v = Object.assign({}, clause.visual, {
    clause_id: clause.id,
    clause_title: clause.title,
  });
  if (userAmount != null && v.accepts_user_value) {
    v.user_value = { label: 'You mentioned', value: userAmount, unit: '₹' };
  }
  return v;
}

module.exports = {
  parseAnswer,
  policyClauseIds,
  clauseContextBlock,
  extractAmount,
  extractUserAmount,
  visualForClause,
};
