'use strict';

// Bima Saathi — Express server.
// Serves the static frontend (public/) and the voice/answer API defined in
// CONTRACT.md. Boots and serves the main screen even with NO Sarvam key: the
// three voice endpoints then return 503 {"error":"key_not_set"} and the UI
// shows its "Voice is off" state. The key is read ONLY from the environment
// and is never logged.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
// Require the parse function directly (not the package index, whose debug block
// reads a bundled test PDF when run as a main module). Pinned: pdf-parse@1.1.1.
const pdfParse = require('pdf-parse/lib/pdf-parse.js');
const sarvam = require('./lib/sarvam');
const {
  parseAnswer,
  policyClauseIds,
  clauseContextBlock,
  extractUserAmount,
  visualForClause,
} = require('./lib/answer');
const { buildPolicyFromText } = require('./lib/upload');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const POLICY_PATH = path.join(__dirname, 'data', 'policy.json');

// System prompt: the base contract from CONTRACT.md, extended with a hard
// numeric-grounding rule. The model must never state a rupee amount, percentage
// or time period that is not verbatim in the provided clauses — the trusted
// figures live on the visual card (built from policy text via regex), not here.
const SYSTEM_PROMPT =
  "You are a warm, respectful health-insurance companion for someone who cannot read their " +
  "policy. Reply in the SAME language as the user, in 2-4 short spoken sentences, using ONLY the " +
  "policy clauses provided. Return ONLY a JSON object {\"answer\": string, \"cited_id\": string} with " +
  "no text before or after it, and ALWAYS set cited_id to the id of the clause your answer is based " +
  "on (use null only when no clause is relevant). NEVER tell the user they are 'covered' and NEVER predict whether a " +
  "claim will be approved — say only what the policy states and the next step. " +
  "NEVER state a specific rupee amount, percentage, or time period (days/months/years) in your " +
  "answer unless that exact figure appears verbatim in the clauses above — do not calculate, " +
  "scale, round, or guess a number. When a figure matters, refer the user to the amount shown on " +
  "their screen rather than inventing one. If the clauses do not answer the question, say so " +
  "plainly and suggest contacting the insurer or TPA. When the news is bad (a denial or a large " +
  "deduction), open with one reassuring line.";

// --- Key handling -----------------------------------------------------------
// Resolve per request so the server can start with no key and be usable later.
function getKey() {
  const k = process.env.SARVAM_API_KEY;
  return typeof k === 'string' && k.trim() ? k.trim() : null;
}

// --- Policy (loaded once, cached) ------------------------------------------
let policyCache = null;
function loadPolicy() {
  if (policyCache) return policyCache;
  const raw = fs.readFileSync(POLICY_PATH, 'utf8');
  policyCache = JSON.parse(raw);
  return policyCache;
}

// Pure grounding/parsing helpers (parseAnswer, policyClauseIds,
// clauseContextBlock, extractUserAmount, visualForClause) live in ./lib/answer
// so they can be unit-tested without the HTTP layer.

// --- Uploaded policies (transient, in-memory only) --------------------------
// A user can upload their own policy PDF; we parse it (lib/upload), hold the
// resulting policy object in memory keyed by an opaque id, and let /api/chat
// ground on it when that id is presented. Nothing is written to disk and the
// file bytes are discarded the moment parsing finishes. Entries expire so the
// process cannot grow without bound.
const UPLOAD_TTL_MS = 30 * 60 * 1000; // 30 min, refreshed on use
const UPLOAD_MAX = 100; // hard cap on retained uploaded policies
const uploadedPolicies = new Map(); // id -> { policy, expires }

