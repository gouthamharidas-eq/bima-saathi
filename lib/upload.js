'use strict';

// Pure, deterministic parsing for an UPLOADED policy PDF. This module never
// touches the filesystem, the network or the PDF binary — it takes the plain
// TEXT that pdf-parse extracted and turns it into the SAME policy shape the
// frontend already renders from /api/policy:
//   { title, clauses: [ { id, title, text, visual }, ... ] }
//
// THE ACCURACY GUARANTEE. Every number on a visual card is read from the
// EXTRACTED TEXT by regex in visualFromText() below — never from the LLM. The
// model only ever chooses which clause id to cite; the card for that clause is
// built here from the clause's own text. So the guarantee that holds for the
// bundled sample policy ("card numbers never come from the model") holds for
// uploads too. When a clause has no number we can trust, it renders a plain
// "quote" card instead of inventing one.

const { extractAmount } = require('./answer');

const MAX_CLAUSES = 40; // keep the prompt + UI bounded for large documents
const MAX_CLAUSE_TEXT = 800; // chars kept per clause
const MIN_ALNUM = 20; // below this, treat as a scanned/empty PDF (no_text)
const TITLE_MAX = 90;
const QUOTE_MAX = 200;

// A leading clause marker: an optional "Clause/Section" word, then a dotted
// number (1, 1.1, 10.2.3), then a separator. e.g. "3.1 Room Rent: ...".
const CLAUSE_RE =
  /^\s*(?:clause|section|sec|article|art|para|point)?\.?\s*(\d{1,3}(?:\.\d{1,3}){0,3})[\s.):\-–]+(\S.*)$/i;

function collapse(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

function snippet(text, max) {
  const s = collapse(text);
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).trim() + '…';
}

// Derive a short clause title from the clause body: the part before the first
// colon if it is short, else the first sentence, else the first few words.
function titleFromBody(body, id) {
  const s = collapse(body);
  const colon = s.indexOf(':');
  if (colon > 0 && colon <= 60) return trimTitle(s.slice(0, colon));
  const dot = s.search(/[.!?](\s|$)/);
  if (dot > 0 && dot <= 70) return trimTitle(s.slice(0, dot));
  const words = s.split(' ').slice(0, 8).join(' ');
  return trimTitle(words) || `Clause ${id}`;
}

function trimTitle(s) {
  return collapse(s).replace(/[:\-–\s]+$/, '').slice(0, TITLE_MAX);
}

// Split extracted text into clauses by numbered/heading sections. Continuation
// lines (wrapped text that does not start a new clause) are joined into the
// current clause. Falls back to blank-line paragraphs when a document carries
// no numbered headings at all.
function splitClauses(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+$/, ''));
  const clauses = [];
  let cur = null;
  let sawClause = false;

  for (const line of lines) {
    const m = line.match(CLAUSE_RE);
    if (m) {
      sawClause = true;
      if (cur) clauses.push(cur);
      cur = { id: m[1], body: m[2].trim() };
    } else if (cur) {
      const t = line.trim();
      if (t) cur.body += ' ' + t; // join wrapped continuation
    }
  }
  if (cur) clauses.push(cur);

  if (!sawClause) return splitParagraphs(text);

  return clauses
    .map((c) => finishClause(c.id, c.body))
    .filter(Boolean)
    .slice(0, MAX_CLAUSES);
}

// Fallback for documents with no numbered headings: one clause per paragraph.
function splitParagraphs(text) {
  const paras = String(text || '')
    .split(/\n\s*\n+/)
    .map((p) => collapse(p))
    .filter((p) => p.length > 1);
  return paras
    .map((body, i) => finishClause(String(i + 1), body))
    .filter(Boolean)
    .slice(0, MAX_CLAUSES);
}

function finishClause(id, rawBody) {
  const text = snippet(rawBody, MAX_CLAUSE_TEXT);
  if (!text || !/[a-z0-9]/i.test(text)) return null;
  const title = titleFromBody(rawBody, id);
  const clause = { id: String(id), title, text };
  clause.visual = visualFromText(clause);
  return clause;
}

