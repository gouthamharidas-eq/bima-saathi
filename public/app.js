/* ============================================================
   Bima Saathi — frontend logic (vanilla JS, no build step)
   Wires the frozen API: /api/health /api/policy /api/stt
   /api/chat /api/tts. Press-and-hold voice; tappable starters;
   clause-cited answers; graceful fallback with no key / no mic.

   UI chrome is English-forward (for any reader); the Indian-language
   power shows in the brand, the sample conversation, the starter
   glosses, and the live answers. The language selector controls the
   language the assistant SPEAKS its answer in.
   ============================================================ */
(function () {
  "use strict";

  /* ---------- Language model ----------
     Selector values are Sarvam codes (or "unknown" = auto-detect).
     locale = 2-letter key used for starter text + runtime copy. */
  function localeOf(value) {
    if (!value || value === "unknown") return "hi"; // auto shows Hindi, detects on speech
    return value.slice(0, 2);
  }
  // Concrete chat/tts language for a tapped (non-voice) question.
  function chatLangOf(value) {
    return !value || value === "unknown" ? "hi-IN" : value;
  }

  /* ---------- i18n ----------
     Chrome strings resolve against state.uiLocale (English). The
     per-language `starters` and conversational guidance are pulled
     by the SELECTED voice locale so the demo is authentically
     bilingual. */
  var I18N = {
    en: {
      hold: "Hold to talk", listening: "Listening…", thinking: "Thinking…",
      speaking: "Speaking…", stop: "Stop",
      hint: "Press & hold the mic, then ask your question",
      voiceOffBody: "Voice is off — add a Sarvam key to speak. You can still read your policy and tap a question below.",
      policyTitleFallback: "Your policy",
      clausesShow: "Show clauses", clausesHide: "Hide clauses",
      you: "You", saathi: "Bima Saathi",
      didntCatch: "Sorry, I didn’t catch that. Please hold the button and say it again.",
      networkError: "Could not connect. Please check your internet and try again.",
      chatError: "Something went wrong while answering. Please try again.",
      retry: "Try again",
      micDenied: "Microphone is blocked. You can still tap a question below to ask.",
      micUnavailable: "Voice input isn’t available here. Tap a question below to begin.",
      holdLonger: "Hold the button a little longer and speak.",
      starters: ["Can I take a private room?", "Why was ₹20,000 deducted?", "What is not covered?", "What is my co-payment?"]
    },
    hi: {
      hold: "बोलने के लिए दबाए रखें", listening: "सुन रहे हैं…", thinking: "समझ रहे हैं…",
      speaking: "बता रहे हैं…", stop: "रोकें",
      hint: "माइक दबाकर रखें, फिर अपना सवाल पूछें",
      voiceOffBody: "आवाज़ बंद है — बोलने के लिए Sarvam की जोड़ें। आप अभी भी पॉलिसी पढ़ सकते हैं और नीचे कोई सवाल दबा सकते हैं।",
      policyTitleFallback: "आपकी पॉलिसी",
      clausesShow: "क्लॉज़ देखें", clausesHide: "क्लॉज़ छिपाएँ",
      you: "आप", saathi: "बीमा साथी",
      didntCatch: "माफ़ कीजिए, समझ नहीं पाए। कृपया बटन दबाकर दोबारा बोलें।",
      networkError: "कनेक्ट नहीं हो पाया। कृपया इंटरनेट जाँचें और दोबारा कोशिश करें।",
      chatError: "जवाब देते समय कुछ गड़बड़ हुई। कृपया दोबारा कोशिश करें।",
      retry: "दोबारा कोशिश करें",
      micDenied: "माइक्रोफ़ोन बंद है। आप नीचे कोई सवाल दबाकर पूछ सकते हैं।",
      micUnavailable: "यहाँ आवाज़ से पूछना उपलब्ध नहीं है। शुरू करने के लिए नीचे कोई सवाल दबाएँ।",
      holdLonger: "बटन को थोड़ा और देर दबाकर बोलें।",
      starters: ["क्या मैं प्राइवेट कमरा ले सकता हूँ?", "₹20,000 क्यों काटे गए?", "क्या कवर नहीं है?", "मेरा को-पेमेंट कितना है?"]
    },
    mr: {
      starters: ["मी खाजगी खोली घेऊ शकतो का?", "₹20,000 का कापले गेले?", "काय कव्हर होत नाही?", "माझे को-पेमेंट किती आहे?"],
      didntCatch: "माफ करा, नीट ऐकू आले नाही. कृपया बटण दाबून पुन्हा बोला.",
      networkError: "कनेक्ट होऊ शकले नाही. कृपया इंटरनेट तपासा आणि पुन्हा प्रयत्न करा.",
      voiceOffBody: "आवाज बंद आहे — बोलण्यासाठी Sarvam की जोडा. तुम्ही तरीही पॉलिसी वाचू शकता आणि खाली प्रश्न दाबू शकता."
    },
    ta: {
      starters: ["நான் தனி அறை எடுக்கலாமா?", "₹20,000 ஏன் கழிக்கப்பட்டது?", "எது காப்பீடு செய்யப்படவில்லை?", "என் கோ-பேமெண்ட் எவ்வளவு?"],
      didntCatch: "மன்னிக்கவும், சரியாகக் கேட்கவில்லை. பட்டனை அழுத்திப் பிடித்து மீண்டும் சொல்லுங்கள்.",
      networkError: "இணைக்க முடியவில்லை. இணையத்தைச் சரிபார்த்து மீண்டும் முயலவும்.",
      voiceOffBody: "குரல் முடக்கப்பட்டுள்ளது — பேச Sarvam விசையைச் சேர்க்கவும். இப்போதும் பாலிசியைப் படிக்கலாம், கீழே கேள்வியை அழுத்தலாம்."
    },
    te: {
      starters: ["నేను ప్రైవేట్ గది తీసుకోవచ్చా?", "₹20,000 ఎందుకు తీసివేశారు?", "ఏది కవర్ కాదు?", "నా కో-పేమెంట్ ఎంత?"],
      didntCatch: "క్షమించండి, సరిగ్గా వినిపించలేదు. బటన్ నొక్కి పట్టుకుని మళ్ళీ చెప్పండి.",
      networkError: "కనెక్ట్ కాలేదు. దయచేసి ఇంటర్నెట్ చూసి మళ్ళీ ప్రయత్నించండి.",
      voiceOffBody: "వాయిస్ ఆఫ్‌లో ఉంది — మాట్లాడటానికి Sarvam కీని జోడించండి. మీరు ఇప్పటికీ పాలసీని చదవవచ్చు, కింద ప్రశ్నను నొక్కవచ్చు."
    },
    bn: {
      starters: ["আমি কি প্রাইভেট রুম নিতে পারি?", "₹20,000 কেন কাটা হলো?", "কী কভার করা নেই?", "আমার কো-পেমেন্ট কত?"],
      didntCatch: "দুঃখিত, ঠিকমতো শুনতে পাইনি। বোতাম চেপে ধরে আবার বলুন।",
      networkError: "সংযোগ করা গেল না। অনুগ্রহ করে ইন্টারনেট দেখে আবার চেষ্টা করুন।",
      voiceOffBody: "ভয়েস বন্ধ আছে — কথা বলতে একটি Sarvam কী যোগ করুন। আপনি এখনও পলিসি পড়তে পারেন এবং নিচে প্রশ্ন চাপতে পারেন।"
    },
    kn: {
      starters: ["ನಾನು ಖಾಸಗಿ ಕೊಠಡಿ ತೆಗೆದುಕೊಳ್ಳಬಹುದೇ?", "₹20,000 ಏಕೆ ಕಡಿತ ಮಾಡಲಾಯಿತು?", "ಏನು ಕವರ್ ಆಗಿಲ್ಲ?", "ನನ್ನ ಕೋ-ಪೇಮೆಂಟ್ ಎಷ್ಟು?"],
      didntCatch: "ಕ್ಷಮಿಸಿ, ಸರಿಯಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ಬಟನ್ ಒತ್ತಿ ಹಿಡಿದು ಮತ್ತೆ ಹೇಳಿ.",
      networkError: "ಸಂಪರ್ಕ ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
      voiceOffBody: "ಧ್ವನಿ ಆಫ್ ಆಗಿದೆ — ಮಾತನಾಡಲು Sarvam ಕೀ ಸೇರಿಸಿ. ನೀವು ಈಗಲೂ ಪಾಲಿಸಿ ಓದಬಹುದು, ಕೆಳಗೆ ಪ್ರಶ್ನೆ ಒತ್ತಬಹುದು."
    }
  };

  // Chrome strings: always English (state.uiLocale). Conversational
  // guidance falls back English -> Hindi if a locale omits a key.
  function t(key) {
    var pack = I18N[state.uiLocale] || I18N.en;
    if (pack[key] != null) return pack[key];
    if (I18N.en[key] != null) return I18N.en[key];
    return I18N.hi[key] != null ? I18N.hi[key] : key;
  }
  // A runtime message in the SELECTED voice locale (for the actual user).
  function tv(key) {
    var pack = I18N[state.locale] || I18N.hi;
    if (pack[key] != null) return pack[key];
    if (I18N.en[key] != null) return I18N.en[key];
    return key;
  }

  /* ---------- Illustration set (inline SVG, theme-aware) ----------
     Picture-icons let a non-reader SEE the concept. Shapes stroke in
     currentColor; soft fills (.f/.f2) mix from currentColor in CSS,
     so each illustration works in light AND dark. */
  var ILLO = {
    money: '<svg class="illo" viewBox="0 0 40 40" fill="none" aria-hidden="true"><circle class="f" cx="20" cy="20" r="14.5"/><circle cx="20" cy="20" r="14.5" stroke="currentColor" stroke-width="2.4"/><path d="M14.5 13.5h11M14.5 17.5h11M25 13.5c0 4-3 5.4-6.2 5.4H15.2l7.6 8.6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    room: '<svg class="illo" viewBox="0 0 40 40" fill="none" aria-hidden="true"><path class="f" d="M7 24h22a6 6 0 0 1 6 6v3H7z"/><path d="M7 13v20M7 24h28M35 33v-3a6 6 0 0 0-6-6H15" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><rect class="f2" x="10" y="18" width="9" height="6" rx="2.6"/><path d="M10 24v-4a2.4 2.4 0 0 1 2.4-2.4h4.2A2.4 2.4 0 0 1 19 20v4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    icu: '<svg class="illo" viewBox="0 0 40 40" fill="none" aria-hidden="true"><path class="f" d="M6 9h28a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2z"/><rect x="4" y="9" width="32" height="19" rx="3" stroke="currentColor" stroke-width="2.4"/><path d="M9 19h4l2.2-5 3 10 2.3-7 1.8 2H31" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 28v5M24 28v5M13 33h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    deduction: '<svg class="illo" viewBox="0 0 40 40" fill="none" aria-hidden="true"><path class="f" d="M18 6a13 13 0 1 0 13 13"/><path d="M18 6a13 13 0 1 0 13 13" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M18 6v13h13" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="2.6 3.4"/><path d="M28 28l7 7M35 29v6h-6" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    copay: '<svg class="illo" viewBox="0 0 40 40" fill="none" aria-hidden="true"><circle class="f" cx="20" cy="20" r="14.5"/><path class="f2" d="M20 5.5A14.5 14.5 0 0 1 32.9 13L20 20z"/><circle cx="20" cy="20" r="14.5" stroke="currentColor" stroke-width="2.4"/><path d="M20 20 32.9 13M20 20V5.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M14 24l12-12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="14.5" cy="15" r="1.7" fill="currentColor"/><circle cx="25.5" cy="26" r="1.7" fill="currentColor"/></svg>',
    calendar: '<svg class="illo" viewBox="0 0 40 40" fill="none" aria-hidden="true"><path class="f" d="M7 11h26a2 2 0 0 1 2 2v19a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V13a2 2 0 0 1 2-2z"/><rect x="5" y="11" width="30" height="23" rx="3" stroke="currentColor" stroke-width="2.4"/><path d="M5 17.5h30M13 7v6M27 7v6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="20" cy="25.5" r="6" fill="var(--surface)" stroke="currentColor" stroke-width="2.3"/><path d="M20 22v4l2.4 1.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    excluded: '<svg class="illo" viewBox="0 0 40 40" fill="none" aria-hidden="true"><path class="f" d="M10 5h11l9 9v21a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/><path d="M21 5v9h9M10 5h11l9 9v21a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><circle cx="20" cy="24" r="7.3" fill="var(--surface)"/><circle cx="20" cy="24" r="7.3" stroke="currentColor" stroke-width="2.4"/><path d="M15.2 19.2l9.6 9.6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    document: '<svg class="illo" viewBox="0 0 40 40" fill="none" aria-hidden="true"><path class="f" d="M10 5h11l9 9v21a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/><path d="M21 5v9h9M10 5h11l9 9v21a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M15 21h10M15 26h10M15 16h5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>'
  };

  // clause id -> concept picture
  function conceptForClause(id) {
    id = String(id);
    if (id === "1.1") return "money";
    if (id === "3.1") return "room";
    if (id === "3.2") return "icu";
    if (id === "3.3") return "deduction";
    if (id === "4.1") return "copay";
    if (id.charAt(0) === "7") return "calendar";
    if (id.charAt(0) === "8") return "excluded";
    return "document";
  }

  // starter question index -> concept picture (matches the frozen starter order)
  var STARTER_CONCEPTS = ["room", "deduction", "excluded", "copay"];

  function illo(concept) { return ILLO[concept] || ILLO.document; }

  /* ---------- Demo clauses (visual QA only) ----------
     Injected ONLY under ?preview=... when the real /api/policy has not
     answered (e.g. the static design server), so the clause/trust story
     and the cited-clause highlight are visible in screenshots. Never
     overrides real policy data. */
  var SAMPLE_CLAUSES = [
    { id: "1.1", title: "Sum Insured", text: "The total cover under this policy is ₹5,00,000 for the policy year. Every limit and deduction below is calculated on this Sum Insured (SI)." },
    { id: "3.1", title: "Room Rent Limit", text: "Room rent is covered up to 2% of the Sum Insured per day, with a maximum of ₹5,000 per day. A normal private room within this limit is allowed." },
    { id: "3.3", title: "Proportionate Deduction", text: "If you take a room costing more than the room-rent limit, the insurer pays only in proportion to the eligible room rent — so the whole bill, including doctor fees and tests, is scaled down the same way." },
    { id: "4.1", title: "Co-payment", text: "A co-payment of 5% applies to every admissible claim. This 5% is your share; the policy pays the remaining 95%." },
    { id: "7.1", title: "Pre-existing Disease Waiting Period", text: "Conditions that existed when the policy first started are covered only after 36 months of continuous cover." },
    { id: "8.1", title: "Exclusion — Cosmetic Surgery", text: "Cosmetic or plastic surgery is not covered, unless it is needed to treat an accident, burns or cancer and is certified by the doctor." }
  ];

  /* ============================================================
     VISUAL ANSWER CARDS — the hero under each spoken answer.
     Built ONLY from the server's `visual` object (numbers are never
     invented here; the sole user-derived figure is clearly labelled).
     Six kinds: amount · limit · split · waiting · coverage · deduction.
     Theme-aware; reveal + hero count-up are reduced-motion aware.
     ============================================================ */

  // A sample deduction visual (mirrors the live /api/chat shape) so the
  // landing + ?preview=answer show a real card with no network/key.
  var SAMPLE_DEDUCTION_VISUAL = {
    kind: "deduction", tone: "caution", icon: "scissors", title: "What happened to your bill",
    proportionate: true, accepts_user_value: true,
    example: { limit: 5000, bill: 100000, cut: 20000, paid: 80000, paid_percent: 80 },
    note: "A costlier room scaled the whole bill down in the same proportion.",
    clause_id: "3.3", clause_title: "Proportionate Deduction",
    user_value: { label: "You mentioned", value: 20000, unit: "₹" }
  };

  // One visual of every kind (clause shapes) — for the ?preview=gallery QA hook.
  var SAMPLE_VISUALS = [
    { kind: "amount", tone: "good", title: "Your total cover", primary: { value: 500000, unit: "₹" }, note: "The most your policy can pay in a year." },
    { kind: "limit", tone: "neutral", title: "Room rent limit", primary: { value: 5000, unit: "₹", suffix: "/day" }, secondary: [{ label: "= 2% of your cover", value: 2, unit: "%" }], note: "A costlier room scales the whole bill down." },
    { kind: "split", tone: "neutral", title: "Who pays what", parts: [{ label: "You pay", percent: 5, tone: "caution" }, { label: "Policy pays", percent: 95, tone: "good" }], note: "Your co-pay is 5% of the approved amount." },
    { kind: "waiting", tone: "caution", title: "Pre-existing conditions", primary: { value: 36, unit: "months" }, note: "Covered only after 36 months of continuous cover." },
    { kind: "coverage", tone: "bad", title: "Routine dental treatment", covered: false, exceptions: ["Covered if due to an accidental injury needing hospitalisation"] },
    SAMPLE_DEDUCTION_VISUAL
  ];

  function fmtINR(n) {
    var v = Number(n);
    if (!isFinite(v)) return String(n);
    return Math.round(v).toLocaleString("en-IN"); // Indian grouping: 5,00,000
  }
  // Humanise into lakh/crore where it divides cleanly; else grouped number.
  function humanINR(n) {
    var v = Number(n);
    if (!isFinite(v)) return "";
    if (v >= 10000000) return trimNum(v / 10000000) + " crore";
    if (v >= 100000) return trimNum(v / 100000) + " lakh";
    if (v >= 1000) return trimNum(v / 1000) + " thousand";
    return fmtINR(v);
  }
  function trimNum(x) { return String(Math.round(x * 100) / 100); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // Decorative, value-independent illustration fragments (theme-aware fills).
  var COIN_SVG =
    '<svg class="va-stage" viewBox="0 0 120 120" width="96" height="96" aria-hidden="true">' +
    '<g>' +
    '<ellipse class="coin vs-soft-m" style="animation-delay:.0s" cx="60" cy="92" rx="40" ry="13"/>' +
    '<ellipse class="coin vs-mari" style="animation-delay:.08s" cx="60" cy="78" rx="40" ry="13"/>' +
    '<path class="coin vs-mari" style="animation-delay:.08s" d="M20 78v8a40 13 0 0 0 80 0v-8z" opacity=".55"/>' +
    '<ellipse class="coin vs-mari" style="animation-delay:.16s" cx="60" cy="58" rx="40" ry="13"/>' +
    '<path class="coin vs-mari" style="animation-delay:.16s" d="M20 58v8a40 13 0 0 0 80 0v-8z" opacity=".55"/>' +
    '<ellipse class="coin vs-mari" style="animation-delay:.24s" cx="60" cy="38" rx="40" ry="13"/>' +
    '<ellipse class="coin" style="animation-delay:.24s" cx="60" cy="38" rx="31" ry="9" fill="none" stroke="var(--marigold-deep)" stroke-width="1.6" opacity=".7"/>' +
    '<text class="coin" style="animation-delay:.24s" x="60" y="43.5" text-anchor="middle" font-family="var(--font-display)" font-weight="800" font-size="18" fill="var(--marigold-deep)">₹</text>' +
    '</g>' +
    '<g transform="translate(86,18)"><circle cx="0" cy="0" r="15" class="vs-teal"/>' +
    '<path d="M-6 0l4 4 7.5-8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g>' +
    '</svg>';

  var ROOM_SVG =
    '<svg class="va-stage" viewBox="0 0 100 96" width="96" height="92" aria-hidden="true">' +
    '<path d="M14 46a36 36 0 0 1 72 0v30a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6z" class="vs-soft-t" stroke="var(--teal)" stroke-width="2"/>' +
    '<rect x="24" y="58" width="52" height="18" rx="4" class="vs-surface" stroke="var(--teal-deep)" stroke-width="2"/>' +
    '<rect x="27" y="52" width="16" height="10" rx="3" class="vs-teal"/>' +
    '<line x1="24" y1="66" x2="76" y2="66" stroke="var(--teal-deep)" stroke-width="2"/>' +
    '<path d="M50 24v12M44 30h12" stroke="var(--teal-deep)" stroke-width="3" stroke-linecap="round"/></svg>';

  function okDot() {
    return '<span class="dot"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-11"/></svg></span>';
  }
  function warnDot() {
    return '<span class="dot"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v9M12 18v.5"/></svg></span>';
  }
  function noDot() {
    return '<span class="dot"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></span>';
  }
  // a hero number span (count-up target); initial text is the FINAL value.
  function hero(to, fmtInr, suffix, prefix) {
    return '<span data-hero data-to="' + to + '" data-fmt="' + (fmtInr ? "inr" : "int") + '"' +
      (suffix ? ' data-suffix="' + esc(suffix) + '"' : "") +
      (prefix ? ' data-prefix="' + esc(prefix) + '"' : "") + ">" +
      (prefix || "") + (fmtInr ? fmtINR(to) : String(to)) + (suffix || "") + "</span>";
  }

  /* ---- per-kind builders: each returns the card's innerHTML ---- */
  function vaAmount(v) {
    var p = v.primary || {}, val = p.value || 0;
    var suf = p.suffix ? '<span class="va-amt-suf">' + esc(p.suffix) + "</span>" : "";
    var sub = (v.secondary && v.secondary.length)
      ? v.secondary.map(function (s) { return esc(s.label || (s.value + (s.unit || ""))); }).join(" · ")
      : "= " + esc(humanINR(val));
    return '<figcaption class="va-eyebrow">' + esc(v.title || "Your total cover") + "</figcaption>" +
      '<div class="va-row">' +
      '<div class="va-art va-art-coin" data-anim>' + COIN_SVG + "</div>" +
      '<div data-anim style="--d:.15s;">' +
      '<div class="va-amt va-amt-lg c-teal"><span class="rs">₹</span>' + hero(val, true) + suf + "</div>" +
      '<div class="va-amt-note">' + sub + "</div></div></div>" +
      (v.note ? '<p class="va-caption">' + esc(v.note) + "</p>" : "");
  }

  function vaLimit(v) {
    var p = v.primary || {}, val = p.value || 0, suf = p.suffix || "";
    var pct = (v.secondary && v.secondary[0]) ? v.secondary[0] : null;
    var pctLabel = pct ? esc(pct.label || ("= " + pct.value + (pct.unit || ""))) : "";
    var warnTxt = v.note ? esc(v.note) : "A costlier room scales the whole bill down.";
    var gauge =
      '<svg class="va-stage" viewBox="0 0 150 90" width="100%" height="90" aria-hidden="true" preserveAspectRatio="xMidYMid meet">' +
      '<path d="M12 44a44 44 0 0 1 88 0" fill="none" stroke="var(--teal)" stroke-width="11" stroke-linecap="round"/>' +
      '<path d="M100 44a44 44 0 0 0-14-31" fill="none" stroke="var(--marigold)" stroke-width="11" stroke-linecap="round"/>' +
      '<g class="lim-cap"><line x1="100" y1="44" x2="112" y2="33" stroke="var(--marigold-deep)" stroke-width="2.5" stroke-linecap="round"/>' +
      '<text x="116" y="30" class="v-lbl" font-size="11" fill="var(--marigold-deep)">cap</text></g>' +
      '<g class="lim-needle"><line x1="12" y1="44" x2="78" y2="20" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="12" cy="44" r="6" class="vs-ink"/><circle cx="12" cy="44" r="2.4" class="vs-surface"/></g>' +
      '<text x="56" y="70" text-anchor="middle" class="f-teal" font-family="var(--font-display)" font-weight="800" font-size="18"><tspan font-size="12">₹</tspan>' + fmtINR(val) + '<tspan font-size="11" fill="var(--ink-soft)"> ' + esc(suf) + '</tspan></text>' +
      (pctLabel ? '<text x="56" y="83" text-anchor="middle" class="v-lbl" font-size="10.5" fill="var(--ink-faint)">' + pctLabel + "</text>" : "") +
      "</svg>";
    return '<figcaption class="va-eyebrow">' + esc(v.title || "Your room, per day") + "</figcaption>" +
      '<div class="va-row"><div class="va-art va-art-room" data-anim>' + ROOM_SVG + "</div>" +
      '<div class="va-gauge" data-anim style="--d:.1s;">' + gauge + "</div></div>" +
      '<div class="va-chips">' +
      '<div class="va-chip ok">' + okDot() + "<span>Up to <b>₹" + fmtINR(val) + esc(suf) + "</b> &rarr; fully covered</span></div>" +
      '<div class="va-chip warn">' + warnDot() + "<span>" + warnTxt + "</span></div></div>";
  }

  function vaSplit(v) {
    var parts = Array.isArray(v.parts) ? v.parts.slice() : [];
    var policy = null, you = null;
    parts.forEach(function (pt) {
      if (pt.tone === "good" || (!policy && (you || pt.percent >= 50))) policy = policy || pt;
      if (pt.tone === "caution" || pt.tone === "bad") you = you || pt;
    });
    if (!policy) policy = parts.reduce(function (a, b) { return (a && a.percent >= b.percent) ? a : b; }, null);
    if (!you) you = parts.filter(function (p) { return p !== policy; })[0] || { percent: 0, label: "You pay" };
    var pPct = policy ? policy.percent : 0, yPct = you ? you.percent : 0;
    var base = 100000;
    var pAmt = Math.round(base * pPct / 100), yAmt = Math.round(base * yPct / 100);
    var pLabel = esc((policy && policy.label) || "Policy pays"), yLabel = esc((you && you.label) || "You pay");
    return '<figcaption class="va-eyebrow">' + esc(v.title || "Who pays what") + "</figcaption>" +
      '<div class="va-splitbar" data-anim>' +
      '<div class="va-seg va-seg-policy" style="flex-basis:' + pPct + '%"><span class="va-seg-pct">' + pPct + "%</span></div>" +
      '<div class="va-seg va-seg-you" style="flex-basis:' + yPct + '%"></div>' +
      "</div>" +
      '<div class="va-splitlegend">' +
      '<span class="va-leg"><i class="dotp"></i>' + pLabel + ' &middot; ₹' + fmtINR(pAmt) + "</span>" +
      '<span class="va-leg"><i class="doty"></i>' + yLabel + ' &middot; ₹' + fmtINR(yAmt) + "</span></div>" +
      '<p class="va-caption">The policy pays <b>' + hero(pPct, false, "%") + "</b> of every approved claim — your share is just <span class=\"cut\">" + yPct + "%</span>.</p>" +
      '<p class="va-sub">For every <b>₹' + fmtINR(base) + "</b> approved: policy ₹" + fmtINR(pAmt) + ", you ₹" + fmtINR(yAmt) + ".</p>";
  }

  function vaWaiting(v) {
    var p = v.primary || {}, val = p.value || 0, unit = p.unit || "months";
    var ushort = /day/.test(unit) ? "d" : "m";
    var cal =
      '<svg class="va-stage" viewBox="0 0 96 96" width="92" height="92" aria-hidden="true">' +
      '<rect x="12" y="16" width="72" height="68" rx="13" class="vs-surface" stroke="var(--line)" stroke-width="2"/>' +
      '<path d="M12 32a13 13 0 0 1 13-13h46a13 13 0 0 1 13 13v2H12z" class="vs-teal"/>' +
      '<rect x="28" y="10" width="6" height="16" rx="3" class="vs-teal-d"/>' +
      '<rect x="62" y="10" width="6" height="16" rx="3" class="vs-teal-d"/>' +
      '<text x="48" y="60" text-anchor="middle" class="f-teal" font-family="var(--font-display)" font-weight="800" font-size="30">' + val + "</text>" +
      '<text x="48" y="76" text-anchor="middle" class="v-lbl" font-size="11" fill="var(--ink-soft)">' + esc(unit) + "</text></svg>";
    var rail =
      '<svg class="va-stage" viewBox="0 0 230 70" width="100%" height="70" aria-hidden="true" preserveAspectRatio="xMidYMid meet">' +
      '<line x1="14" y1="34" x2="196" y2="34" stroke="var(--line)" stroke-width="6" stroke-linecap="round"/>' +
      '<line class="wait-prog" style="--len:182" x1="14" y1="34" x2="196" y2="34" stroke="var(--teal)" stroke-width="6" stroke-linecap="round" stroke-dasharray="2 10"/>' +
      '<circle cx="14" cy="34" r="6" class="vs-teal"/>' +
      '<text x="14" y="56" fill="var(--ink-faint)" font-family="var(--font-ui)" font-weight="700" font-size="10" text-anchor="middle">now</text>' +
      '<text x="196" y="58" class="f-mari" font-family="var(--font-ui)" font-weight="800" font-size="11" text-anchor="middle">' + val + ushort + "</text>" +
      '<g class="wait-lock" transform="translate(196,20)"><circle cx="0" cy="0" r="17" class="vs-mari"/>' +
      '<rect x="-8" y="-2" width="16" height="12" rx="3" fill="#fff"/>' +
      '<path d="M-5 -2v-4a5 5 0 0 1 10 0" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>' +
      '<circle cx="0" cy="4" r="2" class="vs-mari-d"/></g></svg>';
    return '<figcaption class="va-eyebrow">' + esc(v.title || "How long to wait") + "</figcaption>" +
      '<div class="va-row"><div class="va-art va-art-cal" data-anim>' + cal + "</div>" +
      '<div class="va-gauge" data-anim style="--d:.1s;">' + rail + "</div></div>" +
      (v.note ? '<p class="va-caption">' + esc(v.note) + "</p>" : "");
  }

  function vaCoverage(v) {
    var covered = v.covered === true;
    var exc = Array.isArray(v.exceptions) ? v.exceptions : [];
    var shield = covered
      ? '<svg class="va-stage" viewBox="0 0 96 104" width="88" height="96" aria-hidden="true">' +
        '<g class="cov-shield"><path d="M48 7l34 12v24c0 21-14.6 38-34 44C28.6 81 14 64 14 43V19L48 7z" class="vs-teal"/></g>' +
        '<path class="cov-mark" style="--len:40" d="M35 46l9 9 18-20" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      : '<svg class="va-stage" viewBox="0 0 96 104" width="88" height="96" aria-hidden="true">' +
        '<g class="cov-shield"><path d="M48 7l34 12v24c0 21-14.6 38-34 44C28.6 81 14 64 14 43V19L48 7z" class="vs-danger"/></g>' +
        '<path class="cov-mark" style="--len:38" d="M37 35l22 22M59 35l-22 22" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg>';
    var title = esc(v.title || "Is it covered?");
    var mainChip = covered
      ? '<div class="va-chip ok">' + okDot() + "<span>" + title + " — <b>covered</b></span></div>"
      : '<div class="va-chip no">' + noDot() + "<span>" + title + " — <b>not covered</b></span></div>";
    var excChips = exc.map(function (e) {
      return '<div class="va-chip warn">' + warnDot() + "<span>" + esc(e) + "</span></div>";
    }).join("");
    var honest = covered
      ? '<p class="va-sub">This is what the policy covers — it does not by itself approve your specific claim.</p>'
      : (exc.length ? "" : '<p class="va-sub">No exceptions are listed in this clause.</p>');
    return '<figcaption class="va-eyebrow">Is it covered?</figcaption>' +
      '<div class="va-cov"><div class="va-cov-art" data-anim>' + shield + "</div>" +
      '<div class="va-chips va-cov-chips" data-anim style="--d:.1s;">' + mainChip + excChips + "</div></div>" + honest;
  }

  function vaDeduction(v) {
    var ex = v.example || {};
    var bill = ex.bill || 0, cut = ex.cut || 0, paid = ex.paid || 0;
    var paidPct = ex.paid_percent != null ? ex.paid_percent : (bill ? Math.round(paid / bill * 100) : 80);
    // bar geometry: outline y 10..186 (h 176); cut is the top (100-paidPct)%
    var top = 10, bot = 186, H = bot - top;
    var cutLineY = +(top + H * (100 - paidPct) / 100).toFixed(1);
    var cutH = +(cutLineY - top).toFixed(1);
    var paidH = +(bot - cutLineY).toFixed(1);
    var bar =
      '<svg class="va-stage" viewBox="0 0 118 196" width="112" height="186" aria-hidden="true">' +
      '<defs><pattern id="cutHatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
      '<rect width="9" height="9" fill="var(--marigold-soft)"/><rect width="4.2" height="9" fill="var(--marigold)" opacity=".9"/></pattern></defs>' +
      '<rect x="30" y="10" width="58" height="176" rx="12" fill="none" stroke="var(--line)" stroke-width="2"/>' +
      '<g class="ded-cut"><rect x="30" y="10" width="58" height="' + cutH + '" rx="12" fill="url(#cutHatch)"/>' +
      '<rect x="30" y="' + (cutLineY - 12) + '" width="58" height="12" fill="url(#cutHatch)"/></g>' +
      '<rect class="ded-paid vs-teal" x="30" y="' + cutLineY + '" width="58" height="' + paidH + '" rx="12"/>' +
      '<rect class="vs-teal" x="30" y="' + cutLineY + '" width="58" height="12"/>' +
      '<line x1="20" y1="' + cutLineY + '" x2="98" y2="' + cutLineY + '" stroke="var(--marigold-deep)" stroke-width="2" stroke-dasharray="5 4"/>' +
      '<g class="ded-scissors" transform="translate(96,' + cutLineY + ')"><g fill="none" stroke="var(--marigold-deep)" stroke-width="2" stroke-linecap="round">' +
      '<circle cx="6" cy="-4" r="3"/><circle cx="6" cy="4" r="3"/><path d="M8.5 -2.5L-6 0M8.5 2.5L-6 0"/></g></g></svg>';
    var figures =
      '<div class="va-ded-figs">' +
      '<div data-anim style="--d:.1s;"><div class="va-ded-k">Your bill</div>' +
      '<div class="va-amt va-ded-bill"><span class="rs">₹</span>' + fmtINR(bill) + "</div></div>" +
      '<div class="ded-minus va-ded-cut-row"><span class="va-ded-minus">&minus;</span><div>' +
      '<div class="va-ded-k c-mari">Cut</div><div class="va-amt c-mari va-ded-cut"><span class="rs">₹</span>' + fmtINR(cut) + "</div></div></div>" +
      '<div data-anim style="--d:1s;" class="va-ded-paid-row"><div class="va-ded-k c-teal">You got paid</div>' +
      '<div class="va-amt va-ded-paid c-teal"><span class="rs">₹</span>' + hero(paid, true) + "</div></div></div>";
    var userChip = v.user_value
      ? '<div class="va-chips"><div class="va-chip warn"><span class="dot dot-rs">₹</span><span>' +
        esc(v.user_value.label || "You mentioned") + " <b>₹" + fmtINR(v.user_value.value) + "</b></span></div></div>"
      : "";
    var cap = (v.note ? esc(v.note) + " " : "") +
      '<span class="cut">₹' + fmtINR(cut) + " was cut</span>, you got <b>₹" + fmtINR(paid) + "</b>.";
    return '<figcaption class="va-eyebrow">' + esc(v.title || "What happened to your bill") + "</figcaption>" +
      '<div class="va-row va-row-stretch"><div class="va-art va-art-bill">' + bar + "</div>" + figures + "</div>" +
      userChip + '<p class="va-caption">' + cap + "</p>";
  }

  var VA_BUILDERS = {
    amount: vaAmount, limit: vaLimit, split: vaSplit,
    waiting: vaWaiting, coverage: vaCoverage, deduction: vaDeduction
  };

  function visualAria(v) {
    var p = v.primary || {}, ex = v.example || {};
    switch (v.kind) {
      case "amount": return (v.title || "Amount") + ": ₹" + fmtINR(p.value) + (p.suffix || "");
      case "limit": return (v.title || "Limit") + ": up to ₹" + fmtINR(p.value) + (p.suffix || "");
      case "waiting": return (v.title || "Waiting period") + ": " + p.value + " " + (p.unit || "");
      case "split": return (v.title || "Who pays what") + ": " + (v.parts || []).map(function (x) { return x.label + " " + x.percent + "%"; }).join(", ");
      case "coverage": return (v.title || "Coverage") + ": " + (v.covered ? "covered" : "not covered");
      case "deduction": return "Bill ₹" + fmtINR(ex.bill) + ", ₹" + fmtINR(ex.cut) + " cut, ₹" + fmtINR(ex.paid) + " paid";
      default: return v.title || "Policy figure";
    }
  }

  // Build the hero card element from a `visual` object (null -> no card).
  function renderVisual(v) {
    if (!v || !v.kind || !VA_BUILDERS[v.kind]) return null;
    var fig = document.createElement("figure");
    fig.className = "va va-" + v.kind + (v.tone ? " tone-" + v.tone : "");
    fig.setAttribute("role", "group");
    fig.setAttribute("aria-label", visualAria(v));
    fig.innerHTML = VA_BUILDERS[v.kind](v);
    return fig;
  }

  /* ---- reveal + voice-synced hero count-up ---- */
  function countOne(el) {
    var to = parseFloat(el.getAttribute("data-to"));
    if (!isFinite(to)) return;
    var isInr = el.getAttribute("data-fmt") === "inr";
    var pre = el.getAttribute("data-prefix") || "", suf = el.getAttribute("data-suffix") || "";
    var fmt = function (n) { return isInr ? fmtINR(n) : String(Math.round(n)); };
    var final = pre + fmt(to) + suf;
    if (prefersReducedMotion() || els.html.hasAttribute("data-preview")) { el.textContent = final; return; }
    var dur = 950, start = 0, done = false;
    function settle() { if (!done) { done = true; el.textContent = final; } }
    function step(ts) {
      if (done) return;
      if (!start) start = ts;
      var p = Math.min(1, (ts - start) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      el.textContent = pre + fmt(to * e) + suf;
      if (p < 1) requestAnimationFrame(step); else settle();
    }
    requestAnimationFrame(step);
    // Safety net: guarantee the final value even if rAF stalls (backgrounded
    // tab, or headless virtual-time where rAF timestamps don't advance).
    setTimeout(settle, dur + 120);
  }
  // Reveal when the answer arrives (triggers the card's SVG reveal animation).
  function revealCard(card) {
    if (!card) return;
    state.activeCard = card;
    requestAnimationFrame(function () { card.classList.add("is-in"); });
  }
  // Count the hero number up + pulse it (called on TTS play, or on insert in
  // the no-audio preview). Reduced-motion: instant final value, no pulse.
  function animateHero(card) {
    if (!card) return;
    var el = card.querySelector("[data-hero]");
    if (el) countOne(el);
    if (!prefersReducedMotion() && !els.html.hasAttribute("data-preview")) card.classList.add("is-speaking");
  }
  function stopHero(card) { if (card) card.classList.remove("is-speaking"); }

  /* ---------- Compact clause visual (policy browser, works with no key) ----------
     The same vocabulary, condensed to a band-native strip under each clause. */
  function renderClauseVisual(v) {
    if (!v || !v.kind) return null;
    var el = document.createElement("div");
    el.className = "vc vc-" + v.kind;
    var p = v.primary || {}, ex = v.example || {};
    var html = "";
    if (v.kind === "amount" || v.kind === "limit") {
      var sub = (v.secondary && v.secondary[0]) ? esc(v.secondary[0].label || "") : "= " + esc(humanINR(p.value));
      html = '<span class="vc-big">₹' + fmtINR(p.value) + (p.suffix ? '<span class="vc-suf">' + esc(p.suffix) + "</span>" : "") + "</span>" +
        '<span class="vc-tag">' + sub + "</span>";
    } else if (v.kind === "waiting") {
      html = '<span class="vc-pill vc-pill-wait"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.6M9 2.5h6"/></svg>' +
        p.value + " " + esc(p.unit || "") + "</span>";
    } else if (v.kind === "split") {
      var parts = (v.parts || []).slice().sort(function (a, b) { return b.percent - a.percent; });
      var big = parts[0] || { percent: 0 }, small = parts[1] || { percent: 0 };
      html = '<span class="vc-splitbar"><span class="vc-s vc-s-policy" style="flex-basis:' + big.percent + '%"></span>' +
        '<span class="vc-s vc-s-you" style="flex-basis:' + small.percent + '%"></span></span>' +
        '<span class="vc-tag">' + esc((small.label || "You") ) + " " + small.percent + "% · " + esc(big.label || "Policy") + " " + big.percent + "%</span>";
    } else if (v.kind === "coverage") {
      var cls = v.covered ? "vc-pill-ok" : "vc-pill-no";
      html = '<span class="vc-pill ' + cls + '">' + (v.covered ? "Covered" : "Not covered") + "</span>" +
        ((v.exceptions && v.exceptions.length) ? '<span class="vc-tag">Except: ' + esc(v.exceptions[0]) + "</span>" : "");
    } else if (v.kind === "deduction") {
      html = '<span class="vc-ded"><b class="c-cut">&minus;₹' + fmtINR(ex.cut) + "</b> cut &rarr; <b class=\"c-paid\">₹" + fmtINR(ex.paid) + "</b> paid</span>" +
        '<span class="vc-tag">of a ₹' + fmtINR(ex.bill) + " bill</span>";
    } else { return null; }
    el.innerHTML = html;
    return el;
  }

  /* ---------- State ---------- */
  var state = {
    uiLocale: "en",     // UI chrome language (English-forward)
    locale: "hi",       // selected VOICE/answer locale (starters + guidance)
    langValue: "unknown",
    keySet: null,       // null = unknown (backend not yet answered)
    phase: "idle",      // idle | listening | thinking | speaking
    clauses: {},        // id -> clause
    history: [],        // [{role, content}]
    micBlocked: false,
    stream: null,
    busy: false         // a chat/stt round-trip is in flight
  };

  /* ---------- DOM ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var els = {};
  var hintTimer = null;
  var ttsUrl = null;

  /* ---------- API helpers ---------- */
  function apiURL(p) { return p; } // same-origin

  function withTimeout(ms) {
    var c = new AbortController();
    var id = setTimeout(function () { c.abort(); }, ms);
    return { signal: c.signal, clear: function () { clearTimeout(id); } };
  }

  // Thrown to signal HTTP 503 key_not_set.
  function KeyNotSet() {}

  async function getJSON(path, ms) {
    var to = withTimeout(ms || 12000);
    try {
      var res = await fetch(apiURL(path), { signal: to.signal, headers: { "Accept": "application/json" } });
      if (res.status === 503) throw new KeyNotSet();
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } finally { to.clear(); }
  }

  async function postJSON(path, body, ms) {
    var to = withTimeout(ms || 22000);
    try {
      var res = await fetch(apiURL(path), {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(body),
        signal: to.signal
      });
      if (res.status === 503) throw new KeyNotSet();
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } finally { to.clear(); }
  }

  /* ---------- Boot ---------- */
  function boot() {
    els = {
      html: document.documentElement,
      langSelect: $("language-select"),
      themeToggle: $("theme-toggle"),
      banner: $("voice-banner"),
      policyTitle: $("policy-heading"),
      clausesToggle: $("clauses-toggle"),
      clauseList: $("clause-list"),
      conversation: $("conversation"),
      starterChips: $("starter-chips"),
      micHint: $("mic-hint"),
      mic: $("mic"),
      micPhase: $("mic-phase"),
      stopBtn: $("stop-audio"),
      audio: $("tts-audio"),
      console: document.querySelector(".console")
    };

    // sync state to whatever the selector currently shows (bfcache-safe)
    state.langValue = els.langSelect.value || "unknown";
    state.locale = localeOf(state.langValue);

    initTheme();
    localizeStatic();
    renderStarters();
    renderWelcome();
    wireEvents();
    setPhase("idle"); // normalize mic aria + ensure Stop button hidden

    loadHealth();
    loadPolicy();
    applyPreview();
  }

  /* ---------- Preview / kiosk hooks (visual only, opt-in via URL) ----------
     ?phase=listening|thinking|speaking  — freeze a mic state
     ?clauses=1                          — open the clause list
     ?ask=1                              — auto-tap the first starter question
     ?preview=answer                     — render a sample exchange + clauses
     ?lang=hi-IN                         — preselect a voice language
     ?theme=dark|light                   — force a theme (see initTheme) */
  function applyPreview() {
    try {
      var p = new URLSearchParams(location.search);
      // Deterministic static render for screenshots: entry/pulse animations
      // are disabled so headless virtual-time captures the settled final state.
      if (p.get("preview")) els.html.setAttribute("data-preview", "");
      var lang = p.get("lang");
      if (lang) { els.langSelect.value = lang; onLanguageChange(); }
      var phase = p.get("phase");
      if (phase && /^(listening|thinking|speaking)$/.test(phase)) setPhase(phase);
      if (p.get("clauses") === "1") setTimeout(function () { toggleClauses(true); }, 900);
      if (p.get("ask")) setTimeout(function () {
        var c = els.starterChips.querySelector(".chip");
        if (c) c.click();
      }, 700);
      if (p.get("preview") === "answer") {
        setTimeout(demoPolicyIfEmpty, 300);
        setTimeout(demoAnswer, 500);
      }
      if (p.get("preview") === "gallery") setTimeout(demoGallery, 300);
    } catch (e) {}
  }

  function whenClausesReady(cb, tries) {
    tries = tries || 0;
    if (Object.keys(state.clauses).length || tries > 40) { cb(); return; }
    setTimeout(function () { whenClausesReady(cb, tries + 1); }, 120);
  }

  // Populate clauses locally if the real policy hasn't loaded (demo only).
  function demoPolicyIfEmpty() {
    if (Object.keys(state.clauses).length) return;
    els.policyTitle.textContent = "Arogya Sanjeevani Health Policy (Mock)";
    renderClauses(SAMPLE_CLAUSES);
  }

  // A sample exchange rendered without the network — for demos / visual QA.
  // Renders a real visual card (no audio here, so count-up fires on insert).
  function demoAnswer() {
    var q = "मेरे इलाज के बाद ₹20,000 क्यों काट लिए गए?";
    var a = "आपने जो कमरा लिया वह आपकी पॉलिसी की किराया-सीमा से महँगा था। इसलिए पूरे अस्पताल बिल पर उसी अनुपात में कटौती हुई।";
    addMessage("user", q);
    var m = addMessage("ai", a);
    m.bubble.appendChild(makeCiteChip("3.3", "Proportionate Deduction"));
    var card = renderVisual(SAMPLE_DEDUCTION_VISUAL);
    if (card) {
      m.wrap.appendChild(card);
      revealCard(card);
      // no TTS in preview → run the hero count-up on insert, then settle.
      setTimeout(function () { animateHero(card); setTimeout(function () { stopHero(card); }, 2600); }, 480);
    }
    highlightClause("3.3", false);
    scrollToEnd();
  }

  // Visual QA: render one full card of every kind (no network).
  function demoGallery() {
    beginConversation();
    SAMPLE_VISUALS.forEach(function (v) {
      var m = buildMsg("ai", "");
      m.bubble.remove();
      var card = renderVisual(v);
      if (card) { m.wrap.appendChild(card); revealCard(card); }
      els.conversation.appendChild(m.wrap);
    });
    scrollToEnd();
  }

  /* ---------- Theme ---------- */
  function effectiveDark() {
    var attr = els.html.getAttribute("data-theme");
    if (attr === "dark") return true;
    if (attr === "light") return false;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  }
  function initTheme() {
    // ?theme=dark|light forces a theme (shareable link + deterministic previews)
    var forced = null;
    try {
      var q = new URLSearchParams(location.search).get("theme");
      if (q === "light" || q === "dark") forced = q;
    } catch (e) {}
    var saved = null;
    try { saved = localStorage.getItem("bima-theme"); } catch (e) {}
    els.html.setAttribute("data-theme", forced || (saved === "light" || saved === "dark" ? saved : "auto"));
  }
  function toggleTheme() {
    var next = effectiveDark() ? "light" : "dark";
    els.html.setAttribute("data-theme", next);
    try { localStorage.setItem("bima-theme", next); } catch (e) {}
  }

  /* ---------- Localization application ---------- */
  function localizeStatic() {
    // The chrome is English in the markup; keep the clause toggle label and
    // phase text in sync, and set the document language for assistive tech.
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    var open = els.clausesToggle.getAttribute("aria-expanded") === "true";
    els.clausesToggle.querySelector("span").textContent = open ? t("clausesHide") : t("clausesShow");
    els.html.setAttribute("lang", state.uiLocale);
    els.micHint.textContent = t("hint");
    applyPhaseLabel();
  }

  function onLanguageChange() {
    // Unified control: the selected language drives BOTH the voice/answer
    // language AND the interface reading language. English stays the default.
    state.langValue = els.langSelect.value;
    state.locale = localeOf(state.langValue);
    state.uiLocale = state.locale;
    localizeStatic();      // labels, buttons, hints, mic phase, clause toggle
    localizeBanner();
    renderStarters();
    // Refresh the landing sample so its meta labels follow the new language.
    var w = els.conversation.querySelector(".welcome");
    if (w) { w.remove(); renderWelcome(); }
  }

  // Keep the voice-off banner body in the active UI language.
  function localizeBanner() {
    var body = els.banner.querySelector(".banner-text");
    if (body) body.textContent = t("voiceOffBody");
  }

  /* ---------- Health ---------- */
  async function loadHealth() {
    try {
      var h = await getJSON("/api/health", 8000);
      state.keySet = !!h.keySet;
      if (!state.keySet) showBanner();
    } catch (e) {
      if (e instanceof KeyNotSet) { state.keySet = false; showBanner(); }
      // network error / backend down: stay optimistic, let real calls surface retry
    }
  }

  function showBanner() { els.banner.hidden = false; }

  /* ---------- Policy ---------- */
  async function loadPolicy() {
    try {
      var p = await getJSON("/api/policy", 10000);
      if (p && p.title) els.policyTitle.textContent = p.title;
      var clauses = (p && Array.isArray(p.clauses)) ? p.clauses : [];
      renderClauses(clauses);
    } catch (e) {
      els.policyTitle.textContent = t("policyTitleFallback");
      els.clausesToggle.hidden = true;
    }
  }

  function renderClauses(clauses) {
    state.clauses = {};
    els.clauseList.innerHTML = "";
    if (!clauses.length) { els.clausesToggle.hidden = true; return; }
    els.clausesToggle.hidden = false;
    clauses.forEach(function (c) {
      state.clauses[String(c.id)] = c;
      var concept = conceptForClause(c.id);
      var li = document.createElement("li");
      li.className = "clause";
      li.setAttribute("data-id", String(c.id));

      var ic = document.createElement("span");
      ic.className = "clause-ic";
      ic.setAttribute("aria-hidden", "true");
      ic.innerHTML = illo(concept);

      var body = document.createElement("div");
      body.className = "clause-body";
      var top = document.createElement("div");
      top.className = "clause-top";
      var idEl = document.createElement("span");
      idEl.className = "clause-id";
      idEl.textContent = c.id;
      var ttl = document.createElement("p");
      ttl.className = "clause-title";
      ttl.textContent = c.title || "";
      top.appendChild(idEl); top.appendChild(ttl);
      var txt = document.createElement("p");
      txt.className = "clause-text";
      txt.textContent = c.text || "";
      body.appendChild(top); body.appendChild(txt);
      // Compact visual (same vocabulary) — rich even with no key.
      var cv = renderClauseVisual(c.visual);
      if (cv) body.appendChild(cv);

      li.appendChild(ic);
      li.appendChild(body);
      els.clauseList.appendChild(li);
    });
  }

  function toggleClauses(forceOpen) {
    var open = forceOpen != null ? forceOpen : els.clauseList.hidden;
    els.clauseList.hidden = !open;
    els.clausesToggle.setAttribute("aria-expanded", String(open));
    els.clausesToggle.querySelector("span").textContent = open ? t("clausesHide") : t("clausesShow");
  }

  // scroll defaults true (user tapped the cite chip); the auto-answer path
  // passes false so the hero card — not the clause pane — stays in view.
  function highlightClause(id, scroll) {
    if (!id) return;
    var target = els.clauseList.querySelector('.clause[data-id="' + cssEscape(String(id)) + '"]');
    if (!target) return;
    toggleClauses(true);
    els.clauseList.querySelectorAll(".clause.is-cited").forEach(function (n) { n.classList.remove("is-cited"); });
    // reflow so the animation re-triggers
    void target.offsetWidth;
    target.classList.add("is-cited");
    if (scroll !== false) target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
  }

  function cssEscape(s) {
    if (window.CSS && CSS.escape) return CSS.escape(s);
    return s.replace(/["\\\]]/g, "\\$&");
  }

  /* ---------- Starters ----------
     Shown in the selected voice language with an English gloss, so the
     language power is visible AND any reader understands them. The
     question SENT is the selected-language text; the answer returns in
     the selected language. */
  function renderStarters() {
    var pack = I18N[state.locale] || I18N.hi;
    var qs = pack.starters || I18N.en.starters;
    var gloss = I18N.en.starters;
    els.starterChips.innerHTML = "";
    qs.forEach(function (q, i) {
      var concept = STARTER_CONCEPTS[i] || "document";
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.style.setProperty("--i", String(i));

      var ic = document.createElement("span");
      ic.className = "chip-ic";
      ic.setAttribute("aria-hidden", "true");
      ic.innerHTML = illo(concept);
      b.appendChild(ic);

      var bodyWrap = document.createElement("span");
      bodyWrap.className = "chip-body";
      var label = document.createElement("span");
      label.className = "chip-label";
      label.textContent = q;
      bodyWrap.appendChild(label);
      if (state.locale !== "en" && gloss[i] && gloss[i] !== q) {
        var g = document.createElement("span");
        g.className = "chip-gloss";
        g.setAttribute("lang", "en");
        g.textContent = gloss[i];
        bodyWrap.appendChild(g);
      }
      b.appendChild(bodyWrap);

      var arrow = document.createElement("span");
      arrow.className = "chip-go";
      arrow.setAttribute("aria-hidden", "true");
      arrow.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
      b.appendChild(arrow);

      b.addEventListener("click", function () {
        if (state.busy) return;
        submitQuestion(q, chatLangOf(state.langValue));
      });
      els.starterChips.appendChild(b);
    });
  }

  /* ---------- Conversation rendering ---------- */
  // The welcome state IS the centerpiece: a lifelike sample exchange — a
  // question in Hindi (with an English gloss) answered with the exact
  // cited clause — so the value is obvious at a glance. It is removed the
  // moment a real conversation begins.
  function renderWelcome() {
    var wrap = document.createElement("div");
    wrap.className = "welcome";

    var tag = document.createElement("div");
    tag.className = "sample-tag";
    tag.textContent = "A real question, answered";
    wrap.appendChild(tag);

    // User question — Hindi with an English gloss
    var u = buildMsg("user", "मेरे इलाज के बाद ₹20,000 क्यों काट लिए गए?");
    u.bubble.setAttribute("lang", "hi");
    u.bubble.appendChild(glossEl("Why was ₹20,000 deducted after my treatment?"));
    wrap.appendChild(u.wrap);

    // Answer — a short spoken sentence; the BIG visual card is the hero.
    var a = buildMsg("ai", "आपने जो कमरा लिया वह किराया-सीमा से महँगा था, इसलिए पूरा बिल उसी अनुपात में घटा।");
    a.bubble.setAttribute("lang", "hi");
    a.bubble.appendChild(glossEl("You chose a room above your rent limit, so the whole bill was scaled down."));
    a.bubble.appendChild(spokenEl());
    a.bubble.appendChild(makeCiteChip("3.3", "Proportionate Deduction"));
    // The visual-answer card, directly under the bubble.
    var card = renderVisual(SAMPLE_DEDUCTION_VISUAL);
    if (card) a.wrap.appendChild(card);
    wrap.appendChild(a.wrap);

    els.conversation.appendChild(wrap);

    if (card) {
      revealCard(card);
      setTimeout(function () { animateHero(card); setTimeout(function () { stopHero(card); }, 2600); }, 650);
    }
  }

  function glossEl(text) {
    var g = document.createElement("p");
    g.className = "gloss";
    g.setAttribute("lang", "en");
    g.textContent = text;
    return g;
  }

  function spokenEl() {
    var s = document.createElement("span");
    s.className = "spoken";
    s.innerHTML = '<span class="spoken-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>Spoken aloud in Hindi';
    return s;
  }

  function buildMsg(role, text, opts) {
    opts = opts || {};
    var wrap = document.createElement("div");
    wrap.className = "msg msg-" + role + (opts.welcome ? " welcome" : "") + (opts.error ? " msg-error" : "");

    var meta = document.createElement("p");
    meta.className = "msg-meta";
    if (role === "ai") {
      meta.innerHTML = '<span class="dot" aria-hidden="true"></span>';
      var nm = document.createElement("span");
      nm.textContent = t("saathi");
      meta.appendChild(nm);
    } else {
      meta.textContent = t("you");
    }

    var bubble = document.createElement("div");
    bubble.className = "bubble";
    if (text) bubble.textContent = text;

    wrap.appendChild(meta);
    wrap.appendChild(bubble);
    return { wrap: wrap, bubble: bubble };
  }

  function addMessage(role, text, opts) {
    opts = opts || {};
    if (!opts.welcome) beginConversation();
    var m = buildMsg(role, text, opts);
    els.conversation.appendChild(m.wrap);
    scrollToEnd();
    return m;
  }

  function addTyping() {
    beginConversation();
    var m = buildMsg("ai", "", {});
    m.bubble.innerHTML = '<span class="typing" aria-label="' + t("thinking") + '"><i></i><i></i><i></i></span>';
    els.conversation.appendChild(m.wrap);
    scrollToEnd();
    return m;
  }

  // Builds a cited-clause chip element (shared by live answers + the sample).
  function makeCiteChip(id, title) {
    var chip = document.createElement("button");
    chip.type = "button";
    chip.className = "cite-chip";

    var icWrap = document.createElement("span");
    icWrap.className = "cite-ic";
    icWrap.setAttribute("aria-hidden", "true");
    icWrap.innerHTML = illo(conceptForClause(id));
    chip.appendChild(icWrap);

    var txt = document.createElement("span");
    txt.className = "cite-text";
    var kicker = document.createElement("span");
    kicker.className = "cite-kicker";
    kicker.textContent = "From your policy";
    var ttl = document.createElement("span");
    ttl.className = "cite-title";
    var idSpan = document.createElement("span");
    idSpan.className = "cite-id";
    idSpan.textContent = id;
    ttl.appendChild(idSpan);
    if (title) ttl.appendChild(document.createTextNode(" · " + title));
    txt.appendChild(kicker);
    txt.appendChild(ttl);
    chip.appendChild(txt);

    var go = document.createElement("span");
    go.className = "cite-go";
    go.setAttribute("aria-hidden", "true");
    go.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
    chip.appendChild(go);

    chip.addEventListener("click", function () { highlightClause(id); });
    return chip;
  }

  function addCiteChip(bubble, id) {
    var clause = state.clauses[String(id)];
    if (!clause) return;
    bubble.appendChild(makeCiteChip(String(id), clause.title || ""));
  }

  function beginConversation() {
    var w = els.conversation.querySelector(".welcome");
    if (w) w.remove();
    if (els.console) els.console.classList.add("has-convo");
  }

  function scrollToEnd() {
    // bring the latest message into view; in the welcome state keep the top
    // in view so the whole sample exchange is visible.
    requestAnimationFrame(function () {
      var last = els.conversation.lastElementChild;
      if (!last) return;
      if (last.classList.contains("welcome")) { els.conversation.scrollTop = 0; return; }
      last.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "end" });
    });
  }

  /* ---------- Phase / mic visuals ---------- */
  function setPhase(phase) {
    state.phase = phase;
    els.mic.classList.remove("is-idle", "is-listening", "is-thinking", "is-speaking");
    els.mic.classList.add("is-" + phase);
    els.mic.disabled = (phase === "thinking");
    els.stopBtn.hidden = (phase !== "speaking");
    applyPhaseLabel();
    var ariaKey = phase === "idle" ? "hold" : phase;
    els.mic.setAttribute("aria-label", t(ariaKey));
  }
  function applyPhaseLabel() {
    var p = state.phase;
    els.micPhase.textContent = (p === "idle") ? "" : t(p);
  }

  function flashHint(msg) {
    els.micHint.textContent = msg;
    if (hintTimer) clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { els.micHint.textContent = t("hint"); }, 3800);
  }

  /* ---------- The pipeline ---------- */
  // Entry point for both voice (after STT) and starter taps.
  function submitQuestion(question, lang) {
    addMessage("user", question);
    runChat(question, lang);
  }

  async function runChat(question, lang) {
    if (state.keySet === false) {
      addMessage("ai", tv("voiceOffBody"));
      showBanner();
      setPhase("idle");
      return;
    }
    state.busy = true;
    setPhase("thinking");
    var typing = addTyping();
    var hist = state.history.slice(-4);
    try {
      var r = await postJSON("/api/chat", { question: question, language: lang, history: hist }, 24000);
      typing.wrap.remove();
      var answer = (r && r.answer ? String(r.answer) : "").trim();
      var m = addMessage("ai", answer || tv("chatError"));
      if (r && r.cited_id) addCiteChip(m.bubble, r.cited_id);
      // The visual card is the HERO — append it directly under the answer
      // bubble whenever the response carries a (non-null) visual.
      state.activeCard = null;
      if (r && r.visual) {
        var card = renderVisual(r.visual);
        if (card) { m.wrap.appendChild(card); revealCard(card); scrollToEnd(); }
      }
      state.history.push({ role: "user", content: question });
      state.history.push({ role: "assistant", content: answer });
      if (state.history.length > 8) state.history = state.history.slice(-8);
      if (r && r.cited_id) highlightClause(r.cited_id, false);
      state.busy = false;
      if (answer) speak(answer, (r && r.language) || lang);
      else setPhase("idle");
    } catch (e) {
      typing.wrap.remove();
      state.busy = false;
      if (e instanceof KeyNotSet) {
        state.keySet = false; showBanner(); setPhase("idle");
        addMessage("ai", tv("voiceOffBody"));
        return;
      }
      setPhase("idle");
      addErrorWithRetry(tv("networkError"), function () { runChat(question, lang); });
    }
  }

  function addErrorWithRetry(msg, onRetry) {
    var m = addMessage("ai", msg, { error: true });
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "retry-btn";
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 2.6-6.4M3 4.5V9h4.5"/></svg>';
    var s = document.createElement("span"); s.textContent = t("retry"); btn.appendChild(s);
    btn.addEventListener("click", function () { m.wrap.remove(); onRetry(); });
    m.bubble.appendChild(btn);
    scrollToEnd();
  }

  async function speak(text, lang) {
    if (state.keySet === false) { setPhase("idle"); return; }
    setPhase("speaking");
    stopAudioPlayback(); // clear any prior
    var to = withTimeout(22000);
    try {
      var res = await fetch(apiURL("/api/tts"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text, language: lang }),
        signal: to.signal
      });
      if (res.status === 503) { to.clear(); state.keySet = false; showBanner(); setPhase("idle"); return; }
      if (!res.ok) throw new Error("HTTP " + res.status);
      var blob = await res.blob();
      to.clear();
      if (ttsUrl) URL.revokeObjectURL(ttsUrl);
      ttsUrl = URL.createObjectURL(blob);
      els.audio.src = ttsUrl;
      els.audio.onended = function () { if (state.phase === "speaking") setPhase("idle"); };
      els.audio.onerror = function () { if (state.phase === "speaking") setPhase("idle"); };
      try { await els.audio.play(); }
      catch (err) { setPhase("idle"); } // autoplay blocked — answer is already on screen
    } catch (e) {
      to.clear();
      // TTS failed but the written answer is visible — fail quietly to idle
      setPhase("idle");
    }
  }

  function stopAudioPlayback() {
    try { els.audio.pause(); els.audio.currentTime = 0; } catch (e) {}
  }
  function stopSpeaking() {
    stopAudioPlayback();
    if (state.phase === "speaking") setPhase("idle");
  }

  /* ---------- Voice capture (press-and-hold) ---------- */
  var holding = false, holdStart = 0, recorder = null, chunks = [];

  function voiceSupported() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  }

  function pickRecorderOpts() {
    var types = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
    for (var i = 0; i < types.length; i++) {
      try { if (MediaRecorder.isTypeSupported(types[i])) return { mimeType: types[i] }; } catch (e) {}
    }
    return {};
  }

  async function beginHold() {
    if (state.phase === "thinking" || state.busy) return;
    if (state.phase === "speaking") stopSpeaking();
    if (holding) return;
    if (!voiceSupported()) { flashHint(t("micUnavailable")); return; }

    holding = true;
    holdStart = Date.now();
    setPhase("listening");

    try {
      if (!state.stream) state.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      holding = false;
      setPhase("idle");
      if (err && (err.name === "NotAllowedError" || err.name === "SecurityError")) {
        state.micBlocked = true;
        els.micHint.textContent = t("micDenied");
      } else {
        flashHint(t("micUnavailable"));
      }
      return;
    }

    if (!holding) return; // released before the mic was ready; keep stream for next time

    try {
      recorder = new MediaRecorder(state.stream, pickRecorderOpts());
      chunks = [];
      recorder.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
      recorder.onstop = onRecordingStop;
      recorder.start();
    } catch (e) {
      holding = false;
      setPhase("idle");
      flashHint(t("micUnavailable"));
    }
  }

  function endHold() {
    if (!holding) return;
    holding = false;
    if (recorder && recorder.state === "recording") {
      try { recorder.stop(); } catch (e) { setPhase("idle"); }
    } else {
      // getUserMedia still resolving, or never started
      if (state.phase === "listening") setPhase("idle");
    }
  }

  function onRecordingStop() {
    var dur = Date.now() - holdStart;
    var type = (chunks[0] && chunks[0].type) || "audio/webm";
    var blob = new Blob(chunks, { type: type });
    chunks = [];
    if (dur < 400 || blob.size < 1200) {
      setPhase("idle");
      flashHint(t("holdLonger"));
      return;
    }
    transcribeThenAsk(blob);
  }

  async function transcribeThenAsk(blob) {
    if (state.keySet === false) { showBanner(); setPhase("idle"); return; }
    state.busy = true;
    setPhase("thinking");
    var ext = /ogg/.test(blob.type) ? "ogg" : /mp4/.test(blob.type) ? "mp4" : /wav/.test(blob.type) ? "wav" : "webm";
    var form = new FormData();
    form.append("audio", blob, "speech." + ext);
    form.append("language", state.langValue); // "unknown" or e.g. "hi-IN"
    var to = withTimeout(25000);
    try {
      var res = await fetch(apiURL("/api/stt"), { method: "POST", body: form, signal: to.signal });
      if (res.status === 503) { to.clear(); state.busy = false; state.keySet = false; showBanner(); setPhase("idle"); return; }
      if (!res.ok) throw new Error("HTTP " + res.status);
      var data = await res.json();
      to.clear();
      state.busy = false;
      var transcript = (data && data.transcript ? String(data.transcript) : "").trim();
      if (!transcript) { setPhase("idle"); addMessage("ai", tv("didntCatch")); return; }
      var lang = (data && data.language) || chatLangOf(state.langValue);
      addMessage("user", transcript);
      runChat(transcript, lang);
    } catch (e) {
      to.clear();
      state.busy = false;
      setPhase("idle");
      addErrorWithRetry(tv("networkError"), function () { transcribeThenAsk(blob); });
    }
  }

  /* ---------- Events ---------- */
  function wireEvents() {
    els.langSelect.addEventListener("change", onLanguageChange);
    els.themeToggle.addEventListener("click", toggleTheme);
    els.clausesToggle.addEventListener("click", function () { toggleClauses(); });
    els.stopBtn.addEventListener("click", stopSpeaking);

    // Voice ↔ card sync: the hero number counts up and pulses while the
    // spoken answer is playing (reduced-motion gated inside animateHero).
    els.audio.addEventListener("play", function () { animateHero(state.activeCard); });
    els.audio.addEventListener("ended", function () { stopHero(state.activeCard); });
    els.audio.addEventListener("pause", function () { stopHero(state.activeCard); });

    // Pointer press-and-hold (covers mouse, touch, pen)
    els.mic.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      try { els.mic.setPointerCapture(e.pointerId); } catch (x) {}
      beginHold();
    });
    els.mic.addEventListener("pointerup", function (e) { e.preventDefault(); endHold(); });
    els.mic.addEventListener("pointercancel", function () { endHold(); });
    els.mic.addEventListener("lostpointercapture", function () { endHold(); });
    // Avoid the iOS long-press callout / context menu while holding
    els.mic.addEventListener("contextmenu", function (e) { e.preventDefault(); });

    // Keyboard: hold Space / Enter to talk
    els.mic.addEventListener("keydown", function (e) {
      if ((e.key === " " || e.key === "Enter" || e.code === "Space") && !e.repeat) {
        e.preventDefault(); beginHold();
      }
    });
    els.mic.addEventListener("keyup", function (e) {
      if (e.key === " " || e.key === "Enter" || e.code === "Space") { e.preventDefault(); endHold(); }
    });
    els.mic.addEventListener("blur", function () { endHold(); });
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /* ---------- Go ---------- */
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
