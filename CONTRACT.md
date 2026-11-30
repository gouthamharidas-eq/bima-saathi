# Bima Saathi — Web App Build Contract (FROZEN)

A voice-first health-insurance claim companion for India. User speaks a question in their
own Indian language, the app answers aloud in that language, grounded ONLY in a bundled mock
policy, citing the exact clause. Web app, dockerized, boots WITHOUT any secret key.

## Hard requirements (from the hackathon)
- Starts with `docker-compose up` — one command, serves on http://localhost:3000.
- Main screen loads and is usable WITHOUT any secret key. If `SARVAM_API_KEY` is unset,
  voice/answer features show a calm "Voice is off — add a Sarvam key" message, but the app
  still renders fully (policy visible, example questions visible, UI fully styled).
- NO secret key anywhere in the repo. Key is read only from `process.env.SARVAM_API_KEY`.
  Never log it. `.env.example` ships with an empty `SARVAM_API_KEY=`.
- All our own code, 300+ lines total.

## Stack
Node.js + Express, single container. Express serves `public/` statically AND exposes the API.
No build step (plain static frontend). Node 20.

## File ownership (do not touch the other agent's files)
- BACKEND agent: `server.js`, `lib/sarvam.js`, `data/policy.json`, `package.json`,
  `Dockerfile`, `docker-compose.yml`, `.env.example`, `README.md`
- FRONTEND agent: `public/index.html`, `public/styles.css`, `public/app.js`
  (inline any SVG/icons; fonts via Google Fonts only)

## API contract (backend serves these exact shapes; frontend calls them)
- `GET /` → serves `public/index.html`.
- `GET /api/health` → `{ "ok": true, "keySet": <bool> }`  (keySet = is SARVAM_API_KEY present)
- `GET /api/policy` → `{ "title": "...", "clauses": [ { "id": "3.1", "title": "...", "text": "..." }, ... ] }`
- `POST /api/stt` → multipart form: field `audio` (webm/wav blob), field `language` ("unknown" or e.g. "hi-IN").
   Returns `{ "transcript": "...", "language": "hi-IN" }`. If no key → HTTP 503 `{ "error": "key_not_set" }`.
- `POST /api/chat` → JSON `{ "question": "...", "language": "hi-IN", "history": [ {role, content}, ... ] }`.
   Returns `{ "answer": "...", "cited_id": "3.1", "language": "hi-IN" }`.
   Grounded ONLY on the policy clauses. If no key → 503 `{ "error": "key_not_set" }`.
- `POST /api/tts` → JSON `{ "text": "...", "language": "hi-IN" }`. Returns audio bytes
   (`Content-Type: audio/wav`). If no key → 503 `{ "error": "key_not_set" }`.

## LLM system prompt (backend uses verbatim in /api/chat)
"You are a warm, respectful health-insurance companion for someone who cannot read their
policy. Reply in the SAME language as the user, in 2-4 short spoken sentences, using ONLY the
policy clauses provided. Return JSON {\"answer\": string, \"cited_id\": string} and set cited_id
to the clause id you used. NEVER tell the user they are 'covered' and NEVER predict whether a
claim will be approved — say only what the policy states and the next step. If the clauses do
not answer the question, say so plainly and suggest contacting the insurer or TPA. When the
news is bad (a denial or a large deduction), open with one reassuring line."

## Sarvam API reference (BACKEND: read these for exact request shapes)
Working Swift implementations to copy endpoint/params/headers from:
- /Users/gowtham/hackathon/boli/ios/Boli/Sources/Voice/SarvamClient.swift
- /Users/gowtham/myequal-ai-ios-app/EqualAI/Features/Settings/InterpreterPOC/InterpreterPOCEngine.swift
Known shapes (verify against the files / https://docs.sarvam.ai):
- STT: POST https://api.sarvam.ai/speech-to-text  (multipart; model saaras; field `language_code`, "unknown" to auto-detect)
- Chat: POST https://api.sarvam.ai/v1/chat/completions  (OpenAI-style; model `sarvam-m` — verify current; messages[])
- TTS: POST https://api.sarvam.ai/text-to-speech  (model bulbul; `target_language_code`, `speaker`, output wav)
- Auth header on all: `api-subscription-key: <SARVAM_API_KEY>`
Keep the LLM robust: if it returns non-JSON, fall back to treating the whole reply as `answer`
and `cited_id: null`. After answering, verify cited_id exists in the policy; if not, null it.

## Mock policy (data/policy.json) — Arogya Sanjeevani-style, with clause ids
Include at least: 1.1 Sum Insured ₹5,00,000 · 3.1 Room rent 2% of SI, max ₹5,000/day ·
3.2 ICU 5% of SI · 3.3 Proportionate deduction (room above limit scales the whole bill) ·
4.1 Co-pay 5% · 7.1 Pre-existing disease 36-month waiting · 7.3 Initial 30-day waiting ·
8.x Exclusions (cosmetic, dental unless accident, etc.). Short, realistic clause text.

## Design language (FRONTEND)
Warm, trustworthy, Bharat-first. Primary teal #0E7C6B, deep teal #0A5D50, marigold accent
#E8912A, warm-paper background (#F6F1E7 light). Full light + dark support via CSS tokens.
Mobile-first, one-hand use, very large hold-to-talk mic button as the hero. Chat bubbles;
highlight the cited clause. A language selector (Hindi default + Auto; include hi, ta, te, bn,
mr, kn, en). Tappable starter questions (run /api/chat directly, no mic) so it's demoable
without speaking: "Can I take a private room?", "Why was ₹20,000 deducted?", "What is not
covered?", "What is my co-payment?". Devanagari/regional support (Noto Sans + Noto Sans
Devanagari via Google Fonts). Accessible: ARIA, visible focus, high contrast, reduced-motion.
Microcopy simple and warm, for low-literacy users. Show a gentle "Voice is off — add a Sarvam
key" banner when GET /api/health returns keySet:false (app still fully usable to browse).

## Frontend voice flow
1. On load: GET /api/health and GET /api/policy; render policy header + starter questions.
2. Press-and-hold the mic (MediaRecorder) → release to send (ignore holds < 400ms; show
   "Listening…"). Record audio, POST to /api/stt with the selector language.
3. Append the user's transcript as a bubble. POST /api/chat with transcript + last 2 turns.
4. Append the answer bubble, highlight the cited clause. POST /api/tts, play the audio.
   Show a "thinking…" state during the round-trip so it never looks frozen.
5. Starter-question taps skip step 2-3's STT and call /api/chat directly.
6. Errors: empty/short transcript → "Sorry, I didn't catch that, please say it again."
   Network/timeout → inline retry. key_not_set (503) → show the "Voice is off" banner.
