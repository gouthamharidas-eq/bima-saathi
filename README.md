# Bima Saathi

A voice-first health-insurance claim companion for India. A user speaks a
question in their own Indian language; the app answers aloud in that language,
grounded **only** in a bundled mock policy, and cites the exact clause it used.

It is a single Node 20 + Express container that serves a static frontend and a
small API. It **boots and is fully usable without any secret key** — with no
key, the policy and UI still render and the voice features simply report that
voice is off.

## Quickstart

```sh
docker-compose up
```

Open http://localhost:3000. That is all — it builds and runs in one command,
with or without a Sarvam key.

## Add your own Sarvam key (enables voice + answers)

The key is read **only** from `SARVAM_API_KEY` and is never written to the repo
or the logs. Provide it either way:

```sh
# Option A: export in your shell, then run
export SARVAM_API_KEY=your_key_here
docker-compose up

# Option B: a local .env file (git-ignored)
cp .env.example .env
# edit .env and set SARVAM_API_KEY=your_key_here
docker-compose up
```

Running directly with Node (no Docker):

```sh
npm install
SARVAM_API_KEY=your_key_here npm start   # or omit the key to run voice-off
```

### Boots without a key

If `SARVAM_API_KEY` is unset or empty the server still starts and serves the
main screen. `GET /api/health` returns `keySet: false`, and `/api/stt`,
`/api/chat`, `/api/tts` return HTTP `503 {"error":"key_not_set"}` so the
frontend can show a calm "Voice is off — add a Sarvam key" banner. No key is
ever logged.

## API

| Method & path | Request | Response |
|---|---|---|
| `GET /` | — | `public/index.html` (static) |
| `GET /api/health` | — | `{ "ok": true, "keySet": <bool> }` |
| `GET /api/policy` | — | `{ "title", "clauses": [{ "id", "title", "text", "visual" }] }` |
| `POST /api/stt` | multipart: `audio` (webm/wav blob), `language` (`"unknown"` or e.g. `"hi-IN"`) | `{ "transcript", "language" }` · 503 `{"error":"key_not_set"}` with no key |
| `POST /api/chat` | JSON `{ "question", "language", "history": [{role, content}] }` | `{ "answer", "cited_id", "language", "visual" }` · 503 with no key |

The three key-spending endpoints (`/api/stt`, `/api/chat`, `/api/tts`) are
behind a lenient per-IP rate limit (returns `429 {"error":"rate_limited"}`), and
every response carries conservative security headers (`X-Content-Type-Options`,
`X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).

### Visual answers

Each clause in `data/policy.json` carries a `visual` object (an `amount`,
`limit`, `split`, `waiting`, `coverage` or `deduction` card). `/api/chat`
returns the `visual` for the cited clause so the frontend can *draw* the answer
— e.g. a ₹1,00,000 bill with ₹20,000 cut and ₹80,000 paid. **Every number on a
card comes from the trusted policy JSON, never from the LLM.** The only
user-derived value is the amount the user themselves stated, which is extracted
deterministically and clearly labelled "You mentioned".
| `POST /api/tts` | JSON `{ "text", "language" }` | `audio/wav` bytes · 503 with no key |

## Architecture

```
server.js          Thin HTTP layer: static public/ + the API above, security
                   headers, rate limiting, key handling, policy caching. Listens
                   only when run directly (importable by the tests).
lib/answer.js      Pure grounding/parsing logic — parseAnswer, policyClauseIds,
                   clauseContextBlock, extractUserAmount, visualForClause. No
                   I/O, no network: fully unit-testable.
lib/sarvam.js      Server-side Sarvam client (STT / chat / TTS) over Node's
                   built-in fetch + FormData. All outbound Sarvam calls live
                   here. Auth header: `api-subscription-key`.
data/policy.json   The mock Arogya Sanjeevani-style policy. The ONLY grounding
                   source for answers: { title, clauses: [{ id, title, text,
                   visual }] }.
public/            Static frontend (index.html, styles.css, app.js) — owned by
                   the frontend; the server serves it as-is.
test/              Unit tests (lib/answer) + keyless API smoke tests, on Node's
                   built-in runner — zero test dependencies.
Dockerfile         node:20-alpine, `npm ci --omit=dev`, runs `node server.js`.
.dockerignore      Keeps secrets (.env), node_modules, tests and designs OUT of
                   the built image.
docker-compose.yml Builds + runs, maps 3000:3000, passes SARVAM_API_KEY through
                   from the host env / .env (default empty).
```

## Tests

```sh
npm test      # node --test: unit tests for lib/answer + keyless API smoke tests
```

No test dependencies — it uses Node 20's built-in `node:test` runner. The API
tests import the app (which only binds a port when run directly) and assert the
keyless contract: `/api/health` → `keySet:false`, `/api/policy` serves the
policy, and the voice endpoints return `503` instead of crashing.

### Sarvam integration (models and endpoints)

All calls go to `https://api.sarvam.ai` with header `api-subscription-key`.

- **STT** — `POST /speech-to-text`, multipart, model `saaras:v3`. Sends the
  upload as field `file` with `language_code` (`"unknown"` auto-detects).
  Returns the transcript and the detected language code.
- **Chat** — `POST /v1/chat/completions`, OpenAI-style `messages[]`, model
  `sarvam-105b-conversations` (the older `sarvam-m` is deprecated and rejected).
  The system message is the contract's verbatim prompt plus the policy clauses;
  the model must answer only from them and return `{answer, cited_id}` JSON.
- **TTS** — `POST /text-to-speech`, model `bulbul:v3`, `target_language_code`
  and `speaker` (default `priya`; `anushka` is **not** valid on `bulbul:v3`).
  Override with `SARVAM_TTS_SPEAKER`. The base64 audio is decoded to WAV bytes
  and returned as `audio/wav`.

### Grounding and safety

`/api/chat` is grounded only on `data/policy.json`. The LLM reply is parsed
defensively: if it is not valid JSON the whole reply becomes the `answer` with
`cited_id: null`; after parsing, `cited_id` is checked against the real clause
ids and nulled if it does not exist. The prompt forbids telling a user they are
"covered" or predicting claim approval — it states only what the policy says and
the next step.

## Notes

- `.env.example` ships with an empty `SARVAM_API_KEY=`. There is no real key
  anywhere in the repo, and the key is never logged.
- No build step: the frontend is plain static files.