function sweepUploads(now) {
  for (const [id, rec] of uploadedPolicies) {
    if (now > rec.expires) uploadedPolicies.delete(id);
  }
}
function storeUploadedPolicy(policy) {
  const now = Date.now();
  sweepUploads(now);
  while (uploadedPolicies.size >= UPLOAD_MAX) {
    uploadedPolicies.delete(uploadedPolicies.keys().next().value); // evict oldest
  }
  const id = crypto.randomUUID();
  uploadedPolicies.set(id, { policy, expires: now + UPLOAD_TTL_MS });
  return id;
}
// Resolve the ACTIVE policy for a request: the uploaded one when a valid id is
// presented (sliding TTL), otherwise the bundled sample. Backward compatible —
// a client that sends no id always gets the sample.
function resolvePolicy(policyId) {
  if (policyId && typeof policyId === 'string') {
    const now = Date.now();
    const rec = uploadedPolicies.get(policyId);
    if (rec && now <= rec.expires) {
      rec.expires = now + UPLOAD_TTL_MS;
      return rec.policy;
    }
  }
  return loadPolicy();
}

// A friendly, sanitised title from an uploaded filename (user-supplied; never
// trusted into anything but display text).
function titleFromFilename(name) {
  const base = String(name || '')
    .replace(/^.*[\\/]/, '')
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/[^\p{L}\p{N} .,&()]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return base.slice(0, 90) || 'Your uploaded policy';
}

// Dedicated multer for the PDF upload: 10 MB cap, single file, PDFs only.
const uploadPdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') return cb(null, true);
    const err = new Error('not_pdf');
    err.code = 'NOT_PDF';
    cb(err);
  },
});

// --- Rate limiting (in-memory, per-IP fixed window) -------------------------
const RL_WINDOW_MS = 60 * 1000;
const RL_MAX = 120; // combined requests/window/IP across the voice endpoints
const rlHits = new Map();
function rateLimit(req, res, next) {
  const now = Date.now();
  if (rlHits.size > 5000) {
    for (const [k, v] of rlHits) if (now > v.reset) rlHits.delete(k);
  }
  const ip = req.ip || 'unknown';
  const rec = rlHits.get(ip);
  if (!rec || now > rec.reset) {
    rlHits.set(ip, { count: 1, reset: now + RL_WINDOW_MS });
    return next();
  }
  rec.count += 1;
  if (rec.count > RL_MAX) {
    res.set('Retry-After', String(Math.ceil((rec.reset - now) / 1000)));
    return res.status(429).json({ error: 'rate_limited' });
  }
  next();
}

// --- App --------------------------------------------------------------------
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // correct req.ip behind Render's / a single proxy
app.use(express.json({ limit: '256kb' }));

// Conservative security headers (no dependency). A strict CSP is intentionally
// omitted because the static frontend relies on inline styles and Google Fonts;
// these headers are safe for it and cost nothing.
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'SAMEORIGIN');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Permissions-Policy', 'geolocation=(), camera=()');
  next();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB is plenty for a short turn
});

// Health — always 200, reports whether a key is configured.
app.get('/api/health', (req, res) => {
  res.json({ ok: true, keySet: getKey() !== null });
});

// Policy — the grounding source the frontend renders.
app.get('/api/policy', (req, res) => {
  try {
    res.json(loadPolicy());
  } catch (err) {
    console.error('Failed to load policy:', err.message);
    res.status(500).json({ error: 'policy_unavailable' });
  }
});

// Policy upload — parse a user's own PDF into the SAME shape as /api/policy and
// return it with a transient id for /api/chat to ground on. Additive and
// key-independent (like /api/policy): it works with voice off; chatting about
// the uploaded policy is still gated by the Sarvam key as usual. Nothing is
// persisted to disk and the file bytes are never logged.
app.post('/api/policy/upload', rateLimit, (req, res) => {
  uploadPdf.single('file')(req, res, async (err) => {
    if (err) {
      if (err.code === 'NOT_PDF') return res.status(415).json({ error: 'not_pdf' });
      if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'too_large' });
      return res.status(400).json({ error: 'bad_upload' });
    }
    const file = req.file;
    if (!file || !file.buffer || file.buffer.length === 0) {
      return res.status(400).json({ error: 'no_file' });
    }
    // Defence in depth: confirm the PDF magic bytes even if the type was spoofed.
    if (file.buffer.length < 5 || file.buffer.toString('latin1', 0, 5) !== '%PDF-') {
      return res.status(415).json({ error: 'not_pdf' });
    }
    try {
      const parsed = await pdfParse(file.buffer);
      const text = parsed && typeof parsed.text === 'string' ? parsed.text : '';
      const policy = buildPolicyFromText(text, titleFromFilename(file.originalname));
      if (!policy) {
        // A scanned image or an empty/garbled PDF — no OCR; fail gracefully so
        // the sample path keeps working.
        return res.status(422).json({ error: 'no_text' });
      }
      const policyId = storeUploadedPolicy(policy);
      res.json(Object.assign({ policy_id: policyId }, policy));
    } catch (e) {
      // Never log the error object or any file content — just that it failed.
      console.error('PDF upload parse failed');
      res.status(422).json({ error: 'parse_failed' });
    }
  });
});