// Build a deterministic visual for a clause from ITS OWN text. Numbers are read
// from the text by regex (never the LLM). Returns a card of the best-matching
// kind, or a plain "quote" card when there is no number we can stand behind.
function visualFromText(clause) {
  const text = String((clause && clause.text) || '');
  const title = (clause && clause.title) || 'From your policy';

  // 1) Co-payment / share → split (you vs policy)
  const pctM = text.match(/(\d{1,3}(?:\.\d+)?)\s*(?:%|per\s?cent|percent)/i);
  if (pctM && /\b(co-?pay|co-?payment|your share|you pay|deductible|share of)\b/i.test(text)) {
    const p = Math.max(0, Math.min(100, Math.round(parseFloat(pctM[1]))));
    if (p > 0 && p < 100) {
      return {
        kind: 'split',
        tone: 'neutral',
        title,
        parts: [
          { label: 'You pay', percent: p, tone: 'caution' },
          { label: 'Policy pays', percent: 100 - p, tone: 'good' },
        ],
        note: 'Your share of each approved claim.',
      };
    }
  }

  // 2) Waiting / cooling period → waiting
  const durM = text.match(/(\d{1,3})\s*(day|days|month|months|year|years)\b/i);
  if (durM && /\b(wait|waiting|after|continuous|period|pre-?existing|initial|cooling)\b/i.test(text)) {
    const unit = durM[2].toLowerCase().replace(/s?$/, 's'); // days/months/years
    return {
      kind: 'waiting',
      tone: 'caution',
      title,
      primary: { value: parseInt(durM[1], 10), unit },
      note: snippet(text, 130),
    };
  }

  // 3) A capped rupee figure (up to / max / per day) → limit
  const amount = extractAmount(text);
  if (amount != null && /\b(up ?to|upto|maximum|max|per day|\/day|a day|limit|cap|capped|sub-?limit)\b/i.test(text)) {
    const perDay = /\b(per day|\/day|a day|per-day|daily)\b/i.test(text);
    return {
      kind: 'limit',
      tone: 'neutral',
      title,
      primary: { value: amount, unit: '₹', suffix: perDay ? '/day' : '' },
      note: snippet(text, 130),
    };
  }

  // 4) A plain rupee figure (sum insured, benefit amount) → amount
  if (amount != null) {
    return {
      kind: 'amount',
      tone: 'good',
      title,
      primary: { value: amount, unit: '₹' },
      note: snippet(text, 130),
    };
  }

  // 5) An exclusion / "not covered" clause → coverage
  if (/\b(not covered|not payable|excluded|exclusion|shall not be|no claim|not reimburs)/i.test(text)) {
    return {
      kind: 'coverage',
      tone: 'bad',
      title,
      covered: false,
      exceptions: exceptionsFrom(text),
    };
  }
  if (/\b(is covered|are covered|covered under|will be covered)\b/i.test(text)) {
    return {
      kind: 'coverage',
      tone: 'good',
      title,
      covered: true,
      exceptions: exceptionsFrom(text),
    };
  }

  // 6) Nothing numeric we can trust → quote the clause verbatim (no invented numbers)
  return { kind: 'quote', tone: 'neutral', title, quote: snippet(text, QUOTE_MAX) };
}

// Pull an "unless/except ..." exception phrase out of an exclusion clause and
// present it verbatim (never reworded into an invented promise).
function exceptionsFrom(text) {
  const out = [];
  const m = text.match(/\b(unless|except(?:\s+(?:for|when|if))?)\b([^.;]+)/i);
  if (m) {
    const e = collapse(m[1] + ' ' + m[2]);
    if (e) out.push(e.charAt(0).toUpperCase() + e.slice(1));
  }
  return out.slice(0, 2);
}

// Derive a document title: the first non-empty line before the first clause,
// else a filename-derived fallback, else a generic label.
function deriveTitle(text, fallback) {
  const lines = String(text || '').split(/\r?\n/);
  for (const line of lines) {
    const t = collapse(line);
    if (!t) continue;
    if (CLAUSE_RE.test(line)) break; // reached the clauses
    if (/[a-z]/i.test(t) && t.length >= 3) return t.slice(0, TITLE_MAX);
  }
  return collapse(fallback).slice(0, TITLE_MAX) || 'Your uploaded policy';
}

// Build the full transient policy object from extracted PDF text. Returns null
// when there is no usable text (a scanned image, an empty or garbled PDF), so
// the caller can report a graceful error and keep the sample path working.
function buildPolicyFromText(text, fallbackTitle) {
  const raw = String(text || '');
  const alnum = (raw.match(/[a-z0-9]/gi) || []).length;
  if (alnum < MIN_ALNUM) return null;

  const clauses = splitClauses(raw);
  if (!clauses.length) return null;

  return {
    title: deriveTitle(raw, fallbackTitle),
    clauses,
    source: 'upload',
  };
}

module.exports = {
  buildPolicyFromText,
  splitClauses,
  visualFromText,
  deriveTitle,
};
