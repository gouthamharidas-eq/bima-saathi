/* ============================================================
   Bima Saathi — guided wizard (vanilla JS, no build step).
   Four one-task screens: language → your policy → ask → answer.
   Wires the frozen API: /api/health /api/policy /api/policy/upload
   /api/stt /api/chat /api/tts. Press-and-hold voice; tappable
   starters; clause-cited answers; a deterministic visual card whose
   NUMBERS COME FROM the server's policy data, never the model.

   The spoken answer AND the card ALWAYS follow the live cited_id of
   the REAL question (both the mic path and the tapped-starter path
   send the real transcript/question to /api/chat). There is no
   hardcoded default card and no lingering sample in the flow.
   ============================================================ */
(function () {
  "use strict";

  /* ---------- Language model ----------
     langValue = Sarvam code (or "unknown" = auto-detect).
     locale    = 2-letter key for starters + runtime copy. */
  function localeOf(value) {
    if (!value || value === "unknown") return "hi";
    return value.slice(0, 2);
  }
  function chatLangOf(value) {
    return !value || value === "unknown" ? "hi-IN" : value;
  }

  // The existing 8 languages (native script + Sarvam code). Auto-detect maps to
  // Hindi for starters/UI and lets Sarvam detect the spoken language.
  var LANGS = [
    { code: "hi-IN", locale: "hi", native: "हिंदी", roman: "Hindi" },
    { code: "ta-IN", locale: "ta", native: "தமிழ்", roman: "Tamil" },
    { code: "te-IN", locale: "te", native: "తెలుగు", roman: "Telugu" },
    { code: "bn-IN", locale: "bn", native: "বাংলা", roman: "Bengali" },
    { code: "mr-IN", locale: "mr", native: "मराठी", roman: "Marathi" },
    { code: "kn-IN", locale: "kn", native: "ಕನ್ನಡ", roman: "Kannada" },
    { code: "en-IN", locale: "en", native: "English", roman: "English" },
    { code: "unknown", locale: "hi", native: "Auto-detect", roman: "We detect as you speak", auto: true }
  ];

  /* ---------- i18n ----------
     Chrome follows the SELECTED language (state.uiLocale) once chosen.
     All 7 locales (en, hi, ta, te, bn, mr, kn) carry the full chrome set,
     so a user never sees English chrome on steps 2-4. t() still falls back
     en → hi for any key a locale might miss. */
  var I18N = {
    en: {
      back: "Back", hold: "Hold to talk", listening: "Listening…", thinking: "Reading your policy…",
      speaking: "Speaking…", stop: "Stop",
      askTitle: "What would you like to know?",
      micLabel: "Press & hold the mic, then ask your question",
      orTap: "or tap a question",
      langTitle: "Which language do you speak?",
      langSub: "Choose one. Everything after this — the questions and the answer you hear — will be in that language.",
      policyKicker: "Step 2 of 4", askKicker: "Step 3 of 4",
      policyTitle: "Which policy should I use?",
      policySub: "Explore with our sample, or upload your own policy PDF.",
      sampleTitle: "Use our sample policy", sampleBadge: "Default",
      sampleSub: "A ready mock health policy — start exploring right away.",
      uploadTitle: "Upload your policy (PDF)",
      uploadSub: "We read the text on our server — the file is never stored.",
      privLine: "PDF only, up to 10 MB. Kept in memory for this session only.",
      uploading: "Reading your policy…",
      uploadOk: "Using your policy",
      errNotPdf: "That wasn’t a PDF. Please choose a PDF file.",
      errTooLarge: "That file is too big — the limit is 10 MB.",
      errNoText: "We couldn’t read any text — is it a scanned image? Try another PDF, or use the sample.",
      errUpload: "Could not read that PDF. Please try another file, or use the sample.",
      youAsked: "You asked", hearAgain: "Hear again", askAnother: "Ask another",
      grounded: "Every figure you see is taken straight from your policy",
      viewClauses: "View policy clauses", hideClauses: "Hide clauses",
      yourPolicy: "Your policy", clauseTrust: "The figures you see come straight from the exact clause below.",
      fromPolicy: "From your policy", clauses: "clauses", example: "Example",
      peekCta: "See a sample answer", peekTitle: "A sample answer",
      peekSub: "This is how Bima Saathi shows an answer — every figure comes straight from the policy.",
      peekClose: "Got it",
      you: "You", saathi: "Bima Saathi",
      voiceOffTitle: "Voice is off",
      voiceOffBanner: "Add a Sarvam key to turn on voice. You can still pick a language, browse the policy and read the clauses.",
      voiceOffBody: "Voice is off — add a Sarvam key to speak. You can still read your policy and tap a question below.",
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
      back: "वापस", hold: "बोलने के लिए दबाए रखें", listening: "सुन रहे हैं…", thinking: "आपकी पॉलिसी पढ़ रहे हैं…",
      speaking: "बता रहे हैं…", stop: "रोकें",
      askTitle: "आप क्या जानना चाहते हैं?",
      micLabel: "माइक दबाकर रखें, फिर अपना सवाल पूछें",
      orTap: "या कोई सवाल दबाएँ",
      langTitle: "आप कौन-सी भाषा बोलते हैं?",
      langSub: "एक चुनें। इसके बाद सब कुछ — सवाल और जो जवाब आप सुनेंगे — उसी भाषा में होगा।",
      policyKicker: "चरण 2/4", askKicker: "चरण 3/4",
      policyTitle: "मैं कौन-सी पॉलिसी इस्तेमाल करूँ?",
      policySub: "हमारे नमूने से देखें, या अपनी पॉलिसी PDF अपलोड करें।",
      sampleTitle: "हमारी नमूना पॉलिसी लें", sampleBadge: "डिफ़ॉल्ट",
      sampleSub: "तैयार मॉक हेल्थ पॉलिसी — तुरंत देखना शुरू करें।",
      uploadTitle: "अपनी पॉलिसी (PDF) अपलोड करें",
      uploadSub: "हम सर्वर पर उसका टेक्स्ट पढ़ते हैं — फ़ाइल कभी सहेजी नहीं जाती।",
      privLine: "केवल PDF, अधिकतम 10 MB। सिर्फ़ इस सत्र के लिए मेमोरी में रखा जाता है।",
      uploading: "आपकी पॉलिसी पढ़ रहे हैं…",
      uploadOk: "आपकी पॉलिसी इस्तेमाल हो रही है",
      errNotPdf: "यह PDF नहीं थी। कृपया कोई PDF फ़ाइल चुनें।",
      errTooLarge: "यह फ़ाइल बहुत बड़ी है — सीमा 10 MB है।",
      errNoText: "हमें कोई टेक्स्ट नहीं मिला — क्या यह स्कैन की हुई इमेज है? दूसरी PDF आज़माएँ, या नमूना इस्तेमाल करें।",
      errUpload: "यह PDF पढ़ नहीं सके। कृपया दूसरी फ़ाइल आज़माएँ, या नमूना इस्तेमाल करें।",
      youAsked: "आपने पूछा", hearAgain: "फिर सुनें", askAnother: "और पूछें",
      grounded: "आपको जो भी आंकड़ा दिखता है, वह सीधे आपकी पॉलिसी से लिया गया है",
      viewClauses: "पॉलिसी क्लॉज़ देखें", hideClauses: "क्लॉज़ छिपाएँ",
      yourPolicy: "आपकी पॉलिसी", clauseTrust: "आपको जो आंकड़े दिखते हैं, वे सीधे नीचे दिए गए क्लॉज़ से आते हैं।",
      fromPolicy: "आपकी पॉलिसी से", clauses: "क्लॉज़", example: "उदाहरण",
      peekCta: "एक नमूना जवाब देखें", peekTitle: "एक नमूना जवाब",
      peekSub: "बीमा साथी इस तरह जवाब दिखाता है — हर आंकड़ा सीधे पॉलिसी से आता है।",
      peekClose: "ठीक है",
      you: "आप", saathi: "बीमा साथी",
      voiceOffTitle: "आवाज़ बंद है",
      voiceOffBanner: "बोलने के लिए Sarvam की जोड़ें। आप अभी भी भाषा चुन सकते हैं, पॉलिसी देख सकते हैं और क्लॉज़ पढ़ सकते हैं।",
      voiceOffBody: "आवाज़ बंद है — बोलने के लिए Sarvam की जोड़ें। आप अभी भी पॉलिसी पढ़ सकते हैं और नीचे कोई सवाल दबा सकते हैं।",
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
      back: "मागे", hold: "बोलण्यासाठी दाबून धरा", listening: "ऐकत आहोत…", thinking: "तुमची पॉलिसी वाचत आहोत…",
      speaking: "सांगत आहोत…", stop: "थांबा",
      askTitle: "तुम्हाला काय जाणून घ्यायचे आहे?", micLabel: "माइक दाबून धरा, मग तुमचा प्रश्न विचारा",
      orTap: "किंवा एखादा प्रश्न दाबा",
      langTitle: "तुम्ही कोणती भाषा बोलता?",
      langSub: "एक निवडा. यानंतर सर्व काही — प्रश्न आणि तुम्ही ऐकणारे उत्तर — त्याच भाषेत असेल.",
      policyKicker: "पायरी २/४", askKicker: "पायरी ३/४",
      policyTitle: "मी कोणती पॉलिसी वापरू?",
      policySub: "आमच्या नमुन्याने पाहा, किंवा तुमची स्वतःची पॉलिसी PDF अपलोड करा.",
      sampleTitle: "आमची नमुना पॉलिसी वापरा", sampleBadge: "डीफॉल्ट",
      sampleSub: "तयार मॉक हेल्थ पॉलिसी — लगेच पाहायला सुरुवात करा.",
      uploadTitle: "तुमची पॉलिसी (PDF) अपलोड करा",
      uploadSub: "आम्ही सर्व्हरवर त्याचा मजकूर वाचतो — फाइल कधीही साठवली जात नाही.",
      privLine: "फक्त PDF, जास्तीत जास्त 10 MB. फक्त या सत्रापुरती मेमरीत ठेवली जाते.",
      uploading: "तुमची पॉलिसी वाचत आहोत…", uploadOk: "तुमची पॉलिसी वापरत आहोत",
      errNotPdf: "ही PDF नव्हती. कृपया एखादी PDF फाइल निवडा.",
      errTooLarge: "ही फाइल खूप मोठी आहे — मर्यादा 10 MB आहे.",
      errNoText: "आम्हाला कोणताही मजकूर मिळाला नाही — ही स्कॅन केलेली इमेज आहे का? दुसरी PDF वापरून पाहा, किंवा नमुना वापरा.",
      errUpload: "ही PDF वाचता आली नाही. कृपया दुसरी फाइल वापरून पाहा, किंवा नमुना वापरा.",
      youAsked: "तुम्ही विचारले", hearAgain: "पुन्हा ऐका", askAnother: "आणखी विचारा",
      grounded: "तुम्हाला दिसणारा प्रत्येक आकडा थेट तुमच्या पॉलिसीमधून घेतला आहे",
      viewClauses: "पॉलिसी कलमे पाहा", hideClauses: "कलमे लपवा",
      yourPolicy: "तुमची पॉलिसी", clauseTrust: "तुम्हाला दिसणारे आकडे थेट खालील कलमातून येतात.",
      fromPolicy: "तुमच्या पॉलिसीमधून", clauses: "कलमे", example: "उदाहरण",
      you: "तुम्ही", saathi: "बीमा साथी",
      voiceOffTitle: "आवाज बंद आहे",
      voiceOffBanner: "बोलण्यासाठी Sarvam की जोडा. तुम्ही तरीही भाषा निवडू शकता, पॉलिसी पाहू शकता आणि कलमे वाचू शकता.",
      voiceOffBody: "आवाज बंद आहे — बोलण्यासाठी Sarvam की जोडा. तुम्ही तरीही पॉलिसी वाचू शकता आणि खाली प्रश्न दाबू शकता.",
      didntCatch: "माफ करा, नीट ऐकू आले नाही. कृपया बटण दाबून पुन्हा बोला.",
      networkError: "कनेक्ट होऊ शकले नाही. कृपया इंटरनेट तपासा आणि पुन्हा प्रयत्न करा.",
      chatError: "उत्तर देताना काहीतरी चूक झाली. कृपया पुन्हा प्रयत्न करा.",
      retry: "पुन्हा प्रयत्न करा",
      micDenied: "मायक्रोफोन बंद आहे. तुम्ही खाली एखादा प्रश्न दाबून विचारू शकता.",
      micUnavailable: "इथे आवाजाने विचारणे उपलब्ध नाही. सुरू करण्यासाठी खाली एखादा प्रश्न दाबा.",
      holdLonger: "बटण थोडा वेळ अधिक दाबून बोला.",
      starters: ["मी खाजगी खोली घेऊ शकतो का?", "₹20,000 का कापले गेले?", "काय कव्हर होत नाही?", "माझे को-पेमेंट किती आहे?"]
    },
    ta: {
      back: "பின்செல்", hold: "பேச அழுத்திப் பிடிக்கவும்", listening: "கேட்கிறோம்…", thinking: "உங்கள் பாலிசியைப் படிக்கிறோம்…",
      speaking: "சொல்கிறோம்…", stop: "நிறுத்து",
      askTitle: "நீங்கள் என்ன தெரிந்து கொள்ள விரும்புகிறீர்கள்?", micLabel: "மைக்கை அழுத்திப் பிடித்து உங்கள் கேள்வியைக் கேளுங்கள்",
      orTap: "அல்லது ஒரு கேள்வியைத் தட்டவும்",
      langTitle: "நீங்கள் எந்த மொழி பேசுகிறீர்கள்?",
      langSub: "ஒன்றைத் தேர்ந்தெடுக்கவும். இதற்குப் பிறகு அனைத்தும் — கேள்விகளும் நீங்கள் கேட்கும் பதிலும் — அதே மொழியில் இருக்கும்.",
      policyKicker: "படி 2/4", askKicker: "படி 3/4",
      policyTitle: "நான் எந்த பாலிசியைப் பயன்படுத்த வேண்டும்?",
      policySub: "எங்கள் மாதிரியுடன் பாருங்கள், அல்லது உங்கள் சொந்த பாலிசி PDF-ஐ பதிவேற்றுங்கள்.",
      sampleTitle: "எங்கள் மாதிரி பாலிசியைப் பயன்படுத்துங்கள்", sampleBadge: "இயல்பு",
      sampleSub: "தயாராக உள்ள மாதிரி ஆரோக்கிய பாலிசி — உடனே பார்க்கத் தொடங்குங்கள்.",
      uploadTitle: "உங்கள் பாலிசியை (PDF) பதிவேற்றுங்கள்",
      uploadSub: "நாங்கள் சர்வரில் அதன் உரையைப் படிக்கிறோம் — கோப்பு ஒருபோதும் சேமிக்கப்படாது.",
      privLine: "PDF மட்டும், அதிகபட்சம் 10 MB. இந்த அமர்வுக்கு மட்டும் நினைவகத்தில் வைக்கப்படுகிறது.",
      uploading: "உங்கள் பாலிசியைப் படிக்கிறோம்…", uploadOk: "உங்கள் பாலிசியைப் பயன்படுத்துகிறோம்",
      errNotPdf: "அது PDF இல்லை. தயவுசெய்து ஒரு PDF கோப்பைத் தேர்ந்தெடுக்கவும்.",
      errTooLarge: "அந்தக் கோப்பு மிகப் பெரியது — வரம்பு 10 MB.",
      errNoText: "எந்த உரையையும் படிக்க முடியவில்லை — இது ஸ்கேன் செய்யப்பட்ட படமா? வேறு PDF-ஐ முயற்சிக்கவும், அல்லது மாதிரியைப் பயன்படுத்தவும்.",
      errUpload: "அந்த PDF-ஐப் படிக்க முடியவில்லை. தயவுசெய்து வேறு கோப்பை முயற்சிக்கவும், அல்லது மாதிரியைப் பயன்படுத்தவும்.",
      youAsked: "நீங்கள் கேட்டீர்கள்", hearAgain: "மீண்டும் கேளுங்கள்", askAnother: "வேறு கேளுங்கள்",
      grounded: "நீங்கள் பார்க்கும் ஒவ்வொரு எண்ணும் நேரடியாக உங்கள் பாலிசியிலிருந்து எடுக்கப்பட்டது",
      viewClauses: "பாலிசி விதிகளைப் பார்க்கவும்", hideClauses: "விதிகளை மறைக்கவும்",
      yourPolicy: "உங்கள் பாலிசி", clauseTrust: "நீங்கள் பார்க்கும் எண்கள் நேரடியாக கீழே உள்ள விதியிலிருந்து வருகின்றன.",
      fromPolicy: "உங்கள் பாலிசியிலிருந்து", clauses: "விதிகள்", example: "எடுத்துக்காட்டு",
      you: "நீங்கள்", saathi: "பீமா சாத்தி",
      voiceOffTitle: "குரல் முடக்கப்பட்டுள்ளது",
      voiceOffBanner: "பேச Sarvam விசையைச் சேர்க்கவும். இப்போதும் மொழியைத் தேர்ந்தெடுக்கலாம், பாலிசியைப் பார்க்கலாம், விதிகளைப் படிக்கலாம்.",
      voiceOffBody: "குரல் முடக்கப்பட்டுள்ளது — பேச Sarvam விசையைச் சேர்க்கவும். இப்போதும் பாலிசியைப் படிக்கலாம், கீழே கேள்வியை அழுத்தலாம்.",
      didntCatch: "மன்னிக்கவும், சரியாகக் கேட்கவில்லை. பட்டனை அழுத்திப் பிடித்து மீண்டும் சொல்லுங்கள்.",
      networkError: "இணைக்க முடியவில்லை. இணையத்தைச் சரிபார்த்து மீண்டும் முயலவும்.",
      chatError: "பதில் அளிக்கும்போது ஏதோ தவறு நடந்தது. தயவுசெய்து மீண்டும் முயற்சிக்கவும்.",
      retry: "மீண்டும் முயற்சிக்கவும்",
      micDenied: "மைக்ரோஃபோன் தடுக்கப்பட்டுள்ளது. கீழே ஒரு கேள்வியை அழுத்தி கேட்கலாம்.",
      micUnavailable: "இங்கே குரல் உள்ளீடு கிடைக்கவில்லை. தொடங்க கீழே ஒரு கேள்வியை அழுத்தவும்.",
      holdLonger: "பட்டனை இன்னும் சிறிது நேரம் அழுத்திப் பிடித்துப் பேசுங்கள்.",
      starters: ["நான் தனி அறை எடுக்கலாமா?", "₹20,000 ஏன் கழிக்கப்பட்டது?", "எது காப்பீடு செய்யப்படவில்லை?", "என் கோ-பேமெண்ட் எவ்வளவு?"]
    },
    te: {
      back: "వెనుకకు", hold: "మాట్లాడటానికి నొక్కి పట్టుకోండి", listening: "వింటున్నాం…", thinking: "మీ పాలసీని చదువుతున్నాం…",
      speaking: "చెబుతున్నాం…", stop: "ఆపండి",
      askTitle: "మీరు ఏమి తెలుసుకోవాలనుకుంటున్నారు?", micLabel: "మైక్‌ను నొక్కి పట్టుకుని మీ ప్రశ్న అడగండి",
      orTap: "లేదా ఒక ప్రశ్నను నొక్కండి",
      langTitle: "మీరు ఏ భాష మాట్లాడతారు?",
      langSub: "ఒకటి ఎంచుకోండి. దీని తర్వాత అంతా — ప్రశ్నలు మరియు మీరు వినే సమాధానం — అదే భాషలో ఉంటుంది.",
      policyKicker: "దశ 2/4", askKicker: "దశ 3/4",
      policyTitle: "నేను ఏ పాలసీని ఉపయోగించాలి?",
      policySub: "మా నమూనాతో చూడండి, లేదా మీ స్వంత పాలసీ PDFని అప్‌లోడ్ చేయండి.",
      sampleTitle: "మా నమూనా పాలసీని ఉపయోగించండి", sampleBadge: "డిఫాల్ట్",
      sampleSub: "సిద్ధంగా ఉన్న మాక్ హెల్త్ పాలసీ — వెంటనే చూడటం ప్రారంభించండి.",
      uploadTitle: "మీ పాలసీని (PDF) అప్‌లోడ్ చేయండి",
      uploadSub: "మేము సర్వర్‌లో దాని వచనాన్ని చదువుతాం — ఫైల్ ఎప్పుడూ నిల్వ చేయబడదు.",
      privLine: "PDF మాత్రమే, గరిష్టంగా 10 MB. ఈ సెషన్‌కు మాత్రమే మెమరీలో ఉంచబడుతుంది.",
      uploading: "మీ పాలసీని చదువుతున్నాం…", uploadOk: "మీ పాలసీని ఉపయోగిస్తున్నాం",
      errNotPdf: "అది PDF కాదు. దయచేసి ఒక PDF ఫైల్‌ను ఎంచుకోండి.",
      errTooLarge: "ఆ ఫైల్ చాలా పెద్దది — పరిమితి 10 MB.",
      errNoText: "మాకు ఏ వచనమూ దొరకలేదు — ఇది స్కాన్ చేసిన చిత్రమా? మరో PDFని ప్రయత్నించండి, లేదా నమూనాను ఉపయోగించండి.",
      errUpload: "ఆ PDFని చదవలేకపోయాం. దయచేసి మరో ఫైల్‌ను ప్రయత్నించండి, లేదా నమూనాను ఉపయోగించండి.",
      youAsked: "మీరు అడిగారు", hearAgain: "మళ్ళీ వినండి", askAnother: "మరొకటి అడగండి",
      grounded: "మీరు చూసే ప్రతి సంఖ్య నేరుగా మీ పాలసీ నుండి తీసుకోబడింది",
      viewClauses: "పాలసీ నిబంధనలు చూడండి", hideClauses: "నిబంధనలు దాచండి",
      yourPolicy: "మీ పాలసీ", clauseTrust: "మీరు చూసే సంఖ్యలు నేరుగా కింది నిబంధన నుండి వస్తాయి.",
      fromPolicy: "మీ పాలసీ నుండి", clauses: "నిబంధనలు", example: "ఉదాహరణ",
      you: "మీరు", saathi: "బీమా సాథి",
      voiceOffTitle: "వాయిస్ ఆఫ్‌లో ఉంది",
      voiceOffBanner: "మాట్లాడటానికి Sarvam కీని జోడించండి. మీరు ఇప్పటికీ భాషను ఎంచుకోవచ్చు, పాలసీని చూడవచ్చు, నిబంధనలను చదవవచ్చు.",
      voiceOffBody: "వాయిస్ ఆఫ్‌లో ఉంది — మాట్లాడటానికి Sarvam కీని జోడించండి. మీరు ఇప్పటికీ పాలసీని చదవవచ్చు, కింద ప్రశ్నను నొక్కవచ్చు.",
      didntCatch: "క్షమించండి, సరిగ్గా వినిపించలేదు. బటన్ నొక్కి పట్టుకుని మళ్ళీ చెప్పండి.",
      networkError: "కనెక్ట్ కాలేదు. దయచేసి ఇంటర్నెట్ చూసి మళ్ళీ ప్రయత్నించండి.",
      chatError: "సమాధానం ఇస్తున్నప్పుడు ఏదో తప్పు జరిగింది. దయచేసి మళ్ళీ ప్రయత్నించండి.",
      retry: "మళ్ళీ ప్రయత్నించండి",
      micDenied: "మైక్రోఫోన్ బ్లాక్ చేయబడింది. మీరు కింద ఒక ప్రశ్నను నొక్కి అడగవచ్చు.",
      micUnavailable: "ఇక్కడ వాయిస్ ఇన్‌పుట్ అందుబాటులో లేదు. ప్రారంభించడానికి కింద ఒక ప్రశ్నను నొక్కండి.",
      holdLonger: "బటన్‌ను ఇంకొంచెం ఎక్కువసేపు నొక్కి పట్టుకుని మాట్లాడండి.",
      starters: ["నేను ప్రైవేట్ గది తీసుకోవచ్చా?", "₹20,000 ఎందుకు తీసివేశారు?", "ఏది కవర్ కాదు?", "నా కో-పేమెంట్ ఎంత?"]
    },
    bn: {
      back: "পিছনে", hold: "কথা বলতে চেপে ধরুন", listening: "শুনছি…", thinking: "আপনার পলিসি পড়ছি…",
      speaking: "বলছি…", stop: "থামুন",
      askTitle: "আপনি কী জানতে চান?", micLabel: "মাইক চেপে ধরে আপনার প্রশ্ন জিজ্ঞাসা করুন",
      orTap: "অথবা একটি প্রশ্নে চাপ দিন",
      langTitle: "আপনি কোন ভাষায় কথা বলেন?",
      langSub: "একটি বেছে নিন। এরপর সবকিছু — প্রশ্ন এবং আপনি যে উত্তর শুনবেন — সেই ভাষাতেই হবে।",
      policyKicker: "ধাপ ২/৪", askKicker: "ধাপ ৩/৪",
      policyTitle: "আমি কোন পলিসি ব্যবহার করব?",
      policySub: "আমাদের নমুনা দিয়ে দেখুন, অথবা আপনার নিজের পলিসি PDF আপলোড করুন।",
      sampleTitle: "আমাদের নমুনা পলিসি ব্যবহার করুন", sampleBadge: "ডিফল্ট",
      sampleSub: "প্রস্তুত একটি মক হেলথ পলিসি — এখনই দেখা শুরু করুন।",
      uploadTitle: "আপনার পলিসি (PDF) আপলোড করুন",
      uploadSub: "আমরা সার্ভারে এর লেখা পড়ি — ফাইলটি কখনও সংরক্ষণ করা হয় না।",
      privLine: "শুধু PDF, সর্বোচ্চ 10 MB। শুধু এই সেশনের জন্য মেমরিতে রাখা হয়।",
      uploading: "আপনার পলিসি পড়ছি…", uploadOk: "আপনার পলিসি ব্যবহার করছি",
      errNotPdf: "এটি PDF ছিল না। অনুগ্রহ করে একটি PDF ফাইল বেছে নিন।",
      errTooLarge: "ফাইলটি অনেক বড় — সীমা 10 MB।",
      errNoText: "আমরা কোনো লেখা পড়তে পারিনি — এটি কি স্ক্যান করা ছবি? অন্য একটি PDF চেষ্টা করুন, অথবা নমুনা ব্যবহার করুন।",
      errUpload: "সেই PDF পড়া গেল না। অনুগ্রহ করে অন্য একটি ফাইল চেষ্টা করুন, অথবা নমুনা ব্যবহার করুন।",
      youAsked: "আপনি জিজ্ঞাসা করেছেন", hearAgain: "আবার শুনুন", askAnother: "আরেকটি জিজ্ঞাসা করুন",
      grounded: "আপনি যে প্রতিটি সংখ্যা দেখছেন তা সরাসরি আপনার পলিসি থেকে নেওয়া",
      viewClauses: "পলিসির ধারা দেখুন", hideClauses: "ধারা লুকান",
      yourPolicy: "আপনার পলিসি", clauseTrust: "আপনি যে সংখ্যাগুলো দেখছেন তা সরাসরি নিচের ধারা থেকে আসে।",
      fromPolicy: "আপনার পলিসি থেকে", clauses: "ধারা", example: "উদাহরণ",
      you: "আপনি", saathi: "বীমা সাথী",
      voiceOffTitle: "ভয়েস বন্ধ আছে",
      voiceOffBanner: "কথা বলতে একটি Sarvam কী যোগ করুন। আপনি এখনও ভাষা বেছে নিতে পারেন, পলিসি দেখতে পারেন এবং ধারা পড়তে পারেন।",
      voiceOffBody: "ভয়েস বন্ধ আছে — কথা বলতে একটি Sarvam কী যোগ করুন। আপনি এখনও পলিসি পড়তে পারেন এবং নিচে প্রশ্ন চাপতে পারেন।",
      didntCatch: "দুঃখিত, ঠিকমতো শুনতে পাইনি। বোতাম চেপে ধরে আবার বলুন।",
      networkError: "সংযোগ করা গেল না। অনুগ্রহ করে ইন্টারনেট দেখে আবার চেষ্টা করুন।",
      chatError: "উত্তর দেওয়ার সময় কিছু একটা ভুল হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।",
      retry: "আবার চেষ্টা করুন",
      micDenied: "মাইক্রোফোন বন্ধ আছে। আপনি নিচে একটি প্রশ্নে চাপ দিয়ে জিজ্ঞাসা করতে পারেন।",
      micUnavailable: "এখানে ভয়েস ইনপুট পাওয়া যাচ্ছে না। শুরু করতে নিচে একটি প্রশ্নে চাপ দিন।",
      holdLonger: "বোতামটি আরও একটু বেশি সময় চেপে ধরে বলুন।",
      starters: ["আমি কি প্রাইভেট রুম নিতে পারি?", "₹20,000 কেন কাটা হলো?", "কী কভার করা নেই?", "আমার কো-পেমেন্ট কত?"]
    },
    kn: {
      back: "ಹಿಂದೆ", hold: "ಮಾತನಾಡಲು ಒತ್ತಿ ಹಿಡಿಯಿರಿ", listening: "ಕೇಳುತ್ತಿದ್ದೇವೆ…", thinking: "ನಿಮ್ಮ ಪಾಲಿಸಿಯನ್ನು ಓದುತ್ತಿದ್ದೇವೆ…",
      speaking: "ಹೇಳುತ್ತಿದ್ದೇವೆ…", stop: "ನಿಲ್ಲಿಸಿ",
      askTitle: "ನೀವು ಏನು ತಿಳಿಯಲು ಬಯಸುತ್ತೀರಿ?", micLabel: "ಮೈಕ್ ಒತ್ತಿ ಹಿಡಿದು ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಕೇಳಿ",
      orTap: "ಅಥವಾ ಒಂದು ಪ್ರಶ್ನೆಯನ್ನು ಒತ್ತಿ",
      langTitle: "ನೀವು ಯಾವ ಭಾಷೆ ಮಾತನಾಡುತ್ತೀರಿ?",
      langSub: "ಒಂದನ್ನು ಆಯ್ಕೆಮಾಡಿ. ಇದರ ನಂತರ ಎಲ್ಲವೂ — ಪ್ರಶ್ನೆಗಳು ಮತ್ತು ನೀವು ಕೇಳುವ ಉತ್ತರ — ಅದೇ ಭಾಷೆಯಲ್ಲಿ ಇರುತ್ತದೆ.",
      policyKicker: "ಹಂತ 2/4", askKicker: "ಹಂತ 3/4",
      policyTitle: "ನಾನು ಯಾವ ಪಾಲಿಸಿಯನ್ನು ಬಳಸಲಿ?",
      policySub: "ನಮ್ಮ ಮಾದರಿಯೊಂದಿಗೆ ನೋಡಿ, ಅಥವಾ ನಿಮ್ಮ ಸ್ವಂತ ಪಾಲಿಸಿ PDF ಅನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.",
      sampleTitle: "ನಮ್ಮ ಮಾದರಿ ಪಾಲಿಸಿಯನ್ನು ಬಳಸಿ", sampleBadge: "ಡೀಫಾಲ್ಟ್",
      sampleSub: "ಸಿದ್ಧವಾದ ಮಾಕ್ ಹೆಲ್ತ್ ಪಾಲಿಸಿ — ಈಗಲೇ ನೋಡಲು ಪ್ರಾರಂಭಿಸಿ.",
      uploadTitle: "ನಿಮ್ಮ ಪಾಲಿಸಿ (PDF) ಅಪ್‌ಲೋಡ್ ಮಾಡಿ",
      uploadSub: "ನಾವು ಸರ್ವರ್‌ನಲ್ಲಿ ಅದರ ಪಠ್ಯವನ್ನು ಓದುತ್ತೇವೆ — ಫೈಲ್ ಎಂದಿಗೂ ಸಂಗ್ರಹಿಸಲಾಗುವುದಿಲ್ಲ.",
      privLine: "PDF ಮಾತ್ರ, ಗರಿಷ್ಠ 10 MB. ಈ ಸೆಷನ್‌ಗೆ ಮಾತ್ರ ಮೆಮೊರಿಯಲ್ಲಿ ಇರಿಸಲಾಗುತ್ತದೆ.",
      uploading: "ನಿಮ್ಮ ಪಾಲಿಸಿಯನ್ನು ಓದುತ್ತಿದ್ದೇವೆ…", uploadOk: "ನಿಮ್ಮ ಪಾಲಿಸಿಯನ್ನು ಬಳಸುತ್ತಿದ್ದೇವೆ",
      errNotPdf: "ಅದು PDF ಆಗಿರಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಒಂದು PDF ಫೈಲ್ ಆಯ್ಕೆಮಾಡಿ.",
      errTooLarge: "ಆ ಫೈಲ್ ತುಂಬಾ ದೊಡ್ಡದು — ಮಿತಿ 10 MB.",
      errNoText: "ನಮಗೆ ಯಾವುದೇ ಪಠ್ಯ ಸಿಗಲಿಲ್ಲ — ಇದು ಸ್ಕ್ಯಾನ್ ಮಾಡಿದ ಚಿತ್ರವೇ? ಬೇರೆ PDF ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ಮಾದರಿಯನ್ನು ಬಳಸಿ.",
      errUpload: "ಆ PDF ಓದಲು ಆಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಬೇರೆ ಫೈಲ್ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ಮಾದರಿಯನ್ನು ಬಳಸಿ.",
      youAsked: "ನೀವು ಕೇಳಿದ್ದು", hearAgain: "ಮತ್ತೆ ಕೇಳಿ", askAnother: "ಇನ್ನೊಂದು ಕೇಳಿ",
      grounded: "ನೀವು ನೋಡುವ ಪ್ರತಿ ಅಂಕಿ ನೇರವಾಗಿ ನಿಮ್ಮ ಪಾಲಿಸಿಯಿಂದ ತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ",
      viewClauses: "ಪಾಲಿಸಿ ನಿಯಮಗಳನ್ನು ನೋಡಿ", hideClauses: "ನಿಯಮಗಳನ್ನು ಮರೆಮಾಡಿ",
      yourPolicy: "ನಿಮ್ಮ ಪಾಲಿಸಿ", clauseTrust: "ನೀವು ನೋಡುವ ಅಂಕಿಗಳು ನೇರವಾಗಿ ಕೆಳಗಿನ ನಿಯಮದಿಂದ ಬರುತ್ತವೆ.",
      fromPolicy: "ನಿಮ್ಮ ಪಾಲಿಸಿಯಿಂದ", clauses: "ನಿಯಮಗಳು", example: "ಉದಾಹರಣೆ",
      you: "ನೀವು", saathi: "ಬೀಮಾ ಸಾಥಿ",
      voiceOffTitle: "ಧ್ವನಿ ಆಫ್ ಆಗಿದೆ",
      voiceOffBanner: "ಮಾತನಾಡಲು Sarvam ಕೀ ಸೇರಿಸಿ. ನೀವು ಈಗಲೂ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಬಹುದು, ಪಾಲಿಸಿಯನ್ನು ನೋಡಬಹುದು ಮತ್ತು ನಿಯಮಗಳನ್ನು ಓದಬಹುದು.",
      voiceOffBody: "ಧ್ವನಿ ಆಫ್ ಆಗಿದೆ — ಮಾತನಾಡಲು Sarvam ಕೀ ಸೇರಿಸಿ. ನೀವು ಈಗಲೂ ಪಾಲಿಸಿ ಓದಬಹುದು, ಕೆಳಗೆ ಪ್ರಶ್ನೆ ಒತ್ತಬಹುದು.",
      didntCatch: "ಕ್ಷಮಿಸಿ, ಸರಿಯಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ಬಟನ್ ಒತ್ತಿ ಹಿಡಿದು ಮತ್ತೆ ಹೇಳಿ.",
      networkError: "ಸಂಪರ್ಕ ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಇಂಟರ್ನೆಟ್ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
      chatError: "ಉತ್ತರಿಸುವಾಗ ಏನೋ ತಪ್ಪಾಗಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
      retry: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
      micDenied: "ಮೈಕ್ರೊಫೋನ್ ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ. ನೀವು ಕೆಳಗೆ ಒಂದು ಪ್ರಶ್ನೆಯನ್ನು ಒತ್ತಿ ಕೇಳಬಹುದು.",
      micUnavailable: "ಇಲ್ಲಿ ಧ್ವನಿ ಇನ್‌ಪುಟ್ ಲಭ್ಯವಿಲ್ಲ. ಪ್ರಾರಂಭಿಸಲು ಕೆಳಗೆ ಒಂದು ಪ್ರಶ್ನೆಯನ್ನು ಒತ್ತಿ.",
      holdLonger: "ಬಟನ್ ಅನ್ನು ಇನ್ನೂ ಸ್ವಲ್ಪ ಹೊತ್ತು ಒತ್ತಿ ಹಿಡಿದು ಮಾತನಾಡಿ.",
      starters: ["ನಾನು ಖಾಸಗಿ ಕೊಠಡಿ ತೆಗೆದುಕೊಳ್ಳಬಹುದೇ?", "₹20,000 ಏಕೆ ಕಡಿತ ಮಾಡಲಾಯಿತು?", "ಏನು ಕವರ್ ಆಗಿಲ್ಲ?", "ನನ್ನ ಕೋ-ಪೇಮೆಂಟ್ ಎಷ್ಟು?"]
    }
  };

  // Chrome string in the active UI language (falls back UI → en → hi).
  function t(key) {
    var pack = I18N[state.uiLocale] || I18N.en;
    if (pack[key] != null) return pack[key];
    if (I18N.en[key] != null) return I18N.en[key];
    return I18N.hi[key] != null ? I18N.hi[key] : key;
  }
  // Runtime message in the SELECTED voice locale (for the actual user).
  function tv(key) {
    var pack = I18N[state.locale] || I18N.hi;
    if (pack[key] != null) return pack[key];
    if (I18N.en[key] != null) return I18N.en[key];
    return key;
  }

  /* ---------- Card-internal i18n (DISPLAY TEXT ONLY) ----------
     The visual-answer cards are chrome, so their INTERNAL labels follow the
     selected UI language (state.uiLocale) exactly like t() does. This table
     translates ONLY the words a renderer draws — never a number, a rupee
     figure, a percent, a clause id or a technical token (₹/%/PDF/ICU). Numbers
     stay exactly as the policy data provides them.

     Two parts:
       labels  — structural strings the renderers generate (same for sample and
                 uploaded policies). Templates carry their own HTML + {tokens};
                 only words live here, the figures are injected at render time.
       clauses — per-clause card title/note/exceptions for the BUNDLED sample
                 policy only (keyed by clause id). English is the source and the
                 fallback (no `en` entry → policy.json value is used). Uploaded
                 policies are skipped entirely (see clauseTx) so their card
                 title/note render as-is from the source text. */
  var CARD_I18N = {
    labels: {
      en: {
        yourBill: "Your bill", cut: "Cut", youGotPaid: "You got paid", youMentioned: "You mentioned",
        youPay: "You pay", policyPays: "Policy pays",
        isItCovered: "Is it covered?", covered: "covered", notCovered: "not covered",
        coveredCap: "Covered", notCoveredCap: "Not covered",
        coveredNote: "This is what the policy covers — it does not by itself approve your specific claim.",
        noExceptions: "No exceptions are listed in this clause.",
        quoteNote: "Quoted from your policy — no figure to show for this clause.",
        now: "now", cap: "cap", perDay: "/day",
        lakh: "lakh", crore: "crore", thousand: "thousand",
        units: { days: "days", months: "months", years: "years" },
        unitShort: { days: "d", months: "m", years: "y" },
        ofCover: "= {pct} of your cover",
        limitOk: 'Up to <b>{amt}</b> &rarr; fully covered',
        roomScaleDefault: "A costlier room scales the whole bill down.",
        splitCaption: 'The policy pays <b>{policy}</b> of every approved claim — your share is just <span class="cut">{you}</span>.',
        splitSub: 'For every <b>{total}</b> approved — policy pays {pAmt}, you pay {yAmt}.',
        dedCaption: '<span class="cut">{cut} was cut</span>, you got <b>{paid}</b>.',
        vcDed: '<b class="c-cut">&minus;₹{cut}</b> cut &rarr; <b class="c-paid">₹{paid}</b> paid',
        vcDedBill: 'of a ₹{bill} bill'
      },
      hi: {
        yourBill: "आपका बिल", cut: "कटौती", youGotPaid: "आपको मिला", youMentioned: "आपने बताया",
        youPay: "आप देते हैं", policyPays: "पॉलिसी देती है",
        isItCovered: "क्या यह कवर है?", covered: "कवर है", notCovered: "कवर नहीं है",
        coveredCap: "कवर है", notCoveredCap: "कवर नहीं",
        coveredNote: "यह वही है जो पॉलिसी कवर करती है — यह अपने आप आपके विशेष दावे को मंज़ूरी नहीं देती।",
        noExceptions: "इस क्लॉज़ में कोई अपवाद नहीं दिया गया है।",
        quoteNote: "आपकी पॉलिसी से लिया गया — इस क्लॉज़ के लिए दिखाने को कोई आंकड़ा नहीं।",
        now: "अभी", cap: "सीमा", perDay: "/दिन",
        lakh: "लाख", crore: "करोड़", thousand: "हज़ार",
        units: { days: "दिन", months: "महीने", years: "साल" },
        unitShort: { days: "दि", months: "मा", years: "सा" },
        ofCover: "= आपके कवर का {pct}",
        limitOk: '<b>{amt}</b> तक &rarr; पूरा कवर',
        roomScaleDefault: "महँगा कमरा पूरे बिल को उसी अनुपात में घटा देता है।",
        splitCaption: 'हर मंज़ूर दावे का <b>{policy}</b> पॉलिसी देती है — आपका हिस्सा सिर्फ़ <span class="cut">{you}</span> है।',
        splitSub: 'हर <b>{total}</b> मंज़ूर पर — पॉलिसी {pAmt}, आप {yAmt}।',
        dedCaption: '<span class="cut">{cut} काटे गए</span>, आपको <b>{paid}</b> मिले।',
        vcDed: '<b class="c-cut">&minus;₹{cut}</b> कटौती &rarr; <b class="c-paid">₹{paid}</b> मिले',
        vcDedBill: '₹{bill} के बिल में से'
      },
      ta: {
        yourBill: "உங்கள் பில்", cut: "கழிப்பு", youGotPaid: "உங்களுக்கு கிடைத்தது", youMentioned: "நீங்கள் சொன்னது",
        youPay: "நீங்கள் கட்டுவது", policyPays: "பாலிசி கட்டுவது",
        isItCovered: "இது காப்பீடு செய்யப்படுமா?", covered: "காப்பீடு உண்டு", notCovered: "காப்பீடு இல்லை",
        coveredCap: "காப்பீடு உண்டு", notCoveredCap: "காப்பீடு இல்லை",
        coveredNote: "இது பாலிசி காப்பீடு செய்வது — இது தானாக உங்கள் குறிப்பிட்ட உரிமைகோரலை ஒப்புக்கொள்ளாது.",
        noExceptions: "இந்த விதியில் எந்த விதிவிலக்கும் இல்லை.",
        quoteNote: "உங்கள் பாலிசியிலிருந்து எடுக்கப்பட்டது — இந்த விதிக்கு காட்ட எண் எதுவும் இல்லை.",
        now: "இப்போது", cap: "வரம்பு", perDay: "/நாள்",
        lakh: "லட்சம்", crore: "கோடி", thousand: "ஆயிரம்",
        units: { days: "நாட்கள்", months: "மாதங்கள்", years: "ஆண்டுகள்" },
        unitShort: { days: "நா", months: "மா", years: "ஆ" },
        ofCover: "= உங்கள் காப்பீட்டில் {pct}",
        limitOk: '<b>{amt}</b> வரை &rarr; முழு காப்பீடு',
        roomScaleDefault: "விலையுயர்ந்த அறை முழு பில்லையும் அதே விகிதத்தில் குறைக்கிறது.",
        splitCaption: 'ஒவ்வொரு அங்கீகரிக்கப்பட்ட உரிமைகோரலிலும் <b>{policy}</b> பாலிசி கட்டுகிறது — உங்கள் பங்கு வெறும் <span class="cut">{you}</span>.',
        splitSub: 'ஒவ்வொரு <b>{total}</b> அங்கீகாரத்திற்கும் — பாலிசி {pAmt}, நீங்கள் {yAmt}.',
        dedCaption: '<span class="cut">{cut} கழிக்கப்பட்டது</span>, உங்களுக்கு <b>{paid}</b> கிடைத்தது.',
        vcDed: '<b class="c-cut">&minus;₹{cut}</b> கழிப்பு &rarr; <b class="c-paid">₹{paid}</b> கிடைத்தது',
        vcDedBill: '₹{bill} பில்லில்'
      },
      te: {
        yourBill: "మీ బిల్లు", cut: "కోత", youGotPaid: "మీకు వచ్చింది", youMentioned: "మీరు చెప్పింది",
        youPay: "మీరు చెల్లిస్తారు", policyPays: "పాలసీ చెల్లిస్తుంది",
        isItCovered: "ఇది కవర్ అవుతుందా?", covered: "కవర్ ఉంది", notCovered: "కవర్ లేదు",
        coveredCap: "కవర్ ఉంది", notCoveredCap: "కవర్ లేదు",
        coveredNote: "ఇది పాలసీ కవర్ చేసేది — ఇది తనంతట తానే మీ నిర్దిష్ట క్లెయిమ్‌ను ఆమోదించదు.",
        noExceptions: "ఈ నిబంధనలో ఎలాంటి మినహాయింపులు లేవు.",
        quoteNote: "మీ పాలసీ నుండి తీసుకోబడింది — ఈ నిబంధనకు చూపించడానికి సంఖ్య లేదు.",
        now: "ఇప్పుడు", cap: "పరిమితి", perDay: "/రోజు",
        lakh: "లక్ష", crore: "కోటి", thousand: "వేలు",
        units: { days: "రోజులు", months: "నెలలు", years: "సంవత్సరాలు" },
        unitShort: { days: "రో", months: "నె", years: "సం" },
        ofCover: "= మీ కవర్‌లో {pct}",
        limitOk: '<b>{amt}</b> వరకు &rarr; పూర్తి కవర్',
        roomScaleDefault: "ఖరీదైన గది మొత్తం బిల్లును అదే నిష్పత్తిలో తగ్గిస్తుంది.",
        splitCaption: 'ప్రతి ఆమోదిత క్లెయిమ్‌లో <b>{policy}</b> పాలసీ చెల్లిస్తుంది — మీ వాటా కేవలం <span class="cut">{you}</span>.',
        splitSub: 'ప్రతి <b>{total}</b> ఆమోదానికి — పాలసీ {pAmt}, మీరు {yAmt}.',
        dedCaption: '<span class="cut">{cut} కోత పడింది</span>, మీకు <b>{paid}</b> వచ్చింది.',
        vcDed: '<b class="c-cut">&minus;₹{cut}</b> కోత &rarr; <b class="c-paid">₹{paid}</b> వచ్చింది',
        vcDedBill: '₹{bill} బిల్లులో'
      },
      bn: {
        yourBill: "আপনার বিল", cut: "কাটা", youGotPaid: "আপনি পেয়েছেন", youMentioned: "আপনি বলেছেন",
        youPay: "আপনি দেন", policyPays: "পলিসি দেয়",
        isItCovered: "এটি কি কভার করা আছে?", covered: "কভার করা আছে", notCovered: "কভার করা নেই",
        coveredCap: "কভার আছে", notCoveredCap: "কভার নেই",
        coveredNote: "পলিসি এটিই কভার করে — এটি নিজে থেকে আপনার নির্দিষ্ট দাবি অনুমোদন করে না।",
        noExceptions: "এই ধারায় কোনো ব্যতিক্রম উল্লেখ নেই।",
        quoteNote: "আপনার পলিসি থেকে নেওয়া — এই ধারার জন্য দেখানোর মতো কোনো সংখ্যা নেই।",
        now: "এখন", cap: "সীমা", perDay: "/দিন",
        lakh: "লক্ষ", crore: "কোটি", thousand: "হাজার",
        units: { days: "দিন", months: "মাস", years: "বছর" },
        unitShort: { days: "দি", months: "মা", years: "ব" },
        ofCover: "= আপনার কভারের {pct}",
        limitOk: '<b>{amt}</b> পর্যন্ত &rarr; সম্পূর্ণ কভার',
        roomScaleDefault: "দামি ঘর পুরো বিল একই অনুপাতে কমিয়ে দেয়।",
        splitCaption: 'প্রতিটি অনুমোদিত দাবির <b>{policy}</b> পলিসি দেয় — আপনার অংশ মাত্র <span class="cut">{you}</span>।',
        splitSub: 'প্রতি <b>{total}</b> অনুমোদনে — পলিসি {pAmt}, আপনি {yAmt}।',
        dedCaption: '<span class="cut">{cut} কাটা হয়েছে</span>, আপনি পেয়েছেন <b>{paid}</b>।',
        vcDed: '<b class="c-cut">&minus;₹{cut}</b> কাটা &rarr; <b class="c-paid">₹{paid}</b> পেয়েছেন',
        vcDedBill: '₹{bill} বিলের মধ্যে'
      },
      mr: {
        yourBill: "तुमचे बिल", cut: "कपात", youGotPaid: "तुम्हाला मिळाले", youMentioned: "तुम्ही सांगितले",
        youPay: "तुम्ही भरता", policyPays: "पॉलिसी भरते",
        isItCovered: "हे कव्हर आहे का?", covered: "कव्हर आहे", notCovered: "कव्हर नाही",
        coveredCap: "कव्हर आहे", notCoveredCap: "कव्हर नाही",
        coveredNote: "पॉलिसी हेच कव्हर करते — ती स्वतःहून तुमचा विशिष्ट दावा मंजूर करत नाही.",
        noExceptions: "या कलमात कोणताही अपवाद दिलेला नाही.",
        quoteNote: "तुमच्या पॉलिसीमधून घेतले — या कलमासाठी दाखवायला कोणताही आकडा नाही.",
        now: "आता", cap: "मर्यादा", perDay: "/दिवस",
        lakh: "लाख", crore: "कोटी", thousand: "हजार",
        units: { days: "दिवस", months: "महिने", years: "वर्षे" },
        unitShort: { days: "दि", months: "म", years: "व" },
        ofCover: "= तुमच्या कव्हरच्या {pct}",
        limitOk: '<b>{amt}</b> पर्यंत &rarr; पूर्ण कव्हर',
        roomScaleDefault: "महागडी खोली संपूर्ण बिल त्याच प्रमाणात कमी करते.",
        splitCaption: 'प्रत्येक मंजूर दाव्याचा <b>{policy}</b> पॉलिसी भरते — तुमचा वाटा फक्त <span class="cut">{you}</span> आहे.',
        splitSub: 'प्रत्येक <b>{total}</b> मंजुरीवर — पॉलिसी {pAmt}, तुम्ही {yAmt}.',
        dedCaption: '<span class="cut">{cut} कापले गेले</span>, तुम्हाला <b>{paid}</b> मिळाले.',
        vcDed: '<b class="c-cut">&minus;₹{cut}</b> कपात &rarr; <b class="c-paid">₹{paid}</b> मिळाले',
        vcDedBill: '₹{bill} च्या बिलातून'
      },
      kn: {
        yourBill: "ನಿಮ್ಮ ಬಿಲ್", cut: "ಕಡಿತ", youGotPaid: "ನಿಮಗೆ ಸಿಕ್ಕಿತು", youMentioned: "ನೀವು ಹೇಳಿದ್ದು",
        youPay: "ನೀವು ಪಾವತಿಸುತ್ತೀರಿ", policyPays: "ಪಾಲಿಸಿ ಪಾವತಿಸುತ್ತದೆ",
        isItCovered: "ಇದು ಕವರ್ ಆಗಿದೆಯೇ?", covered: "ಕವರ್ ಇದೆ", notCovered: "ಕವರ್ ಇಲ್ಲ",
        coveredCap: "ಕವರ್ ಇದೆ", notCoveredCap: "ಕವರ್ ಇಲ್ಲ",
        coveredNote: "ಪಾಲಿಸಿ ಇದನ್ನೇ ಕವರ್ ಮಾಡುತ್ತದೆ — ಇದು ತಾನಾಗಿಯೇ ನಿಮ್ಮ ನಿರ್ದಿಷ್ಟ ಕ್ಲೈಮ್ ಅನ್ನು ಅನುಮೋದಿಸುವುದಿಲ್ಲ.",
        noExceptions: "ಈ ನಿಯಮದಲ್ಲಿ ಯಾವುದೇ ವಿನಾಯಿತಿ ನೀಡಿಲ್ಲ.",
        quoteNote: "ನಿಮ್ಮ ಪಾಲಿಸಿಯಿಂದ ತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ — ಈ ನಿಯಮಕ್ಕೆ ತೋರಿಸಲು ಯಾವುದೇ ಸಂಖ್ಯೆ ಇಲ್ಲ.",
        now: "ಈಗ", cap: "ಮಿತಿ", perDay: "/ದಿನ",
        lakh: "ಲಕ್ಷ", crore: "ಕೋಟಿ", thousand: "ಸಾವಿರ",
        units: { days: "ದಿನಗಳು", months: "ತಿಂಗಳು", years: "ವರ್ಷಗಳು" },
        unitShort: { days: "ದಿ", months: "ತಿಂ", years: "ವ" },
        ofCover: "= ನಿಮ್ಮ ಕವರ್‌ನ {pct}",
        limitOk: '<b>{amt}</b> ವರೆಗೆ &rarr; ಪೂರ್ಣ ಕವರ್',
        roomScaleDefault: "ದುಬಾರಿ ಕೊಠಡಿ ಇಡೀ ಬಿಲ್ ಅನ್ನು ಅದೇ ಅನುಪಾತದಲ್ಲಿ ಕಡಿಮೆ ಮಾಡುತ್ತದೆ.",
        splitCaption: 'ಪ್ರತಿ ಅನುಮೋದಿತ ಕ್ಲೈಮ್‌ನ <b>{policy}</b> ಪಾಲಿಸಿ ಪಾವತಿಸುತ್ತದೆ — ನಿಮ್ಮ ಪಾಲು ಕೇವಲ <span class="cut">{you}</span>.',
        splitSub: 'ಪ್ರತಿ <b>{total}</b> ಅನುಮೋದನೆಗೆ — ಪಾಲಿಸಿ {pAmt}, ನೀವು {yAmt}.',
        dedCaption: '<span class="cut">{cut} ಕಡಿತವಾಯಿತು</span>, ನಿಮಗೆ <b>{paid}</b> ಸಿಕ್ಕಿತು.',
        vcDed: '<b class="c-cut">&minus;₹{cut}</b> ಕಡಿತ &rarr; <b class="c-paid">₹{paid}</b> ಸಿಕ್ಕಿತು',
        vcDedBill: '₹{bill} ಬಿಲ್‌ನಲ್ಲಿ'
      }
    },
    // Per-clause card title/note/exceptions for the BUNDLED sample policy only.
    // No `en` entry on purpose: English falls back to policy.json's own values.
    clauses: {
      "1.1": {
        hi: { title: "आपका कुल कवर", note: "एक साल में आपकी पॉलिसी ज़्यादा से ज़्यादा इतना दे सकती है।" },
        ta: { title: "உங்கள் மொத்த காப்பீடு", note: "ஒரு வருடத்தில் உங்கள் பாலிசி அதிகபட்சம் இவ்வளவு கொடுக்கும்." },
        te: { title: "మీ మొత్తం కవర్", note: "ఒక సంవత్సరంలో మీ పాలసీ గరిష్టంగా ఇంత చెల్లించగలదు." },
        bn: { title: "আপনার মোট কভার", note: "এক বছরে আপনার পলিসি সর্বোচ্চ এতটা দিতে পারে।" },
        mr: { title: "तुमचे एकूण कव्हर", note: "एका वर्षात तुमची पॉलिसी जास्तीत जास्त इतके देऊ शकते." },
        kn: { title: "ನಿಮ್ಮ ಒಟ್ಟು ಕವರ್", note: "ಒಂದು ವರ್ಷದಲ್ಲಿ ನಿಮ್ಮ ಪಾಲಿಸಿ ಗರಿಷ್ಠ ಇಷ್ಟು ಪಾವತಿಸಬಹುದು." }
      },
      "3.1": {
        hi: { title: "कमरे के किराये की सीमा", note: "इसके भीतर एक सामान्य प्राइवेट कमरा चलेगा; महँगा कमरा पूरे बिल को घटा देता है।" },
        ta: { title: "அறை வாடகை வரம்பு", note: "இதற்குள் ஒரு சாதாரண தனி அறை சரி; விலையுயர்ந்த அறை முழு பில்லையும் குறைக்கிறது." },
        te: { title: "గది అద్దె పరిమితి", note: "దీనిలో ఒక సాధారణ ప్రైవేట్ గది సరి; ఖరీదైన గది మొత్తం బిల్లును తగ్గిస్తుంది." },
        bn: { title: "ঘর ভাড়ার সীমা", note: "এর মধ্যে একটি সাধারণ প্রাইভেট ঘর চলবে; দামি ঘর পুরো বিল কমিয়ে দেয়।" },
        mr: { title: "खोली भाड्याची मर्यादा", note: "यामध्ये एक सामान्य खाजगी खोली चालते; महागडी खोली संपूर्ण बिल कमी करते." },
        kn: { title: "ಕೊಠಡಿ ಬಾಡಿಗೆ ಮಿತಿ", note: "ಇದರೊಳಗೆ ಸಾಮಾನ್ಯ ಖಾಸಗಿ ಕೊಠಡಿ ಸರಿ; ದುಬಾರಿ ಕೊಠಡಿ ಇಡೀ ಬಿಲ್ ಕಡಿಮೆ ಮಾಡುತ್ತದೆ." }
      },
      "3.2": {
        hi: { title: "आईसीयू सीमा, प्रति दिन" },
        ta: { title: "ஐசியூ வரம்பு, ஒரு நாளுக்கு" },
        te: { title: "ఐసీయూ పరిమితి, రోజుకు" },
        bn: { title: "আইসিইউ সীমা, প্রতিদিন" },
        mr: { title: "आयसीयू मर्यादा, प्रतिदिन" },
        kn: { title: "ಐಸಿಯು ಮಿತಿ, ದಿನಕ್ಕೆ" }
      },
      "3.3": {
        hi: { title: "आपके बिल के साथ क्या हुआ", note: "महँगे कमरे ने पूरे बिल को उसी अनुपात में घटा दिया।" },
        ta: { title: "உங்கள் பில்லுக்கு என்ன ஆனது", note: "விலையுயர்ந்த அறை முழு பில்லையும் அதே விகிதத்தில் குறைத்தது." },
        te: { title: "మీ బిల్లుకు ఏమైంది", note: "ఖరీదైన గది మొత్తం బిల్లును అదే నిష్పత్తిలో తగ్గించింది." },
        bn: { title: "আপনার বিলের কী হলো", note: "দামি ঘর পুরো বিল একই অনুপাতে কমিয়ে দিয়েছে।" },
        mr: { title: "तुमच्या बिलाचे काय झाले", note: "महागड्या खोलीने संपूर्ण बिल त्याच प्रमाणात कमी केले." },
        kn: { title: "ನಿಮ್ಮ ಬಿಲ್‌ಗೆ ಏನಾಯಿತು", note: "ದುಬಾರಿ ಕೊಠಡಿ ಇಡೀ ಬಿಲ್ ಅನ್ನು ಅದೇ ಅನುಪಾತದಲ್ಲಿ ಕಡಿಮೆ ಮಾಡಿತು." }
      },
      "4.1": {
        hi: { title: "कौन कितना देता है", note: "आपका को-पे मंज़ूर रकम का 5% है।" },
        ta: { title: "யார் எவ்வளவு கட்டுகிறார்கள்", note: "உங்கள் கோ-பே அங்கீகரிக்கப்பட்ட தொகையில் 5%." },
        te: { title: "ఎవరు ఎంత చెల్లిస్తారు", note: "మీ కో-పే ఆమోదిత మొత్తంలో 5%." },
        bn: { title: "কে কত দেয়", note: "আপনার কো-পে অনুমোদিত অর্থের 5%।" },
        mr: { title: "कोण किती भरते", note: "तुमचा को-पे मंजूर रकमेच्या 5% आहे." },
        kn: { title: "ಯಾರು ಎಷ್ಟು ಪಾವತಿಸುತ್ತಾರೆ", note: "ನಿಮ್ಮ ಕೋ-ಪೇ ಅನುಮೋದಿತ ಮೊತ್ತದ 5%." }
      },
      "7.1": {
        hi: { title: "पहले से मौजूद बीमारियाँ", note: "लगातार 36 महीने के बाद ही कवर होती हैं।" },
        ta: { title: "முன்பே இருந்த நோய்கள்", note: "தொடர்ந்து 36 மாதங்களுக்குப் பிறகே காப்பீடு." },
        te: { title: "ముందే ఉన్న వ్యాధులు", note: "నిరంతరం 36 నెలల తర్వాతే కవర్." },
        bn: { title: "আগে থেকে থাকা রোগ", note: "একটানা 36 মাস পরেই কভার হয়।" },
        mr: { title: "आधीपासून असलेले आजार", note: "सलग 36 महिन्यांनंतरच कव्हर होतात." },
        kn: { title: "ಮೊದಲೇ ಇದ್ದ ರೋಗಗಳು", note: "ನಿರಂತರ 36 ತಿಂಗಳ ನಂತರವೇ ಕವರ್." }
      },
      "7.3": {
        hi: { title: "पहले 30 दिन", note: "बीमारी 30 दिन बाद कवर होती है; दुर्घटना पहले दिन से कवर है।" },
        ta: { title: "முதல் 30 நாட்கள்", note: "நோய் 30 நாட்களுக்குப் பிறகு காப்பீடு; விபத்து முதல் நாளிலிருந்தே காப்பீடு." },
        te: { title: "మొదటి 30 రోజులు", note: "అనారోగ్యం 30 రోజుల తర్వాత కవర్; ప్రమాదం మొదటి రోజు నుండే కవర్." },
        bn: { title: "প্রথম 30 দিন", note: "অসুখ 30 দিন পরে কভার হয়; দুর্ঘটনা প্রথম দিন থেকেই কভার।" },
        mr: { title: "पहिले 30 दिवस", note: "आजार 30 दिवसांनंतर कव्हर होतो; अपघात पहिल्या दिवसापासून कव्हर." },
        kn: { title: "ಮೊದಲ 30 ದಿನಗಳು", note: "ಕಾಯಿಲೆ 30 ದಿನಗಳ ನಂತರ ಕವರ್; ಅಪಘಾತ ಮೊದಲ ದಿನದಿಂದಲೇ ಕವರ್." }
      },
      "8.1": {
        hi: { title: "कॉस्मेटिक / प्लास्टिक सर्जरी", exceptions: ["दुर्घटना, जलने या कैंसर के कारण हो तो कवर है (डॉक्टर द्वारा प्रमाणित)"] },
        ta: { title: "அழகு / பிளாஸ்டிக் அறுவை சிகிச்சை", exceptions: ["விபத்து, தீக்காயம் அல்லது புற்றுநோயால் ஏற்பட்டால் காப்பீடு (மருத்துவர் சான்று)"] },
        te: { title: "సౌందర్య / ప్లాస్టిక్ సర్జరీ", exceptions: ["ప్రమాదం, కాలిన గాయాలు లేదా క్యాన్సర్ వల్ల అయితే కవర్ (డాక్టర్ ధృవీకరణ)"] },
        bn: { title: "কসমেটিক / প্লাস্টিক সার্জারি", exceptions: ["দুর্ঘটনা, পোড়া বা ক্যান্সারের কারণে হলে কভার (ডাক্তার দ্বারা প্রত্যয়িত)"] },
        mr: { title: "कॉस्मेटिक / प्लास्टिक सर्जरी", exceptions: ["अपघात, भाजणे किंवा कर्करोगामुळे असल्यास कव्हर (डॉक्टरांनी प्रमाणित)"] },
        kn: { title: "ಸೌಂದರ್ಯ / ಪ್ಲಾಸ್ಟಿಕ್ ಸರ್ಜರಿ", exceptions: ["ಅಪಘಾತ, ಸುಟ್ಟಗಾಯ ಅಥವಾ ಕ್ಯಾನ್ಸರ್‌ನಿಂದ ಆದರೆ ಕವರ್ (ವೈದ್ಯರಿಂದ ದೃಢೀಕೃತ)"] }
      },
      "8.2": {
        hi: { title: "सामान्य दाँतों का इलाज", exceptions: ["दुर्घटना में चोट के कारण अस्पताल में भर्ती ज़रूरी हो तो कवर है"] },
        ta: { title: "சாதாரண பல் சிகிச்சை", exceptions: ["விபத்து காயத்தால் மருத்துவமனையில் சேர வேண்டியிருந்தால் காப்பீடு"] },
        te: { title: "సాధారణ దంత చికిత్స", exceptions: ["ప్రమాద గాయం వల్ల ఆసుపత్రిలో చేరాల్సి వస్తే కవర్"] },
        bn: { title: "সাধারণ দাঁতের চিকিৎসা", exceptions: ["দুর্ঘটনায় আঘাতের কারণে হাসপাতালে ভর্তি দরকার হলে কভার"] },
        mr: { title: "सामान्य दातांचे उपचार", exceptions: ["अपघाती दुखापतीमुळे रुग्णालयात दाखल करावे लागल्यास कव्हर"] },
        kn: { title: "ಸಾಮಾನ್ಯ ಹಲ್ಲಿನ ಚಿಕಿತ್ಸೆ", exceptions: ["ಅಪಘಾತದ ಗಾಯದಿಂದ ಆಸ್ಪತ್ರೆಗೆ ದಾಖಲಾಗಬೇಕಾದರೆ ಕವರ್"] }
      },
      "8.3": {
        hi: { title: "ग़ैर-मेडिकल और लाइफ़स्टाइल चीज़ें" },
        ta: { title: "மருத்துவம் அல்லாத & வாழ்க்கைமுறை பொருட்கள்" },
        te: { title: "వైద్యేతర & జీవనశైలి వస్తువులు" },
        bn: { title: "অ-চিকিৎসা ও লাইফস্টাইল জিনিস" },
        mr: { title: "वैद्यकीय नसलेल्या व जीवनशैली वस्तू" },
        kn: { title: "ವೈದ್ಯಕೀಯವಲ್ಲದ ಮತ್ತು ಜೀವನಶೈಲಿ ವಸ್ತುಗಳು" }
      }
    }
  };

  // The card internals follow the chosen UI language (chrome), like t().
  function cardLocale() { return state.uiLocale || "en"; }

  // Fill {token} placeholders in a template, without touching regex/$ specials.
  function fillTpl(tpl, map) {
    var out = String(tpl);
    for (var k in map) {
      if (Object.prototype.hasOwnProperty.call(map, k)) out = out.split("{" + k + "}").join(map[k]);
    }
    return out;
  }

  // Structural card label (en is the source + fallback).
  function ct(key) {
    var pack = CARD_I18N.labels[cardLocale()] || CARD_I18N.labels.en;
    if (pack && pack[key] != null) return pack[key];
    return CARD_I18N.labels.en[key] != null ? CARD_I18N.labels.en[key] : key;
  }
  // Localised full unit word (days/months/years), normalised from any form.
  function ctUnit(unit) {
    var u = String(unit || "").toLowerCase();
    var key = /year/.test(u) ? "years" : /month/.test(u) ? "months" : /day/.test(u) ? "days" : null;
    if (!key) return unit; // unknown unit (uploads) — leave as-is
    var pack = CARD_I18N.labels[cardLocale()] || CARD_I18N.labels.en;
    return (pack.units && pack.units[key] != null) ? pack.units[key] : CARD_I18N.labels.en.units[key];
  }
  // Short unit token for the tight timeline rail (native, never a latin letter).
  function ctUnitShort(unit) {
    var u = String(unit || "").toLowerCase();
    var key = /year/.test(u) ? "years" : /month/.test(u) ? "months" : "days";
    var pack = CARD_I18N.labels[cardLocale()] || CARD_I18N.labels.en;
    return (pack.unitShort && pack.unitShort[key] != null) ? pack.unitShort[key] : CARD_I18N.labels.en.unitShort[key];
  }
  // Localised rupee suffix ("/day"); unknown suffixes (uploads) pass through.
  function ctSuffix(suf) {
    if (!suf) return "";
    return /day/i.test(suf) ? ct("perDay") : suf;
  }

  // Per-clause override for the SAMPLE policy only. Uploaded policies (policyId
  // set) are skipped so their card title/note render as-is from source text.
  function clauseTx(v) {
    if (state.policyId) return null;
    var id = v && v.clause_id != null ? String(v.clause_id) : null;
    if (!id) return null;
    var entry = CARD_I18N.clauses[id];
    return entry ? (entry[cardLocale()] || null) : null;
  }
  function cardTitle(v, fallback) {
    var tx = clauseTx(v);
    if (tx && tx.title) return tx.title;
    return (v && v.title) || fallback;
  }
  function cardNote(v) {
    var tx = clauseTx(v);
    if (tx && tx.note != null) return tx.note;
    return v && v.note != null ? v.note : null;
  }
  function cardExceptions(v) {
    var tx = clauseTx(v);
    if (tx && Array.isArray(tx.exceptions)) return tx.exceptions;
    return Array.isArray(v && v.exceptions) ? v.exceptions : [];
  }

  /* ---------- Illustration set (inline SVG, theme-aware) ---------- */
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

  // clause id -> concept picture (sample policy numbering; uploads fall through)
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
  // visual-kind -> concept picture (used for uploaded clauses whose ids differ)
  function conceptForVisual(v) {
    if (!v) return "document";
    switch (v.kind) {
      case "amount": return "money";
      case "limit": return "room";
      case "split": return "copay";
      case "waiting": return "calendar";
      case "coverage": return "excluded";
      case "deduction": return "deduction";
      default: return "document";
    }
  }
  var STARTER_CONCEPTS = ["room", "deduction", "excluded", "copay"];
  function illo(concept) { return ILLO[concept] || ILLO.document; }

  // One visual of every kind — the ?preview=gallery QA hook only.
  var SAMPLE_VISUALS = [
    { kind: "amount", tone: "good", title: "Your total cover", primary: { value: 500000, unit: "₹" }, note: "The most your policy can pay in a year." },
    { kind: "limit", tone: "neutral", title: "Room rent limit", primary: { value: 5000, unit: "₹", suffix: "/day" }, secondary: [{ label: "= 2% of your cover", value: 2, unit: "%" }], note: "A costlier room scales the whole bill down." },
    { kind: "split", tone: "neutral", title: "Who pays what", parts: [{ label: "You pay", percent: 5, tone: "caution" }, { label: "Policy pays", percent: 95, tone: "good" }], note: "Your co-pay is 5% of the approved amount." },
    { kind: "waiting", tone: "caution", title: "Pre-existing conditions", primary: { value: 36, unit: "months" }, note: "Covered only after 36 months of continuous cover." },
    { kind: "coverage", tone: "bad", title: "Routine dental treatment", covered: false, exceptions: ["Unless due to an accidental injury needing hospitalisation"] },
    { kind: "deduction", tone: "caution", title: "What happened to your bill", example: { limit: 5000, bill: 100000, cut: 20000, paid: 80000, paid_percent: 80 }, note: "A costlier room scaled the whole bill down.", user_value: { label: "You mentioned", value: 20000, unit: "₹" } },
    { kind: "quote", tone: "neutral", title: "Grievance redressal", quote: "Contact the insurer helpline for any complaint or query you have." }
  ];

  /* ============================================================
     VISUAL ANSWER CARDS — built ONLY from the server's `visual`
     object. Numbers are never invented here; the sole user-derived
     figure is clearly labelled. Kinds: amount · limit · split ·
     waiting · coverage · deduction · quote.
     ============================================================ */
  function fmtINR(n) {
    var v = Number(n);
    if (!isFinite(v)) return String(n);
    return Math.round(v).toLocaleString("en-IN");
  }
  function humanINR(n) {
    var v = Number(n);
    if (!isFinite(v)) return "";
    if (v >= 10000000) return trimNum(v / 10000000) + " " + ct("crore");
    if (v >= 100000) return trimNum(v / 100000) + " " + ct("lakh");
    if (v >= 1000) return trimNum(v / 1000) + " " + ct("thousand");
    return fmtINR(v);
  }
  function trimNum(x) { return String(Math.round(x * 100) / 100); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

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
  function hero(to, fmtInr, suffix, prefix) {
    return '<span data-hero data-to="' + to + '" data-fmt="' + (fmtInr ? "inr" : "int") + '"' +
      (suffix ? ' data-suffix="' + esc(suffix) + '"' : "") +
      (prefix ? ' data-prefix="' + esc(prefix) + '"' : "") + ">" +
      (prefix || "") + (fmtInr ? fmtINR(to) : String(to)) + (suffix || "") + "</span>";
  }

  function vaAmount(v) {
    var p = v.primary || {}, val = p.value || 0;
    var suf = p.suffix ? '<span class="va-amt-suf">' + esc(ctSuffix(p.suffix)) + "</span>" : "";
    var sub = (v.secondary && v.secondary.length)
      ? v.secondary.map(function (s) {
        var pct = s.value != null ? s.value + (s.unit || "") : null;
        return pct != null ? esc(fillTpl(ct("ofCover"), { pct: pct })) : esc(s.label || "");
      }).join(" · ")
      : "= " + esc(humanINR(val));
    var note = cardNote(v);
    return '<figcaption class="va-eyebrow">' + esc(cardTitle(v, "Your total cover")) + "</figcaption>" +
      '<div class="va-row">' +
      '<div class="va-art va-art-coin" data-anim>' + COIN_SVG + "</div>" +
      '<div data-anim style="--d:.15s;">' +
      '<div class="va-amt va-amt-lg c-teal"><span class="rs">₹</span>' + hero(val, true) + suf + "</div>" +
      '<div class="va-amt-note">' + sub + "</div></div></div>" +
      (note != null ? '<p class="va-caption">' + esc(note) + "</p>" : "");
  }

  function vaLimit(v) {
    var p = v.primary || {}, val = p.value || 0, suf = ctSuffix(p.suffix);
    var pct = (v.secondary && v.secondary[0]) ? v.secondary[0] : null;
    var pctLabel = pct
      ? esc(pct.value != null ? fillTpl(ct("ofCover"), { pct: pct.value + (pct.unit || "") }) : (pct.label || ""))
      : "";
    var wn = cardNote(v);
    var warnTxt = esc(wn != null ? wn : ct("roomScaleDefault"));
    var gauge =
      '<svg class="va-stage" viewBox="0 0 150 90" width="100%" height="90" aria-hidden="true" preserveAspectRatio="xMidYMid meet">' +
      '<path d="M12 44a44 44 0 0 1 88 0" fill="none" stroke="var(--teal)" stroke-width="11" stroke-linecap="round"/>' +
      '<path d="M100 44a44 44 0 0 0-14-31" fill="none" stroke="var(--marigold)" stroke-width="11" stroke-linecap="round"/>' +
      '<g class="lim-cap"><line x1="100" y1="44" x2="112" y2="33" stroke="var(--marigold-deep)" stroke-width="2.5" stroke-linecap="round"/>' +
      '<text x="116" y="30" class="v-lbl" font-size="11" fill="var(--marigold-deep)">' + esc(ct("cap")) + '</text></g>' +
      '<g class="lim-needle"><line x1="12" y1="44" x2="78" y2="20" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="12" cy="44" r="6" class="vs-ink"/><circle cx="12" cy="44" r="2.4" class="vs-surface"/></g>' +
      '<text x="56" y="70" text-anchor="middle" class="f-teal" font-family="var(--font-display)" font-weight="800" font-size="18"><tspan font-size="12">₹</tspan>' + fmtINR(val) + '<tspan font-size="11" fill="var(--ink-soft)"> ' + esc(suf) + '</tspan></text>' +
      (pctLabel ? '<text x="56" y="83" text-anchor="middle" class="v-lbl" font-size="10.5" fill="var(--ink-faint)">' + pctLabel + "</text>" : "") +
      "</svg>";
    return '<figcaption class="va-eyebrow">' + esc(cardTitle(v, "Your room, per day")) + "</figcaption>" +
      '<div class="va-row"><div class="va-art va-art-room" data-anim>' + ROOM_SVG + "</div>" +
      '<div class="va-gauge" data-anim style="--d:.1s;">' + gauge + "</div></div>" +
      '<div class="va-chips">' +
      '<div class="va-chip ok">' + okDot() + "<span>" + fillTpl(ct("limitOk"), { amt: "₹" + fmtINR(val) + esc(suf) }) + "</span></div>" +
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
    if (!you) you = parts.filter(function (p) { return p !== policy; })[0] || { percent: 0 };
    var pPct = policy ? policy.percent : 0, yPct = you ? you.percent : 0;
    var base = 100000;
    var pAmt = Math.round(base * pPct / 100), yAmt = Math.round(base * yPct / 100);
    var pLabel = esc(ct("policyPays")), yLabel = esc(ct("youPay"));
    var caption = fillTpl(ct("splitCaption"), { policy: hero(pPct, false, "%"), you: yPct + "%" });
    var subLine = fillTpl(ct("splitSub"), {
      total: "₹" + fmtINR(base), pAmt: "₹" + fmtINR(pAmt), yAmt: "₹" + fmtINR(yAmt),
    });
    return '<figcaption class="va-eyebrow">' + esc(cardTitle(v, "Who pays what")) + "</figcaption>" +
      '<div class="va-splitbar" data-anim>' +
      '<div class="va-seg va-seg-policy" style="flex-basis:' + pPct + '%"><span class="va-seg-pct">' + pPct + "%</span></div>" +
      '<div class="va-seg va-seg-you" style="flex-basis:' + yPct + '%"></div>' +
      "</div>" +
      '<div class="va-splitlegend">' +
      '<span class="va-leg"><i class="dotp"></i>' + pLabel + ' &middot; ₹' + fmtINR(pAmt) + "</span>" +
      '<span class="va-leg"><i class="doty"></i>' + yLabel + ' &middot; ₹' + fmtINR(yAmt) + "</span></div>" +
      '<p class="va-caption">' + caption + "</p>" +
      '<p class="va-sub">' + subLine + "</p>";
  }

  function vaWaiting(v) {
    var p = v.primary || {}, val = p.value || 0, unit = p.unit || "months";
    var ushort = esc(ctUnitShort(unit));
    var cal =
      '<svg class="va-stage" viewBox="0 0 96 96" width="92" height="92" aria-hidden="true">' +
      '<rect x="12" y="16" width="72" height="68" rx="13" class="vs-surface" stroke="var(--line)" stroke-width="2"/>' +
      '<path d="M12 32a13 13 0 0 1 13-13h46a13 13 0 0 1 13 13v2H12z" class="vs-teal"/>' +
      '<rect x="28" y="10" width="6" height="16" rx="3" class="vs-teal-d"/>' +
      '<rect x="62" y="10" width="6" height="16" rx="3" class="vs-teal-d"/>' +
      '<text x="48" y="60" text-anchor="middle" class="f-teal" font-family="var(--font-display)" font-weight="800" font-size="30">' + val + "</text>" +
      '<text x="48" y="76" text-anchor="middle" class="v-lbl" font-size="11" fill="var(--ink-soft)">' + esc(ctUnit(unit)) + "</text></svg>";
    var rail =
      '<svg class="va-stage" viewBox="0 0 230 70" width="100%" height="70" aria-hidden="true" preserveAspectRatio="xMidYMid meet">' +
      '<line x1="14" y1="34" x2="196" y2="34" stroke="var(--line)" stroke-width="6" stroke-linecap="round"/>' +
      '<line class="wait-prog" style="--len:182" x1="14" y1="34" x2="196" y2="34" stroke="var(--teal)" stroke-width="6" stroke-linecap="round" stroke-dasharray="2 10"/>' +
      '<circle cx="14" cy="34" r="6" class="vs-teal"/>' +
      '<text x="14" y="56" fill="var(--ink-faint)" font-family="var(--font-ui)" font-weight="700" font-size="10" text-anchor="middle">' + esc(ct("now")) + "</text>" +
      '<text x="196" y="58" class="f-mari" font-family="var(--font-ui)" font-weight="800" font-size="11" text-anchor="middle">' + val + ushort + "</text>" +
      '<g class="wait-lock" transform="translate(196,20)"><circle cx="0" cy="0" r="17" class="vs-mari"/>' +
      '<rect x="-8" y="-2" width="16" height="12" rx="3" fill="#fff"/>' +
      '<path d="M-5 -2v-4a5 5 0 0 1 10 0" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>' +
      '<circle cx="0" cy="4" r="2" class="vs-mari-d"/></g></svg>';
    var note = cardNote(v);
    return '<figcaption class="va-eyebrow">' + esc(cardTitle(v, "How long to wait")) + "</figcaption>" +
      '<div class="va-row"><div class="va-art va-art-cal" data-anim>' + cal + "</div>" +
      '<div class="va-gauge" data-anim style="--d:.1s;">' + rail + "</div></div>" +
      (note != null ? '<p class="va-caption">' + esc(note) + "</p>" : "");
  }

  function vaCoverage(v) {
    var covered = v.covered === true;
    var exc = cardExceptions(v);
    var shield = covered
      ? '<svg class="va-stage" viewBox="0 0 96 104" width="88" height="96" aria-hidden="true">' +
        '<g class="cov-shield"><path d="M48 7l34 12v24c0 21-14.6 38-34 44C28.6 81 14 64 14 43V19L48 7z" class="vs-teal"/></g>' +
        '<path class="cov-mark" style="--len:40" d="M35 46l9 9 18-20" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      : '<svg class="va-stage" viewBox="0 0 96 104" width="88" height="96" aria-hidden="true">' +
        '<g class="cov-shield"><path d="M48 7l34 12v24c0 21-14.6 38-34 44C28.6 81 14 64 14 43V19L48 7z" class="vs-danger"/></g>' +
        '<path class="cov-mark" style="--len:38" d="M37 35l22 22M59 35l-22 22" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg>';
    var title = esc(cardTitle(v, "Is it covered?"));
    var mainChip = covered
      ? '<div class="va-chip ok">' + okDot() + "<span>" + title + " — <b>" + esc(ct("covered")) + "</b></span></div>"
      : '<div class="va-chip no">' + noDot() + "<span>" + title + " — <b>" + esc(ct("notCovered")) + "</b></span></div>";
    var excChips = exc.map(function (e) {
      return '<div class="va-chip warn">' + warnDot() + "<span>" + esc(e) + "</span></div>";
    }).join("");
    var honest = covered
      ? '<p class="va-sub">' + esc(ct("coveredNote")) + "</p>"
      : (exc.length ? "" : '<p class="va-sub">' + esc(ct("noExceptions")) + "</p>");
    return '<figcaption class="va-eyebrow">' + esc(ct("isItCovered")) + "</figcaption>" +
      '<div class="va-cov"><div class="va-cov-art" data-anim>' + shield + "</div>" +
      '<div class="va-chips va-cov-chips" data-anim style="--d:.1s;">' + mainChip + excChips + "</div></div>" + honest;
  }

  function vaDeduction(v) {
    var ex = v.example || {};
    var bill = ex.bill || 0, cut = ex.cut || 0, paid = ex.paid || 0;
    var paidPct = ex.paid_percent != null ? ex.paid_percent : (bill ? Math.round(paid / bill * 100) : 80);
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
      '<div class="va-ded-example" data-anim>' + esc(t("example")) + "</div>" +
      '<div data-anim style="--d:.1s;"><div class="va-ded-k">' + esc(ct("yourBill")) + "</div>" +
      '<div class="va-amt va-ded-bill"><span class="rs">₹</span>' + fmtINR(bill) + "</div></div>" +
      '<div class="ded-minus va-ded-cut-row"><span class="va-ded-minus">&minus;</span><div>' +
      '<div class="va-ded-k c-mari">' + esc(ct("cut")) + '</div><div class="va-amt c-mari va-ded-cut"><span class="rs">₹</span>' + fmtINR(cut) + "</div></div></div>" +
      '<div data-anim style="--d:1s;" class="va-ded-paid-row"><div class="va-ded-k c-teal">' + esc(ct("youGotPaid")) + "</div>" +
      '<div class="va-amt va-ded-paid c-teal"><span class="rs">₹</span>' + hero(paid, true) + "</div></div></div>";
    var userChip = v.user_value
      ? '<div class="va-chips"><div class="va-chip warn"><span class="dot dot-rs">₹</span><span>' +
        esc(ct("youMentioned")) + " <b>₹" + fmtINR(v.user_value.value) + "</b></span></div></div>"
      : "";
    var dedNote = cardNote(v);
    var cap = (dedNote != null ? esc(dedNote) + " " : "") +
      fillTpl(ct("dedCaption"), { cut: "₹" + fmtINR(cut), paid: "₹" + fmtINR(paid) });
    return '<figcaption class="va-eyebrow">' + esc(cardTitle(v, "What happened to your bill")) + "</figcaption>" +
      '<div class="va-row va-row-stretch"><div class="va-art va-art-bill">' + bar + "</div>" + figures + "</div>" +
      userChip + '<p class="va-caption">' + cap + "</p>";
  }

  // Quote card — for an uploaded clause with no number we can trust. We show the
  // clause words verbatim rather than invent a figure.
  function vaQuote(v) {
    return '<figcaption class="va-eyebrow">' + esc(cardTitle(v, "From your policy")) + "</figcaption>" +
      '<blockquote class="va-quote">“' + esc(v.quote || "") + "”</blockquote>" +
      '<p class="va-quote-note">' + esc(ct("quoteNote")) + "</p>";
  }

  var VA_BUILDERS = {
    amount: vaAmount, limit: vaLimit, split: vaSplit,
    waiting: vaWaiting, coverage: vaCoverage, deduction: vaDeduction, quote: vaQuote
  };

  // Screen-reader label — localised from the same card-i18n table so a
  // non-English user never HEARS English either.
  function visualAria(v) {
    var p = v.primary || {}, ex = v.example || {};
    switch (v.kind) {
      case "amount": return cardTitle(v, "Amount") + ": ₹" + fmtINR(p.value) + esc(ctSuffix(p.suffix));
      case "limit": return cardTitle(v, "Limit") + ": ₹" + fmtINR(p.value) + esc(ctSuffix(p.suffix));
      case "waiting": return cardTitle(v, "Waiting period") + ": " + p.value + " " + ctUnit(p.unit);
      case "split": return cardTitle(v, "Who pays what") + ": " + (v.parts || []).map(function (x) {
        return (x.tone === "good" ? ct("policyPays") : ct("youPay")) + " " + x.percent + "%";
      }).join(", ");
      case "coverage": return cardTitle(v, "Coverage") + ": " + (v.covered ? ct("covered") : ct("notCovered"));
      case "deduction": return ct("yourBill") + " ₹" + fmtINR(ex.bill) + ", " + ct("cut") + " ₹" + fmtINR(ex.cut) + ", " + ct("youGotPaid") + " ₹" + fmtINR(ex.paid);
      case "quote": return cardTitle(v, "Policy clause") + ": " + (v.quote || "");
      default: return cardTitle(v, "Policy figure");
    }
  }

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
    setTimeout(settle, dur + 120);
  }
  function revealCard(card) {
    if (!card) return;
    state.activeCard = card;
    requestAnimationFrame(function () { card.classList.add("is-in"); });
  }
  function animateHero(card) {
    if (!card) return;
    var el = card.querySelector("[data-hero]");
    if (el) countOne(el);
    if (!prefersReducedMotion() && !els.html.hasAttribute("data-preview")) card.classList.add("is-speaking");
  }
  function stopHero(card) { if (card) card.classList.remove("is-speaking"); }

  /* ---------- Compact clause visual (policy browser, works with no key) ---------- */
  function renderClauseVisual(v) {
    if (!v || !v.kind) return null;
    var el = document.createElement("div");
    el.className = "vc vc-" + v.kind;
    var p = v.primary || {}, ex = v.example || {};
    var html = "";
    if (v.kind === "amount" || v.kind === "limit") {
      var sec = v.secondary && v.secondary[0];
      var sub = sec
        ? (sec.value != null ? esc(fillTpl(ct("ofCover"), { pct: sec.value + (sec.unit || "") })) : esc(sec.label || ""))
        : "= " + esc(humanINR(p.value));
      html = '<span class="vc-big">₹' + fmtINR(p.value) + (p.suffix ? '<span class="vc-suf">' + esc(ctSuffix(p.suffix)) + "</span>" : "") + "</span>" +
        '<span class="vc-tag">' + sub + "</span>";
    } else if (v.kind === "waiting") {
      html = '<span class="vc-pill vc-pill-wait"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.6M9 2.5h6"/></svg>' +
        p.value + " " + esc(ctUnit(p.unit)) + "</span>";
    } else if (v.kind === "split") {
      var parts = (v.parts || []).slice().sort(function (a, b) { return b.percent - a.percent; });
      var big = parts[0] || { percent: 0 }, small = parts[1] || { percent: 0 };
      html = '<span class="vc-splitbar"><span class="vc-s vc-s-policy" style="flex-basis:' + big.percent + '%"></span>' +
        '<span class="vc-s vc-s-you" style="flex-basis:' + small.percent + '%"></span></span>' +
        '<span class="vc-tag">' + esc(ct("youPay")) + " " + small.percent + "% · " + esc(ct("policyPays")) + " " + big.percent + "%</span>";
    } else if (v.kind === "coverage") {
      var cls = v.covered ? "vc-pill-ok" : "vc-pill-no";
      var vcExc = cardExceptions(v);
      html = '<span class="vc-pill ' + cls + '">' + esc(v.covered ? ct("coveredCap") : ct("notCoveredCap")) + "</span>" +
        (vcExc.length ? '<span class="vc-tag">' + esc(vcExc[0]) + "</span>" : "");
    } else if (v.kind === "deduction") {
      html = '<span class="vc-ded">' + fillTpl(ct("vcDed"), { cut: fmtINR(ex.cut), paid: fmtINR(ex.paid) }) + "</span>" +
        '<span class="vc-tag">' + fillTpl(ct("vcDedBill"), { bill: fmtINR(ex.bill) }) + "</span>";
    } else { return null; } // quote / unknown → clause text already shown above
    el.innerHTML = html;
    return el;
  }

  /* ---------- State ---------- */
  var state = {
    step: 1,
    uiLocale: "en",       // UI chrome follows the selected language once chosen
    locale: "hi",         // selected VOICE/answer locale (starters + guidance)
    langValue: "unknown",
    langChosen: false,
    keySet: null,         // null = unknown (backend not yet answered)
    phase: "idle",
    policyId: null,       // uploaded policy id (null = bundled sample)
    policyTitle: "",
    clauses: {},          // id -> clause (of the ACTIVE policy)
    clauseCount: 0,
    history: [],
    busy: false,
    stream: null,
    activeCard: null,
    lastAnswer: null,     // { text, language } for "Hear again"
    lastQuestion: ""
  };

  /* ---------- DOM ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var els = {};
  var hintTimer = null;
  var ttsUrl = null;

  /* ---------- API helpers ---------- */
  function withTimeout(ms) {
    var c = new AbortController();
    var id = setTimeout(function () { c.abort(); }, ms);
    return { signal: c.signal, clear: function () { clearTimeout(id); } };
  }
  function KeyNotSet() {}

  async function getJSON(path, ms) {
    var to = withTimeout(ms || 12000);
    try {
      var res = await fetch(path, { signal: to.signal, headers: { "Accept": "application/json" } });
      if (res.status === 503) throw new KeyNotSet();
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } finally { to.clear(); }
  }
  async function postJSON(path, body, ms) {
    var to = withTimeout(ms || 22000);
    try {
      var res = await fetch(path, {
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
      back: $("back"),
      dots: document.querySelectorAll(".dot"),
      progress: document.querySelector(".dots"),
      themeToggle: $("theme-toggle"),
      banner: $("voice-banner"),
      bannerTitle: $("voice-banner-title"),
      bannerText: $("voice-banner-text"),
      // screens
      screenLang: $("screen-lang"),
      screenPolicy: $("screen-policy"),
      screenAsk: $("screen-ask"),
      screenAnswer: $("screen-answer"),
      // lang
      langTitle: $("lang-title"), langSub: $("lang-sub"), langs: $("langs"),
      peekBtn: $("sample-peek-btn"), peekOverlay: $("sample-peek"),
      peekClose: $("sample-peek-close"), peekDone: $("sample-peek-done"), peekCard: $("peek-card"),
      // policy
      policyKicker: $("policy-kicker"), policyTitle: $("policy-title"), policySub: $("policy-sub"),
      choiceSample: $("choice-sample"), choiceUpload: $("choice-upload"),
      sampleTitle: $("sample-title"), sampleBadge: $("sample-badge"), sampleSub: $("sample-sub"),
      uploadTitle: $("upload-title"), uploadSub: $("upload-sub"), privLine: $("priv-line"),
      policyFile: $("policy-file"), uploadStatus: $("upload-status"),
      // ask
      askKicker: $("ask-kicker"), askTitle: $("ask-title"),
      mic: $("mic"), micHint: $("mic-hint"), micPhase: $("mic-phase"),
      orRow: $("or-row"), starterChips: $("starter-chips"),
      // answer
      answerLoading: $("answer-loading"), answerResult: $("answer-result"),
      answerPhase: $("answer-phase"), answerHeardLoading: $("answer-heard-loading"),
      qEcho: $("q-echo"), answerText: $("answer-text"), answerExtra: $("answer-extra"),
      vcardHost: $("vcard-host"), citeHost: $("cite-host"),
      again: $("again"), another: $("another"), groundedFoot: $("grounded-foot"),
      // sheet
      clausesSheet: $("clauses-sheet"), clausesToggle: $("clauses-toggle"),
      clausesBadge: $("clauses-badge"), clausesLabel: $("clauses-label"),
      clausePanel: $("clause-panel"), clauseList: $("clause-list"), clauseTrustText: $("clause-trust-text"),
      // audio
      stopBtn: $("stop-audio"), audio: $("tts-audio")
    };

    initTheme();
    renderLanguages();
    localizeChrome();
    wireEvents();
    setPhase("idle");

    loadHealth();
    loadPolicy();      // sample policy by default → populates the clause sheet
    applyPreview();
  }

  /* ---------- Preview hooks (visual QA only, opt-in via URL) ----------
     ?theme=dark|light  ?lang=hi-IN  ?step=1..4  ?preview=gallery */
  function applyPreview() {
    try {
      var p = new URLSearchParams(location.search);
      if (p.get("preview")) els.html.setAttribute("data-preview", "");
      var lang = p.get("lang");
      if (lang) chooseLanguage(lang, true);
      var step = parseInt(p.get("step"), 10);
      if (step >= 1 && step <= 4) { if (!state.langChosen && step > 1) chooseLanguage("hi-IN", true); go(step); }
      if (p.get("preview") === "gallery") setTimeout(demoGallery, 200);
    } catch (e) {}
  }
  function demoGallery() {
    chooseLanguage("en-IN", true);
    go(4);
    els.answerLoading.hidden = true; els.answerResult.hidden = false;
    els.qEcho.textContent = "Every card kind";
    els.answerText.textContent = "A gallery of each visual card.";
    els.vcardHost.innerHTML = "";
    SAMPLE_VISUALS.forEach(function (v) {
      var card = renderVisual(v);
      if (card) { els.vcardHost.appendChild(card); revealCard(card); }
    });
  }

  /* ---------- Theme ---------- */
  function effectiveDark() {
    var attr = els.html.getAttribute("data-theme");
    if (attr === "dark") return true;
    if (attr === "light") return false;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  }
  function initTheme() {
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

  /* ---------- Chrome localization ---------- */
  function localizeChrome() {
    els.html.setAttribute("lang", state.uiLocale);
    document.querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = t(el.getAttribute("data-i18n")); });
    // language screen
    els.langTitle.textContent = t("langTitle");
    els.langSub.textContent = t("langSub");
    // policy screen
    els.policyKicker.textContent = t("policyKicker");
    els.policyTitle.textContent = t("policyTitle");
    els.policySub.textContent = t("policySub");
    els.sampleTitle.textContent = t("sampleTitle");
    els.sampleBadge.textContent = t("sampleBadge");
    els.sampleSub.textContent = t("sampleSub");
    els.uploadTitle.textContent = t("uploadTitle");
    els.uploadSub.textContent = t("uploadSub");
    els.privLine.lastChild.textContent = " " + t("privLine");
    // ask screen
    els.askKicker.textContent = t("askKicker");
    els.askTitle.textContent = t("askTitle");
    els.micHint.textContent = t("micLabel");
    els.orRow.firstElementChild.textContent = t("orTap");
    // answer screen
    els.groundedFoot.textContent = t("grounded");
    // sheet
    els.clausesBadge.textContent = t("yourPolicy");
    els.clauseTrustText.textContent = t("clauseTrust");
    updateClausesLabel();
    // banner
    els.bannerTitle.textContent = t("voiceOffTitle");
    els.bannerText.textContent = t("voiceOffBanner");
    applyPhaseLabel();
  }
  function updateClausesLabel() {
    var open = els.clausesToggle.getAttribute("aria-expanded") === "true";
    els.clausesLabel.textContent = open ? t("hideClauses") : t("viewClauses");
  }

  /* ---------- 1 · Language ---------- */
  function renderLanguages() {
    els.langs.innerHTML = "";
    LANGS.forEach(function (l, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "lang" + (l.auto ? " lang-auto" : "");
      b.style.setProperty("--i", String(i));
      if (l.auto) {
        b.innerHTML = '<span class="lang-auto-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 2.5 15 0 18M12 3c-2.5 2.5-2.5 15 0 18"/></svg></span>' +
          '<span class="choice-body"><span class="native" style="font-size:1.02rem">' + esc(l.native) + '</span><span class="roman">' + esc(l.roman) + "</span></span>";
      } else {
        b.lang = l.locale;
        b.innerHTML = '<span class="native">' + esc(l.native) + '</span><span class="roman">' + esc(l.roman) + "</span>";
      }
      b.addEventListener("click", function () { chooseLanguage(l.code); });
      els.langs.appendChild(b);
    });
  }
  function chooseLanguage(code, silent) {
    state.langValue = code;
    state.locale = localeOf(code);
    state.uiLocale = state.locale;
    state.langChosen = true;
    localizeChrome();
    renderStarters();
    localizeBanner();
    if (!silent) go(2);
  }
  function localizeBanner() {
    els.bannerTitle.textContent = t("voiceOffTitle");
    els.bannerText.textContent = t("voiceOffBanner");
  }

  /* ---------- Sample-answer peek (language screen) ----------
     A dismissible preview of ONE real visual-answer card, so the app's
     distinctiveness is visible before three taps. The card is built from the
     same trusted renderer as a live answer — a clean co-pay split. */
  function openPeek() {
    var sample = {
      kind: "split", tone: "neutral", title: "Who pays what", clause_id: "4.1",
      parts: [{ label: "You pay", percent: 5, tone: "caution" }, { label: "Policy pays", percent: 95, tone: "good" }],
      note: "Your co-pay is 5% of the approved amount."
    };
    els.peekCard.innerHTML = "";
    var card = renderVisual(sample);
    if (card) { els.peekCard.appendChild(card); revealCard(card); }
    els.peekOverlay.hidden = false;
    try { els.peekClose.focus(); } catch (e) {}
  }
  function closePeek() {
    els.peekOverlay.hidden = true;
    els.peekCard.innerHTML = "";
    try { els.peekBtn.focus(); } catch (e) {}
  }

  /* ---------- 2 · Your policy ---------- */
  function useSamplePolicy() {
    state.policyId = null;
    showUploadStatus("", "");
    loadPolicy(); // re-render the sample clauses into the sheet
    go(3);
  }
  function pickUploadFile() { els.policyFile.click(); }

  async function uploadPolicy(file) {
    if (!file) return;
    if (file.type && file.type !== "application/pdf" && !/\.pdf$/i.test(file.name || "")) {
      showUploadStatus(t("errNotPdf"), "err");
      return;
    }
    showUploadStatus(t("uploading"), "busy", true);
    els.choiceUpload.disabled = true;
    var form = new FormData();
    form.append("file", file, file.name || "policy.pdf");
    var to = withTimeout(30000);
    try {
      var res = await fetch("/api/policy/upload", { method: "POST", body: form, signal: to.signal });
      to.clear();
      els.choiceUpload.disabled = false;
      if (!res.ok) { showUploadStatus(uploadErrorFor(res.status, await safeJson(res)), "err"); return; }
      var data = await res.json();
      state.policyId = data.policy_id || null;
      state.policyTitle = data.title || t("uploadOk");
      applyPolicyData(data);
      showUploadStatus(t("uploadOk") + ": " + (data.title || "") + " · " + (data.clauses ? data.clauses.length : 0) + " " + t("clauses"), "ok");
      setTimeout(function () { go(3); }, 450);
    } catch (e) {
      to.clear();
      els.choiceUpload.disabled = false;
      showUploadStatus(t("errUpload"), "err");
    }
  }
  function uploadErrorFor(status, body) {
    var err = body && body.error;
    if (status === 415 || err === "not_pdf") return t("errNotPdf");
    if (status === 413 || err === "too_large") return t("errTooLarge");
    if (err === "no_text") return t("errNoText");
    return t("errUpload");
  }
  async function safeJson(res) { try { return await res.json(); } catch (e) { return null; } }

  function showUploadStatus(msg, kind, busy) {
    if (!msg) { els.uploadStatus.innerHTML = ""; return; }
    var icon = busy ? '<span class="mini-spin" aria-hidden="true"></span>'
      : kind === "err" ? '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16v.5"/></svg>'
        : '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-11"/></svg>';
    els.uploadStatus.innerHTML = '<div class="upload-note ' + (kind || "") + '">' + icon + "<span>" + esc(msg) + "</span></div>";
  }

  /* ---------- Health ---------- */
  async function loadHealth() {
    try {
      var h = await getJSON("/api/health", 8000);
      state.keySet = !!h.keySet;
    } catch (e) {
      if (e instanceof KeyNotSet) state.keySet = false;
    }
    applyKeyState();
  }
  function applyKeyState() {
    var off = state.keySet === false;
    els.banner.hidden = !off;
    els.mic.disabled = off;
    if (off) els.micHint.textContent = t("voiceOffTitle") + " — " + t("micLabel");
    else els.micHint.textContent = t("micLabel");
  }

  /* ---------- Policy ---------- */
  async function loadPolicy() {
    try {
      var p = await getJSON("/api/policy", 10000);
      applyPolicyData(p);
    } catch (e) {
      state.clauses = {}; state.clauseCount = 0;
      els.clauseList.innerHTML = "";
    }
  }
  function applyPolicyData(p) {
    state.policyTitle = (p && p.title) || t("yourPolicy");
    var clauses = (p && Array.isArray(p.clauses)) ? p.clauses : [];
    renderClauses(clauses);
    updateClausesLabel();
  }

  function renderClauses(clauses) {
    state.clauses = {};
    state.clauseCount = clauses.length;
    els.clauseList.innerHTML = "";
    clauses.forEach(function (c) {
      state.clauses[String(c.id)] = c;
      var concept = conceptForClause(c.id);
      if (concept === "document") concept = conceptForVisual(c.visual); // uploaded ids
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
      var cv = renderClauseVisual(c.visual);
      if (cv) body.appendChild(cv);

      li.appendChild(ic);
      li.appendChild(body);
      els.clauseList.appendChild(li);
    });
  }

  function toggleClauses(forceOpen) {
    var open = forceOpen != null ? forceOpen : els.clausePanel.hidden;
    els.clausePanel.hidden = !open;
    els.clausesToggle.setAttribute("aria-expanded", String(open));
    updateClausesLabel();
  }
  function highlightClause(id, scroll) {
    if (!id) return;
    var target = els.clauseList.querySelector('.clause[data-id="' + cssEscape(String(id)) + '"]');
    if (!target) return;
    toggleClauses(true);
    els.clauseList.querySelectorAll(".clause.is-cited").forEach(function (n) { n.classList.remove("is-cited"); });
    void target.offsetWidth;
    target.classList.add("is-cited");
    if (scroll !== false) target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
  }
  function cssEscape(s) {
    if (window.CSS && CSS.escape) return CSS.escape(s);
    return s.replace(/["\\\]]/g, "\\$&");
  }

  /* ---------- 3 · Ask — starters ---------- */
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
      label.setAttribute("lang", state.locale);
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
        submitQuestion(q, chatLangOf(state.langValue)); // the REAL starter text → /api/chat
      });
      els.starterChips.appendChild(b);
    });
  }

  /* ---------- Wizard navigation ---------- */
  function go(n) {
    state.step = n;
    var map = { 1: els.screenLang, 2: els.screenPolicy, 3: els.screenAsk, 4: els.screenAnswer };
    [els.screenLang, els.screenPolicy, els.screenAsk, els.screenAnswer].forEach(function (s) { s.classList.remove("active"); });
    (map[n] || els.screenLang).classList.add("active");
    els.dots.forEach(function (d) {
      var dn = +d.getAttribute("data-d");
      d.classList.toggle("on", dn === n);
      d.classList.toggle("done", dn < n);
    });
    if (els.progress) els.progress.setAttribute("aria-valuenow", String(n));
    els.back.hidden = (n <= 1);
    // policy clauses available from the Ask step onward (non-intrusive)
    els.clausesSheet.hidden = (n < 3);
    if (n !== 4) stopSpeaking();
    // move focus to the new screen's heading for screen-reader users
    var heading = (map[n] || els.screenLang).querySelector(".q, .answer-text");
    if (heading && !els.html.hasAttribute("data-preview")) { try { heading.setAttribute("tabindex", "-1"); heading.focus({ preventScroll: true }); } catch (e) {} }
  }
  function goBack() {
    if (state.step <= 1) return;
    if (state.step === 4) { go(3); return; }
    go(state.step - 1);
  }

  /* ---------- Phase / mic visuals ---------- */
  function setPhase(phase) {
    state.phase = phase;
    els.mic.classList.remove("is-idle", "is-listening", "is-thinking", "is-speaking");
    els.mic.classList.add("is-" + phase);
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
    hintTimer = setTimeout(function () { applyKeyState(); }, 3800);
  }

  /* ---------- The pipeline ----------
     Entry point for BOTH voice (after STT) and starter taps. The question
     passed here is always the REAL user utterance/starter; the answer and the
     card are built from the live /api/chat response for THIS question. */
  function submitQuestion(question, lang) {
    state.lastQuestion = question;
    go(4);
    if (state.keySet === false) { renderVoiceOff(question); return; }
    showLoading(question);
    runChat(question, lang);
  }

  function showLoading(question) {
    els.answerResult.hidden = true;
    els.answerLoading.hidden = false;
    els.answerPhase.textContent = t("thinking");
    els.answerHeardLoading.textContent = question ? (t("youAsked") + ": " + question) : "";
    els.answerHeardLoading.setAttribute("lang", state.locale);
  }

  function renderVoiceOff(question) {
    els.answerLoading.hidden = true;
    els.answerResult.hidden = false;
    els.qEcho.textContent = question;
    els.qEcho.setAttribute("lang", state.locale);
    els.answerText.textContent = tv("voiceOffBody");
    els.answerText.setAttribute("lang", state.locale);
    els.answerExtra.innerHTML = "";
    els.vcardHost.innerHTML = "";
    els.citeHost.innerHTML = "";
    state.activeCard = null;
    state.lastAnswer = null;
    els.again.style.display = "none";
    els.banner.hidden = false;
  }

  async function runChat(question, lang) {
    state.busy = true;
    var hist = state.history.slice(-4);
    try {
      var payload = { question: question, language: lang, history: hist };
      if (state.policyId) payload.policy_id = state.policyId; // ground on the uploaded policy
      var r = await postJSON("/api/chat", payload, 24000);
      state.busy = false;
      renderAnswer(question, r);
      var answer = (r && r.answer ? String(r.answer) : "").trim();
      state.history.push({ role: "user", content: question });
      state.history.push({ role: "assistant", content: answer });
      if (state.history.length > 8) state.history = state.history.slice(-8);
      if (answer) speak(answer, (r && r.language) || lang);
      else setPhase("idle");
    } catch (e) {
      state.busy = false;
      if (e instanceof KeyNotSet) { state.keySet = false; applyKeyState(); renderVoiceOff(question); return; }
      renderAnswerError(question, lang);
    }
  }

  // Render the REAL answer: text, optional cited-clause chip, and the visual
  // card built from THIS response's `visual` (chosen by the live cited_id).
  function renderAnswer(question, r) {
    els.again.style.display = "";
    els.answerLoading.hidden = true;
    els.answerResult.hidden = false;
    els.qEcho.textContent = question;
    els.qEcho.setAttribute("lang", state.locale);

    var answer = (r && r.answer ? String(r.answer) : "").trim();
    els.answerText.textContent = answer || tv("chatError");
    els.answerText.classList.remove("ans-error");
    els.answerText.setAttribute("lang", (r && r.language) || state.locale);

    // spoken indicator (only when voice is on)
    els.answerExtra.innerHTML = "";
    if (state.keySet !== false && answer) els.answerExtra.appendChild(spokenEl(r && r.language));

    // cited-clause chip
    els.citeHost.innerHTML = "";
    if (r && r.cited_id && state.clauses[String(r.cited_id)]) {
      els.citeHost.appendChild(makeCiteChip(String(r.cited_id), state.clauses[String(r.cited_id)].title || ""));
    }

    // the HERO visual card — ALWAYS from the live response, replacing any prior
    els.vcardHost.innerHTML = "";
    state.activeCard = null;
    if (r && r.visual) {
      var card = renderVisual(r.visual);
      if (card) { els.vcardHost.appendChild(card); revealCard(card); }
    }

    if (r && r.cited_id) highlightClause(r.cited_id, false);
    state.lastAnswer = answer ? { text: answer, language: (r && r.language) || state.langValue } : null;
  }

  function renderAnswerError(question, lang) {
    els.answerLoading.hidden = true;
    els.answerResult.hidden = false;
    els.again.style.display = "none";
    els.qEcho.textContent = question;
    els.qEcho.setAttribute("lang", state.locale);
    els.answerText.textContent = tv("networkError");
    els.answerText.classList.add("ans-error");
    els.answerText.removeAttribute("lang");
    els.answerExtra.innerHTML = "";
    els.vcardHost.innerHTML = "";
    els.citeHost.innerHTML = "";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "retry-btn";
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 2.6-6.4M3 4.5V9h4.5"/></svg>';
    var s = document.createElement("span"); s.textContent = t("retry"); btn.appendChild(s);
    btn.addEventListener("click", function () { showLoading(question); runChat(question, lang); });
    els.answerExtra.appendChild(btn);
  }

  function spokenEl(language) {
    var s = document.createElement("span");
    s.className = "spoken";
    var langName = scriptName(language || state.langValue);
    s.innerHTML = '<span class="spoken-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>' +
      (t("speaking").replace(/…$/, "") ) + (langName ? " · " + langName : "");
    return s;
  }
  function scriptName(code) {
    var loc = localeOf(code);
    var m = { hi: "हिंदी", ta: "தமிழ்", te: "తెలుగు", bn: "বাংলা", mr: "मराठी", kn: "ಕನ್ನಡ", en: "English" };
    return m[loc] || "";
  }

  function makeCiteChip(id, title) {
    var chip = document.createElement("button");
    chip.type = "button";
    chip.className = "cite-chip";
    var icWrap = document.createElement("span");
    icWrap.className = "cite-ic";
    icWrap.setAttribute("aria-hidden", "true");
    var concept = conceptForClause(id);
    if (concept === "document") { var c = state.clauses[String(id)]; concept = conceptForVisual(c && c.visual); }
    icWrap.innerHTML = illo(concept);
    chip.appendChild(icWrap);
    var txt = document.createElement("span");
    txt.className = "cite-text";
    var kicker = document.createElement("span");
    kicker.className = "cite-kicker";
    kicker.textContent = t("fromPolicy");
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
    var go2 = document.createElement("span");
    go2.className = "cite-go";
    go2.setAttribute("aria-hidden", "true");
    go2.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
    chip.appendChild(go2);
    chip.addEventListener("click", function () { highlightClause(id); });
    return chip;
  }

  /* ---------- TTS playback ---------- */
  async function speak(text, lang) {
    if (state.keySet === false) { setPhase("idle"); return; }
    setPhase("speaking");
    stopAudioPlayback();
    var to = withTimeout(22000);
    try {
      var res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text, language: lang }),
        signal: to.signal
      });
      if (res.status === 503) { to.clear(); state.keySet = false; applyKeyState(); setPhase("idle"); return; }
      if (!res.ok) throw new Error("HTTP " + res.status);
      var blob = await res.blob();
      to.clear();
      if (ttsUrl) URL.revokeObjectURL(ttsUrl);
      ttsUrl = URL.createObjectURL(blob);
      els.audio.src = ttsUrl;
      els.audio.onended = function () { if (state.phase === "speaking") setPhase("idle"); };
      els.audio.onerror = function () { if (state.phase === "speaking") setPhase("idle"); };
      try { await els.audio.play(); }
      catch (err) { setPhase("idle"); }
    } catch (e) {
      to.clear();
      setPhase("idle");
    }
  }
  function stopAudioPlayback() { try { els.audio.pause(); els.audio.currentTime = 0; } catch (e) {} }
  function stopSpeaking() { stopAudioPlayback(); if (state.phase === "speaking") setPhase("idle"); }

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
    if (state.keySet === false) { flashHint(t("voiceOffTitle")); return; }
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
        els.micHint.textContent = t("micDenied");
      } else { flashHint(t("micUnavailable")); }
      return;
    }
    if (!holding) return;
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
    } else if (state.phase === "listening") { setPhase("idle"); }
  }
  function onRecordingStop() {
    var dur = Date.now() - holdStart;
    var type = (chunks[0] && chunks[0].type) || "audio/webm";
    var blob = new Blob(chunks, { type: type });
    chunks = [];
    if (dur < 400 || blob.size < 1200) { setPhase("idle"); flashHint(t("holdLonger")); return; }
    transcribeThenAsk(blob);
  }
  async function transcribeThenAsk(blob) {
    if (state.keySet === false) { applyKeyState(); setPhase("idle"); return; }
    state.busy = true;
    setPhase("thinking");
    var ext = /ogg/.test(blob.type) ? "ogg" : /mp4/.test(blob.type) ? "mp4" : /wav/.test(blob.type) ? "wav" : "webm";
    var form = new FormData();
    form.append("audio", blob, "speech." + ext);
    form.append("language", state.langValue);
    var to = withTimeout(25000);
    try {
      var res = await fetch("/api/stt", { method: "POST", body: form, signal: to.signal });
      if (res.status === 503) { to.clear(); state.busy = false; state.keySet = false; applyKeyState(); setPhase("idle"); return; }
      if (!res.ok) throw new Error("HTTP " + res.status);
      var data = await res.json();
      to.clear();
      state.busy = false;
      setPhase("idle");
      var transcript = (data && data.transcript ? String(data.transcript) : "").trim();
      if (!transcript) { flashHint(tv("didntCatch")); return; }
      var lang = (data && data.language) || chatLangOf(state.langValue);
      submitQuestion(transcript, lang); // the REAL transcript → /api/chat
    } catch (e) {
      to.clear();
      state.busy = false;
      setPhase("idle");
      flashHint(tv("networkError"));
    }
  }

  /* ---------- Events ---------- */
  function wireEvents() {
    els.themeToggle.addEventListener("click", toggleTheme);
    els.back.addEventListener("click", goBack);
    els.choiceSample.addEventListener("click", useSamplePolicy);
    els.choiceUpload.addEventListener("click", pickUploadFile);
    els.policyFile.addEventListener("change", function () {
      var f = els.policyFile.files && els.policyFile.files[0];
      els.policyFile.value = ""; // allow re-selecting the same file
      if (f) uploadPolicy(f);
    });
    els.peekBtn.addEventListener("click", openPeek);
    els.peekClose.addEventListener("click", closePeek);
    els.peekDone.addEventListener("click", closePeek);
    els.peekOverlay.addEventListener("click", function (e) { if (e.target === els.peekOverlay) closePeek(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !els.peekOverlay.hidden) closePeek();
    });
    els.clausesToggle.addEventListener("click", function () { toggleClauses(); });
    els.again.addEventListener("click", function () {
      if (state.lastAnswer) speak(state.lastAnswer.text, state.lastAnswer.language);
    });
    els.another.addEventListener("click", function () { go(3); });
    els.stopBtn.addEventListener("click", stopSpeaking);

    // Voice ↔ card sync: hero number counts up + pulses while the answer plays.
    els.audio.addEventListener("play", function () { animateHero(state.activeCard); });
    els.audio.addEventListener("ended", function () { stopHero(state.activeCard); });
    els.audio.addEventListener("pause", function () { stopHero(state.activeCard); });

    // Press-and-hold (mouse, touch, pen)
    els.mic.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      try { els.mic.setPointerCapture(e.pointerId); } catch (x) {}
      beginHold();
    });
    els.mic.addEventListener("pointerup", function (e) { e.preventDefault(); endHold(); });
    els.mic.addEventListener("pointercancel", function () { endHold(); });
    els.mic.addEventListener("lostpointercapture", function () { endHold(); });
    els.mic.addEventListener("contextmenu", function (e) { e.preventDefault(); });

    // Keyboard: hold Space / Enter to talk
    els.mic.addEventListener("keydown", function (e) {
      if ((e.key === " " || e.key === "Enter" || e.code === "Space") && !e.repeat) { e.preventDefault(); beginHold(); }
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