// Guard the three key-spending endpoints with a lenient in-memory rate limit so
// a runaway client can't burn Sarvam credits. Generous enough that a real demo
// (a few turns a minute) never trips it. Not a substitute for an edge limiter.
app.use('/api/stt', rateLimit);
app.use('/api/chat', rateLimit);
app.use('/api/tts', rateLimit);

// Speech-to-text. multipart: field `audio` (blob), field `language`.
app.post('/api/stt', upload.single('audio'), async (req, res) => {
  const key = getKey();
  if (!key) return res.status(503).json({ error: 'key_not_set' });
  if (!req.file || !req.file.buffer || req.file.buffer.length === 0) {
    return res.status(400).json({ error: 'no_audio' });
  }
  const language = (req.body && req.body.language) || 'unknown';
  try {
    const result = await sarvam.transcribe({
      key,
      audioBuffer: req.file.buffer,
      filename: req.file.originalname || 'turn.webm',
      mimeType: req.file.mimetype,
      languageCode: language,
    });
    res.json({ transcript: result.transcript, language: result.language });
  } catch (err) {
    console.error('STT failed:', err.message);
    res.status(502).json({ error: 'stt_failed' });
  }
});

// Chat — grounded ONLY on the policy clauses. Returns {answer, cited_id, language, visual}.
app.post('/api/chat', async (req, res) => {
  const key = getKey();
  if (!key) return res.status(503).json({ error: 'key_not_set' });

  const body = req.body || {};
  const question = typeof body.question === 'string' ? body.question.trim() : '';
  const language = typeof body.language === 'string' && body.language ? body.language : 'hi-IN';
  if (!question) return res.status(400).json({ error: 'no_question' });

  // Ground on the ACTIVE policy: the uploaded one when a valid policy_id is
  // presented, otherwise the bundled sample. The visual card is then built from
  // THIS policy's clause data — so uploaded answers cite the uploaded clause and
  // its numbers come from the uploaded text, never from the model.
  const policy = resolvePolicy(body.policy_id);

  // Keep only the last 2 turns of history and only valid role/content pairs.
  const history = Array.isArray(body.history)
    ? body.history
        .filter(
          (m) =>
            m &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string',
        )
        .slice(-2)
    : [];

  // Verbatim system prompt, then the policy context, then language hint.
  const systemContent =
    `${SYSTEM_PROMPT}\n\n${clauseContextBlock(policy)}\n\n` +
    `The user's selected language code is "${language}". Reply in that language. ` +
    `Only cite an id that appears in the clauses above. Set cited_id to the clause your answer ` +
    `draws on; use null only when no clause is relevant.`;

  const messages = [
    { role: 'system', content: systemContent },
    ...history.map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: question },
  ];

  try {
    const content = await sarvam.chat({ key, messages });
    const parsed = parseAnswer(content);
    const ids = policyClauseIds(policy);
    // Verify the cited clause actually exists in the ACTIVE policy; else null it.
    if (parsed.cited_id && !ids.has(parsed.cited_id)) {
      parsed.cited_id = null;
    }
    // The model sometimes returns a correct, grounded answer but omits cited_id
    // (plain prose instead of the JSON wrapper), which drops the visual card. When
    // that happens, recover the citation with ONE focused follow-up — the model
    // only NAMES which clause its own answer used, and we re-validate the id
    // against the real clause set. This can restore a missing card but never
    // fabricate a wrong one (an unrecognised id is ignored).
    if (!parsed.cited_id && parsed.answer) {
      try {
        const idContent = await sarvam.chat({
          key,
          messages: [
            {
              role: 'system',
              content:
                `${clauseContextBlock(policy)}\n\n` +
                'A user asked a health-insurance question and received the answer below. ' +
                'Reply with ONLY a JSON object {"cited_id": string} naming the single clause ' +
                'id from the list above that the answer is based on. Use exactly one id that ' +
                'appears in the list, or null if none truly applies. No other text.',
            },
            { role: 'user', content: `Question: ${question}\n\nAnswer: ${parsed.answer}` },
          ],
        });
        let rid = parseAnswer(idContent).cited_id;
        if (!(rid && ids.has(rid))) {
          rid = [...ids].find((id) =>
            new RegExp(`(^|[^\\d.])${id.replace('.', '\\.')}([^\\d]|$)`).test(idContent),
          ) || null;
        }
        if (rid && ids.has(rid)) parsed.cited_id = rid;
      } catch (e) {
        // Recovery is best-effort; keep the grounded answer with no card.
      }
    }
    const visual = visualForClause(parsed.cited_id, policy, extractUserAmount(question));
    res.json({ answer: parsed.answer, cited_id: parsed.cited_id, language, visual });
  } catch (err) {
    console.error('Chat failed:', err.message);
    res.status(502).json({ error: 'chat_failed' });
  }
});

