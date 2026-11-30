'use strict';

// Thin server-side client for the Sarvam APIs used by Bima Saathi.
// Endpoints / params / headers mirror the verified working iOS clients:
//   boli/ios/Boli/Sources/Voice/SarvamClient.swift
//   myequal-ai-ios-app/.../InterpreterPOC/InterpreterPOCEngine.swift
// Uses Node's built-in fetch / FormData / Blob (Node 20+). The key is passed
// in per call and is NEVER logged here or by callers.

const HOST = 'https://api.sarvam.ai';

// Models, pinned to what the reference clients actually use in production.
// `sarvam-m` is deprecated and rejected by the chat endpoint — do not use it.
const STT_MODEL = 'saaras:v3';
const CHAT_MODEL = 'sarvam-105b-conversations';
const TTS_MODEL = 'bulbul:v3';

// bulbul:v3 speaker (warm female voice). Overridable via env. Valid v3 speakers include
// priya, anushka is NOT valid on v3 — see Sarvam error list. "priya" is verified-good.
const TTS_SPEAKER = process.env.SARVAM_TTS_SPEAKER || 'priya';

const REQUEST_TIMEOUT_MS = 25000;

function authHeaders(key) {
  // Sarvam accepts the subscription key header; the reference clients also send
  // a Bearer header, so we mirror both for maximum compatibility.
  return {
    'api-subscription-key': key,
    Authorization: `Bearer ${key}`,
  };
}

async function withTimeout(doFetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await doFetch(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

class SarvamError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'SarvamError';
    this.status = status;
  }
}

async function readError(res) {
  // Read the body for diagnostics but keep it short and key-free.
  let detail = '';
  try {
    detail = (await res.text()).slice(0, 500);
  } catch {
    detail = '';
  }
  return new SarvamError(`Sarvam ${res.status}: ${detail}`, res.status);
}

// Batch speech-to-text. Pass languageCode "unknown" to let Sarvam auto-detect.
// Returns { transcript, language } where language is the detected code when
// Sarvam reports one, else the requested code.
async function transcribe({ key, audioBuffer, filename, mimeType, languageCode }) {
  const form = new FormData();
  form.append('model', STT_MODEL);
  form.append('language_code', languageCode || 'unknown');
  const blob = new Blob([audioBuffer], { type: mimeType || 'audio/wav' });
  form.append('file', blob, filename || 'turn.wav');

  const res = await withTimeout((signal) =>
    fetch(`${HOST}/speech-to-text`, {
      method: 'POST',
      headers: authHeaders(key),
      body: form,
      signal,
    }),
  );
  if (!res.ok) throw await readError(res);

  const json = await res.json();
  const transcript = typeof json.transcript === 'string' ? json.transcript : '';
  const detected =
    json.language_code ||
    (languageCode && languageCode !== 'unknown' ? languageCode : 'hi-IN');
  return { transcript, language: detected };
}

// OpenAI-style chat completion. `messages` is the full array (system + turns).
// Returns the raw assistant content string; grounding/parsing is the caller's job.
async function chat({ key, messages, temperature = 0.2, maxTokens = 700 }) {
  const payload = {
    model: CHAT_MODEL,
    messages,
    temperature,
    max_tokens: maxTokens,
  };
  const res = await withTimeout((signal) =>
    fetch(`${HOST}/v1/chat/completions`, {
      method: 'POST',
      headers: { ...authHeaders(key), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    }),
  );
  if (!res.ok) throw await readError(res);

  const json = await res.json();
  const content = json?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') {
    throw new SarvamError('Sarvam chat returned no message content', res.status);
  }
  return content;
}

// Text-to-speech. Returns a Buffer of WAV bytes (decoded from base64 audios[0]).
async function synthesize({ key, text, languageCode, speaker }) {
  const payload = {
    text,
    target_language_code: languageCode,
    speaker: speaker || TTS_SPEAKER,
    model: TTS_MODEL,
  };
  const res = await withTimeout((signal) =>
    fetch(`${HOST}/text-to-speech`, {
      method: 'POST',
      headers: { ...authHeaders(key), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    }),
  );
  if (!res.ok) throw await readError(res);

  const json = await res.json();
  const first = Array.isArray(json.audios) ? json.audios[0] : null;
  if (!first) throw new SarvamError('Sarvam TTS returned no audio', res.status);
  return Buffer.from(first, 'base64');
}

module.exports = {
  transcribe,
  chat,
  synthesize,
  SarvamError,
  models: { STT_MODEL, CHAT_MODEL, TTS_MODEL, TTS_SPEAKER },
};
