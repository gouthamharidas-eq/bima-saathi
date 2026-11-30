![Bima Saathi](docs/hero.png)

# Bima Saathi

**Ask your health policy a question in your own language, by voice. Hear the answer back, see it drawn as a card, and read the exact clause it came from.**

## What makes it different

| | |
|---|---|
| **Accuracy-first visual answer cards** | The numbers on every card (amounts, limits, percentages, waiting periods) are read straight from the policy text by regex. They are never produced by the LLM, so a card cannot show an invented figure. |
| **Voice-first, 7 Indian languages** | Hindi, Tamil, Telugu, Bengali, Marathi, Kannada, English (plus auto-detect). Press-and-hold the mic, or tap a starter question. The answer is spoken back in your language. |
| **Bring your own policy** | Use the bundled sample policy, or upload your own policy PDF. Answers are then grounded in your document and cite its exact clause. |

Single Node 20 + Express container, vanilla-JS frontend, Docker, CI. It **boots and renders without any secret key**; only the voice endpoints need one.

- **Live demo: https://bima-saathi-87d2.onrender.com** _(free tier — first request after idle can take ~30-50s to wake)_
- Demo video: _TBD (add link here; a local copy is in `demo-media/demo.mp4`)_

## How it works (4-step wizard)

1. **Pick your language** (7 Indian languages, or auto-detect).
2. **Choose a policy**: the bundled sample, or upload your own PDF.
3. **Ask**: press-hold the mic, or tap a starter question.
4. **Get the answer**: spoken in your language, plus a visual card and the cited policy clause.

### Accuracy scope (what is and isn't the model)

| Part | Source |
|---|---|
| Visual card numbers | Policy / uploaded PDF text, extracted by regex (`lib/answer.js`, `lib/upload.js`). Never the LLM. |
| Which clause is cited | The model picks a clause id; it is checked against the active policy's real ids and nulled if unknown. |
| Spoken answer | The model's plain-language explanation, grounded in the active policy's clauses (the prompt forbids saying "covered" or predicting claim approval). It is model output, so it is not covered by the card-number guarantee. |
| User's own amount | Extracted deterministically from the question and labelled "You mentioned". |

### Visual kinds

`amount`, `limit`, `split`, `waiting`, `coverage`, `deduction`, and `quote`.
`quote` is used for uploaded clauses with no trustworthy number: the clause is shown verbatim instead of inventing a figure. Uploaded clauses can produce `split`, `waiting`, `limit`, `amount`, `coverage` or `quote`; `deduction` appears in the bundled sample policy.

## Quickstart

```sh
docker-compose up
```

Open http://localhost:3000. Works with or without a Sarvam key.

Without Docker:

```sh
npm install
SARVAM_API_KEY=your_key_here npm start   # omit the key to run voice-off
```

### Sarvam key (enables voice + answers)

Read only from `SARVAM_API_KEY`; never written to the repo or logs.

```sh
export SARVAM_API_KEY=your_key_here && docker-compose up
# or: cp .env.example .env, set SARVAM_API_KEY, then docker-compose up
```

With no key the server still starts: `GET /api/health` returns `keySet: false`, and `/api/stt`, `/api/chat`, `/api/tts` return `503 {"error":"key_not_set"}` so the UI shows a calm "Voice is off" banner. `/api/policy` and `/api/policy/upload` work without a key.

## API

| Method & path | Request | Response |
|---|---|---|
| `GET /` | none | `public/index.html` (static) |
| `GET /api/health` | none | `{ "ok": true, "keySet": <bool> }` |
| `GET /api/policy` | none | Bundled sample: `{ "title", "clauses": [{ "id", "title", "text", "visual" }] }` |
| `POST /api/policy/upload` | multipart: `file` (PDF only, max 10 MB) | `{ "policy_id", "title", "clauses": [{ "id", "title", "text", "visual" }] }`. Errors: `415 not_pdf` (non-PDF), `400 no_file`, `413 too_large`, `422 no_text` (scanned/empty PDF) or `422 parse_failed`. Works without a key. |
| `POST /api/stt` | multipart: `audio` (webm/wav blob), `language` (`"unknown"` or e.g. `"hi-IN"`) | `{ "transcript", "language" }`; 503 with no key |
| `POST /api/chat` | JSON `{ "question", "language", "history": [{role, content}], "policy_id"? }` | `{ "answer", "cited_id", "language", "visual" }`; 503 with no key. `policy_id` (optional) grounds the answer on an uploaded policy; omit it to use the bundled sample. |
| `POST /api/tts` | JSON `{ "text", "language" }` | `audio/wav` bytes; 503 with no key |