// Text-to-speech. JSON {text, language} → audio/wav bytes.
app.post('/api/tts', async (req, res) => {
  const key = getKey();
  if (!key) return res.status(503).json({ error: 'key_not_set' });

  const body = req.body || {};
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  const language = typeof body.language === 'string' && body.language ? body.language : 'hi-IN';
  if (!text) return res.status(400).json({ error: 'no_text' });

  try {
    const wav = await sarvam.synthesize({ key, text, languageCode: language });
    res.set('Content-Type', 'audio/wav');
    res.set('Content-Length', String(wav.length));
    res.send(wav);
  } catch (err) {
    console.error('TTS failed:', err.message);
    res.status(502).json({ error: 'tts_failed' });
  }
});

// Static frontend. Serves public/index.html at "/" when it exists.
app.use(express.static(PUBLIC_DIR));

// Fallback for "/" before the frontend ships its index.html, so the server is
// demonstrably up even in a backend-only checkout.
app.get('/', (req, res) => {
  const indexPath = path.join(PUBLIC_DIR, 'index.html');
  if (fs.existsSync(indexPath)) return res.sendFile(indexPath);
  res
    .status(200)
    .type('html')
    .send(
      '<!doctype html><meta charset="utf-8"><title>Bima Saathi</title>' +
        '<body style="font-family:system-ui;padding:2rem;max-width:40rem;margin:auto">' +
        '<h1>Bima Saathi</h1><p>Backend is running. The frontend (public/index.html) ' +
        'is not built yet.</p><p>API: <code>/api/health</code>, <code>/api/policy</code>, ' +
        '<code>/api/stt</code>, <code>/api/chat</code>, <code>/api/tts</code>.</p></body>',
    );
});

// Multer / unexpected errors → clean JSON, never a stack to the client.
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.message);
  if (res.headersSent) return next(err);
  res.status(400).json({ error: 'bad_request' });
});

// Listen only when run directly (`node server.js`), so the app can be imported
// by the test suite without binding a port.
if (require.main === module) {
  const server = app.listen(PORT, () => {
    // Log boot state WITHOUT ever printing the key itself.
    console.log(
      `Bima Saathi server on :${PORT} — Sarvam key ${
        getKey() ? 'configured' : 'NOT set (voice features return 503)'
      }`,
    );
  });

  // Graceful shutdown: stop accepting connections and drain, so a container
  // orchestrator (Docker / Render) can recycle the instance cleanly. Force-exit
  // if connections refuse to close within the grace window.
  const shutdown = (signal) => {
    console.log(`Received ${signal}, shutting down.`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  for (const sig of ['SIGTERM', 'SIGINT']) {
    process.on(sig, () => shutdown(sig));
  }
}

module.exports = app;