`/api/policy/upload`, `/api/stt`, `/api/chat` and `/api/tts` sit behind a lenient per-IP rate limit (`429 {"error":"rate_limited"}`). Responses carry conservative security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).

Uploaded policies are held **in memory only** (30-minute sliding TTL, max 100 retained); the PDF bytes are discarded after parsing and nothing is written to disk. Scanned PDFs are not OCR'd (they return `422 no_text`).

## Architecture

```
server.js           HTTP layer: static public/, the API above, security headers,
                    rate limiting, key handling, in-memory uploaded-policy store.
lib/answer.js       Pure grounding/parsing: parseAnswer, policyClauseIds,
                    clauseContextBlock, extractAmount, extractUserAmount,
                    visualForClause. No I/O.
lib/upload.js       Pure, testable PDF-text -> policy parsing: splits extracted
                    text into clauses and builds each clause's visual card by regex.
lib/sarvam.js       Server-side Sarvam client (STT / chat / TTS) over built-in fetch.
data/policy.json    The bundled mock Arogya Sanjeevani-style sample policy
                    ({ title, clauses: [{ id, title, text, visual }] }).
public/             Static frontend (index.html, styles.css, app.js): the 4-step wizard.
test/               answer.test.js, upload.test.js, api.test.js (Node's built-in
                    runner) + test/fixtures/ (sample-policy.pdf).
Dockerfile          node:20-alpine, `npm ci --omit=dev`, runs `node server.js`.
docker-compose.yml  Builds + runs, maps 3000:3000, passes SARVAM_API_KEY through.
render.yaml         Render Blueprint (free web service).
CONTRACT.md         The ORIGINAL frozen build spec (historical). This README is
                    the current source of truth.
```

Dependencies: `express`, `multer` (uploads), `pdf-parse` (PDF text extraction). Dev: `eslint`.

### Grounding

`/api/chat` is grounded on the **active policy**: the uploaded policy when a valid `policy_id` is sent, otherwise the bundled `data/policy.json`. The LLM reply is parsed defensively (non-JSON becomes the answer with `cited_id: null`), and `cited_id` is verified against the active policy's clause ids. The visual card is built from the cited clause's own data.

### Sarvam integration

All calls go to `https://api.sarvam.ai` with header `api-subscription-key`.

- **STT**: `POST /speech-to-text`, model `saaras:v3` (`"unknown"` auto-detects the language).
- **Chat**: `POST /v1/chat/completions`, model `sarvam-105b-conversations`; returns `{answer, cited_id}` JSON.
- **TTS**: `POST /text-to-speech`, model `bulbul:v3`, default speaker `priya` (override with `SARVAM_TTS_SPEAKER`); returned as `audio/wav`.

## Tests & lint

```sh
npm run lint   # ESLint
npm test       # node --test: answer + upload unit tests, keyless API smoke tests
```

CI (`.github/workflows/ci.yml`) runs lint and tests on Node 20 and builds the Docker image, booting it keyless to check `/api/health`.

## Deploy a live link (Render, free)

1. Push the repo to GitHub, then in Render choose **New > Blueprint** and select it. Render reads `render.yaml` (free web service, build `npm ci`, start `node server.js`, health check `/api/health`).
2. In the Render dashboard, open the service **Environment** tab and set `SARVAM_API_KEY`. Never put the key in the repo (`render.yaml` marks it `sync: false`).
3. Free-tier services sleep when idle, so the first request can take **~30-50 s** to cold start. Open the link and let it warm up before judging or demoing.

Live URL: https://bima-saathi-87d2.onrender.com · Demo video: _TBD_

## License

MIT. See [LICENSE](LICENSE).
