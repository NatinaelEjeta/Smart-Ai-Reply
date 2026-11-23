// Wizard guide text catalog — the ONLY place guide copy lives (change request:
// "All guide text via the i18n language config (en, om, am)").
//
// ⚠️ TRANSLATION STATUS: the `om` (Afaan Oromoo) and `am` (Amharic) catalogs are
// machine-drafted and are flagged `needsReview: true` — they REQUIRE review by
// native speakers before production use. English (`en`) is the source of truth.
//
// UI chrome outside the wizard stays English (approved answer #6); the wizard
// is the first localized surface. The chosen guide language is persisted
// server-side per user via UserPreference.uiLanguage.
//
// Interpolation: strings use {placeholder} tokens, resolved by
// formatWizardMessage(). Button labels inside Google AI Studio ("Get API key",
// "Create API key", "Copy") stay English in every language on purpose — they
// must match the literal on-screen labels the user will click.

export type WizardLanguage = "en" | "om" | "am";

export interface WizardLanguageMeta {
  code: WizardLanguage;
  label: string;
  /** om/am are machine-drafted — require native-speaker review. */
  needsReview: boolean;
}

export const WIZARD_LANGUAGES: WizardLanguageMeta[] = [
  { code: "en", label: "English", needsReview: false },
  { code: "om", label: "Afaan Oromoo", needsReview: true },
  { code: "am", label: "አማርኛ (Amharic)", needsReview: true },
];

export const WIZARD_LANGUAGE_CODES = WIZARD_LANGUAGES.map((l) => l.code);

export function formatWizardMessage(
  template: string,
  vars: Record<string, string>
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => vars[key] ?? match);
}

export interface WizardMessages {
  title: string;
  subtitle: string;
  guideLanguageLabel: string;
  needsReviewBadge: string;
  status: {
    notConnected: string;
    connected: string;
    keyEnding: string; // {last4}
    validated: string; // {date}
    remove: string;
    removing: string;
    removeConfirmTitle: string;
    removeConfirmBody: string;
    removeConfirmAction: string;
    removeConfirmCancel: string;
    reviewNote: string;
  };
  progress: {
    label: string;
    done: string;
    current: string;
    notStarted: string;
    reopenHint: string;
    announceDone: string; // {n}, {title}
  };
  step1: {
    title: string;
    description: string;
    open: string;
    newTab: string;
    confirm: string;
  };
  step2: {
    title: string;
    description: string;
    ariaLabel: string;
    stage1Caption: string;
    stage2Caption: string;
    stage3Caption: string;
    copied: string;
    confirm: string;
  };
  step3: {
    title: string;
    description: string;
    label: string;
    placeholder: string;
    show: string;
    hide: string;
    hintOk: string;
    hintEmpty: string;
    hintBad: string;
    hintOnly: string;
    arrowAria: string;
    confirm: string;
    confirmNeedKey: string;
  };
  step4: {
    title: string;
    description: string;
    consentHeading: string;
    consentText: string;
    consentCheckbox: string;
    save: string;
    saving: string;
    needConsent: string;
    needKey: string;
    successTitle: string;
    successBody: string; // {last4}
  };
  errors: Record<
    | "BYOK_KEY_INVALID"
    | "BYOK_KEY_QUOTA"
    | "BYOK_NETWORK"
    | "BYOK_PROVIDER_ERROR"
    | "BYOK_INVALID_FORMAT"
    | "BYOK_CONSENT_REQUIRED"
    | "BYOK_STEPS_INCOMPLETE"
    | "BYOK_STEP4_NOT_COMPLETABLE"
    | "BYOK_NOT_CONFIGURED"
    | "UNKNOWN",
    string
  >;
  help: {
    title: string;
    items: string[];
  };
}

const en: WizardMessages = {
  title: "AI Provider — connect your own Gemini key",
  subtitle:
    "Bring your own key (BYOK). Your key is stored encrypted and is never shown again after saving — only its last 4 characters.",
  guideLanguageLabel: "Guide language",
  needsReviewBadge: "Translation needs native-speaker review",
  status: {
    notConnected: "No key connected",
    connected: "Connected",
    keyEnding: "Key ending {last4}",
    validated: "Verified with Google {date}",
    remove: "Remove key",
    removing: "Removing…",
    removeConfirmTitle: "Remove your saved key?",
    removeConfirmBody:
      "ReplyMate deletes the stored key. Your Google key stays valid in AI Studio until you revoke it there. You can re-add a key any time.",
    removeConfirmAction: "Remove key",
    removeConfirmCancel: "Cancel",
    reviewNote: "You can review any completed step below.",
  },
  progress: {
    label: "Setup progress",
    done: "Done",
    current: "Current step",
    notStarted: "Not started",
    reopenHint: "Completed — click to review",
    announceDone: "Step {n} complete: {title}",
  },
  step1: {
    title: "Open Google AI Studio",
    description:
      "Google AI Studio is where Google issues Gemini API keys. We open it in a new tab so you stay signed in here. Sign in with the Google account the key should belong to.",
    open: "Open Google AI Studio",
    newTab: "Opens in a new tab",
    confirm: "I'm signed in and ready",
  },
  step2: {
    title: "Create and copy your key",
    description:
      "Three clicks inside Google AI Studio — the moving arrow highlights each one. Watch it, then follow along in your tab.",
    ariaLabel:
      "Animated guide of Google AI Studio: click Get API key, then Create API key, then Copy.",
    stage1Caption: "Click “Get API key” in the left sidebar.",
    stage2Caption: "Click “Create API key” in the dialog that opens.",
    stage3Caption: "Click “Copy” next to your new key.",
    copied: "Copied!",
    confirm: "I copied my key",
  },
  step3: {
    title: "Paste your key",
    description:
      "Paste the key you copied from Google AI Studio. It starts with “AIza” and stays hidden while you type.",
    label: "Your Gemini API key",
    placeholder: "Paste your key (starts with AIza)",
    show: "Show key",
    hide: "Hide key",
    hintOk: "Looks like a Google API key (format hint only)",
    hintEmpty: "Google API keys start with “AIza”.",
    hintBad: "Google API keys start with “AIza” — this one doesn't match that format.",
    hintOnly: "This is only a format hint. The real check happens when you save.",
    arrowAria: "Arrow pointing at the key input",
    confirm: "I've pasted my key",
    confirmNeedKey: "Paste your key first",
  },
  step4: {
    title: "Agree and test",
    description:
      "We verify your key with one minimal test request to Google (a models list call — no message content, effectively free). On success the key is encrypted and stored.",
    consentHeading: "Before we save your key",
    consentText:
      "You are connecting your own Google Gemini API key (BYOK). ReplyMate stores it encrypted (AES-256-GCM) and never displays or logs it — only the last 4 characters are ever shown. Requests made with your key follow Google's terms and count against your own Google account's quota and billing. You can revoke the key at any time in Google AI Studio; removing it here does not delete it at Google. When you use AI features, the message content you choose to process will be sent to Google's Generative Language API using your key.",
    consentCheckbox: "I agree to the BYOK terms above",
    save: "Save and test key",
    saving: "Testing key…",
    needConsent: "Tick the consent checkbox to continue.",
    needKey: "Paste your key in step 3 first.",
    successTitle: "Key verified and saved",
    successBody: "Key ending {last4} is ready to use. AI features will now use your key.",
  },
  errors: {
    BYOK_KEY_INVALID:
      "Google rejected this key (invalid, disabled, or restricted). Double-check you copied the whole key.",
    BYOK_KEY_QUOTA:
      "Your Google project is out of quota for this key. Check quotas/billing in Google AI Studio, then try again.",
    BYOK_NETWORK: "Could not reach Google to test the key. Check your connection and try again.",
    BYOK_PROVIDER_ERROR: "Google had a temporary problem (server error). Please try again.",
    BYOK_INVALID_FORMAT: "This doesn't look like a Gemini API key — keys start with “AIza”.",
    BYOK_CONSENT_REQUIRED: "Please tick the consent checkbox to continue.",
    BYOK_STEPS_INCOMPLETE: "Complete the earlier steps first.",
    BYOK_STEP4_NOT_COMPLETABLE: "Step 4 completes only after the key test succeeds.",
    BYOK_NOT_CONFIGURED: "No key is stored yet.",
    UNKNOWN: "Something went wrong. Please try again.",
  },
  help: {
    title: "Having trouble?",
    items: [
      "The button didn't open a new tab? Your browser may block pop-ups — allow them for this page and try again.",
      "No “Get API key” button in AI Studio? Make sure you completed step 1 (signed in) first.",
      "Key rejected on save? Copy it again from AI Studio — extra spaces or a missing character are the most common causes.",
      "“Quota exceeded”? Free-tier keys have daily limits per Google project. Wait for the reset or enable billing.",
      "Your key is safe: ReplyMate stores it encrypted and only ever shows the last 4 characters.",
    ],
  },
};

// ⚠️ NEEDS NATIVE-SPEAKER REVIEW — machine-drafted Afaan Oromoo.
const om: WizardMessages = {
  title: "Ginii AI — ginii Gemini qofaa kee walitti qabi",
  subtitle:
    "Ginii qofaa kee fidi (BYOK). Ginii kee Encrypt guddinaan (AES-256-GCM) olkaa'ama; erga olkaa'e booda hin mulchatu — xumura isaa qofa 4 qofatu mul'ata.",
  guideLanguageLabel: "Afaan qajeelfamaa",
  needsReviewBadge: "Hiikkaa qaama-namaan sakatta'iinsa barbaada",
  status: {
    notConnected: "Ginii hin walitti qabamne",
    connected: "Walitti qabameera",
    keyEnding: "Ginii xumura {last4} qabu",
    validated: "Waliin Google mirkanaa'e {date}",
    remove: "Ginii haqi",
    removing: "Hakkachaa jira…",
    removeConfirmTitle: "Ginii olkaa'ame haachuu barbaaddaa?",
    removeConfirmBody:
      "ReplyMate ginii olkaa'e ni balleessa. Ginii kee keessatti AI Studio'n akka dhaabbatu yoo feetu sana haachuu dandeessa. Yeroo kamiiyyuu ginii haaraa dabaluu dandeessa.",
    removeConfirmAction: "Ginii haqi",
    removeConfirmCancel: "Dhiisi",
    reviewNote: "Tarkaanfii xumuraa kamiyyuu jalatti daawwachuu dandeessa.",
  },
  progress: {
    label: "Kallattiin qopheessaa",
    done: "Xumureera",
    current: "Tarkaanfi ammaa",
    notStarted: "Hin jalbeeffame",
    reopenHint: "Xumureera — daawwachuuf tuqi",
    announceDone: "Tarkaanfi {n} xumureera: {title}",
  },
  step1: {
    title: "Google AI Studio banaa",
    description:
      "Google AI Studio iddo Google'n ginii Gemini kennuudha. Kun tab haaraa keessatti bana — asatti seenuun kee akka dhaabbatu. Akkaawuntii Google ginii isin qabadhu'n seenuu.",
    open: "Google AI Studio banaa",
    newTab: "Tab haaraa keessatti bana",
    confirm: "Seeneeraa; qopheeffadheera",
  },
  step2: {
    title: "Ginii kee uumiifi kopi godhi",
    description:
      "Google AI Studio keessatti tuqtaa sadi — fardiin sochaa tokko tokko ibsa. Ilaalaa; tab keessanitti hordofaa.",
    ariaLabel:
      "Kallattiin Google AI Studio: Get API key tuqi, ergasii Create API key, ergasii Copy tuqi.",
    stage1Caption: "Bitaa sidebar irratti “Get API key” tuqi.",
    stage2Caption: "Gaaffii baname keessatti “Create API key” tuqi.",
    stage3Caption: "Cinaa ginii haaraa keessan “Copy” tuqi.",
    copied: "Kopiidheera!",
    confirm: "Ginii kopi godheeraa",
  },
  step3: {
    title: "Ginii kee maxxansi",
    description:
      "Ginii AI Studio irraa kopi godhe asitti maxxansi. “AIza”n jalqaba; yoo barreessutti dhokataa ta'a.",
    label: "Ginii Gemini API kee",
    placeholder: "Ginii kee asitti maxxansi (AIza'n jalqaba)",
    show: "Agarsiisi",
    hide: "Dhoksi",
    hintOk: "Akka ginii Google API ti fakkaata (madeek kallattii qofa)",
    hintEmpty: "Ginii Google API “AIza”n jalqaba.",
    hintBad: "Ginii Google API “AIza”n jalqaba — kun garuu akka sana hin fakkaanne.",
    hintOnly: "Kun madeek kallattii qofa. Dhugaa battalumatti yoo olkaa'utti ta'a.",
    arrowAria: "Fardii gara galmee giniitti aga",
    confirm: "Maxxansaadheeraa",
    confirmNeedKey: "Dursa ginii kee maxxansi",
  },
  step4: {
    title: "Walii galiifi qormaai",
    description:
      "Ginii kee Google waliin qormaata xiqqoo tokkon mirkaneeffanna (tarreessa moodeelii — yaada kee hin ergamu, baay'isaa hin qabaatu). Milko'e booda ginii Encrypt guddinaan olkaa'ama.",
    consentHeading: "Ginii kee olkaa'uu dura",
    consentText:
      "Ginii Gemini API qofaa kee walitti maksaa jirta (BYOK). ReplyMate Encrypt guddinaan (AES-256-GCM) olkaa'a; hin mulchuu, hin logis — xumura isaa qofa 4 qofatu mul'ata. Giniin kenu Google'n simannaa fi kaardii qofaa keetti herregama. Yeroo kamiiyyuu AI Studio'n biraa haachuu dandeessa; asatti haachun Google'n balleesisaa miti. AI fayyadamtu, yaada kee Google'n Generative Language API'tt giniin kee ergama.",
    consentCheckbox: "Jecha BYOK armaan gadii irratti walii gala",
    save: "Olkaa'iifi qormaai",
    saving: "Qormaachaa jira…",
    needConsent: "Itti fufuuf sanduuqa walii galaa irratti tuqi.",
    needKey: "Dursa tarkaanfi 3 keessatti ginii kee maxxansi.",
    successTitle: "Ginii mirkanaa'ee olkaa'ameera",
    successBody: "Ginii xumura {last4} qabu fayyadhaa jira. Amma AI'n giniin kee fayyadama.",
  },
  errors: {
    BYOK_KEY_INVALID:
      "Google ginii kana didde (dogogora, dhorkame, yoo ta'e yeroo ta'e). Ginii guutummaatti isaa irra deebi'ii kopi godhi.",
    BYOK_KEY_QUOTA:
      "Google project kee ginii kanaaf quota dhuma. AI Studio'n quota/billing ilaali, ergasii yaali.",
    BYOK_NETWORK: "Google'eetti qormaata geessuu hin dandeenye. Walitti qabama kee ilaali, ergasii yaali.",
    BYOK_PROVIDER_ERROR: "Google'n rakkoo yeroo gabaabaa qaba (server dogogora). Maaloo irra deebi'ii yaali.",
    BYOK_INVALID_FORMAT: "Kun akka ginii Gemini ti hin fakkaanne — ginii “AIza”n jalqaba.",
    BYOK_CONSENT_REQUIRED: "Itti fufuuf maaloo sanduuqa walii galaa tuqi.",
    BYOK_STEPS_INCOMPLETE: "Dursa tarkaanfii duraa xumuri.",
    BYOK_STEP4_NOT_COMPLETABLE: "Tarkaanfi 4 qormaata ginii milko'e booda xumurama.",
    BYOK_NOT_CONFIGURED: "Ginii hin olkaa'amanne.",
    UNKNOWN: "Wanti dogogore. Maaloo irra deebi'ii yaali.",
  },
  help: {
    title: "Rakkoo qabdaa?",
    items: [
      "Qaama tab haaraa hin banne? Browser kee pop-ups dhiyessuu danda'a — irratti hayyami, ergasii irra deebi'ii yaali.",
      "AI Studio keessatti “Get API key” hin mulchatu? Dursa tarkaanfi 1 (seenuu) xumuraa.",
      "Ginii yoo olkaa'utti diddame? AI Studio irraa irra deebi'ii kopi godhi — iddoo duwwaa ykn qubee dhabeen sababa guddaa dha.",
      "“Quota exceeded”? Ginii bilchinaa daandii Google qofaatti daangaa guyyaa qaba. Eegi ykn billing fayyadami.",
      "Ginii kee nageenya qaba: ReplyMate Encrypt guddinaan olkaa'a; yeroo hunda xumura isaa qofa 4 agarsiisa.",
    ],
  },
};

// ⚠️ NEEDS NATIVE-SPEAKER REVIEW — machine-drafted Amharic.
const am: WizardMessages = {
  title: "AI አቅራቢ — የራስዎን Gemini ቁልፍ ያገናኙ",
  subtitle:
    "የራስዎን ቁልፍ ያመጡ (BYOK)። ቁልፍዎ በመመሳሳይ ተመስጥሮ (AES-256-GCM) ይቀመጣል፤ ከተቀመጠ በኋላ ዳግም አይታይም — የመጨረሻው 4 ቁምፊዎች ብቻ ይታያሉ።",
  guideLanguageLabel: "የመመሪያ ቋንቋ",
  needsReviewBadge: "ትርጉሙ በተማሪ ቋንቋ ተማሪ ሊጠና ይገባል",
  status: {
    notConnected: "ቁልፍ አልተገናኘም",
    connected: "ተገናኝቷል",
    keyEnding: "በ{last4} የሚጨርስ ቁልፍ",
    validated: "ከGoogle ጋር ተረጋግጧል {date}",
    remove: "ቁልፍ አስወግድ",
    removing: "በማስወገድ ላይ…",
    removeConfirmTitle: "የተቀመጠውን ቁልፍ ማስወገድ ይፈልጋሉ?",
    removeConfirmBody:
      "ReplyMate የተቀመጠውን ቁልፍ ይሰርዛል። ቁልፍዎ በAI Studio ውስጥ እስከሚሰርዙት ድረስ ተግባራዊ ይቆያል። በፍላጎትዎ መሰረት በኋላ እንደገና ማከል ይችላሉ።",
    removeConfirmAction: "ቁልፍ አስወግድ",
    removeConfirmCancel: "ተው",
    reviewNote: "የተጠናቀቁ ደረጃዎችን ከታች መመልከት ይችላሉ።",
  },
  progress: {
    label: "የማዘጋጃ ሂደት",
    done: "ተጠናቋል",
    current: "አሁን ያለው ደረጃ",
    notStarted: "አልተጀመረም",
    reopenHint: "ተጠናቋል — ለመመልከት ይንኩ",
    announceDone: "ደረጃ {n} ተጠናቋል: {title}",
  },
  step1: {
    title: "Google AI Studio ይክፈቱ",
    description:
      "Google AI Studio ጉግል Gemini API ቁልፎችን የሚሰጥበት ቦታ ነው። በአዲስ ትር ይከፈታል — እዚህ መግቢዎ እንዲቆይ። ቁልፉ የሚሆንበት የጉግል መለያ ጋር ይግቡ።",
    open: "Google AI Studio ይክፈቱ",
    newTab: "በአዲስ ትር ይከፈታል",
    confirm: "ገብቼ ተዘጋጅቻለሁ",
  },
  step2: {
    title: "ቁልፍዎን ይፍጠሩና ይቅዱ",
    description:
      "በGoogle AI Studio ውስጥ ሶስት ጠቅታዎች — ተንሸራታች አሮው እያንዳንዱን ያሳያል። ይመልከቱ፣ በትርዎ ውስጥ ይከተሉ።",
    ariaLabel:
      "የGoogle AI Studio የአኒሜሽን መመሪያ፦ Get API key ይንኩ፣ ከዚያ Create API key፣ ከዚያ Copy ይንኩ።",
    stage1Caption: "በግራ በኩል ያለውን “Get API key” ይንኩ።",
    stage2Caption: "የተከፈተው ውይይት ውስጥ “Create API key” ይንኩ።",
    stage3Caption: "ከአዲሱ ቁልፍ ጎን “Copy” ይንኩ።",
    copied: "ተቀድቷል!",
    confirm: "ቁልፉን ቀድዬ አለሁ",
  },
  step3: {
    title: "ቁልፍዎን ይለጥፉ",
    description:
      "ከAI Studio የቀዱትን ቁልፍ እዚህ ይለጥፉ። በ“AIza” ይጀምራል፤ ሲጽፉ የተደበቀ ይቆያል።",
    label: "የGemini API ቁልፍዎ",
    placeholder: "ቁልፍዎን ይለጥፉ (በAIza ይጀምራል)",
    show: "አሳይ",
    hide: "ደብቅ",
    hintOk: "እንደ Google API ቁልፍ ይመስላል (የቅርጸት ፍንጭ ብቻ)",
    hintEmpty: "የGoogle API ቁልፎች በ“AIza” ይጀምራሉ።",
    hintBad: "የGoogle API ቁልፎች በ“AIza” ይጀምራሉ — ይሄ ግን እንደዚያ አይመስልም።",
    hintOnly: "ይሄ የቅርጸት ፍንጭ ብቻ ነው። እውነተኛው ፍተሻ ሲያስቀምጡ ይኖራል።",
    arrowAria: "ወደ ቁልፍ ማስገቢያው የሚመለከት አሮው",
    confirm: "አስገብቼ አለሁ",
    confirmNeedKey: "መጀመሪያ ቁልፍዎን ይለጥፉ",
  },
  step4: {
    title: "ይስማሙና ይሞክሩ",
    description:
      "ቁልፍዎን በአንድ አጭር የፈተና ጥያቄ ከጉግል ጋር እናረጋግጣለን (የmodels ዝርዝር ጥያቄ — የመልእክት ይዘት አይላክም፣ በተጨማሪም ውድ አይደለም)። ከሳካ በኋላ ቁልፉ ተመስጥሮ ይቀመጣል።",
    consentHeading: "ቁልፍዎን ከማስቀመጥ በፊት",
    consentText:
      "የራስዎን Google Gemini API ቁልፍ እያገናኙ ነው (BYOK)። ReplyMate ተመስጥሮ (AES-256-GCM) ያከማሻል፤ አያሳየም አይጽፍም — የመጨረሻው 4 ቁምፊዎች ብቻ ይታያሉ። በቁልፍዎ የሚሰሩ ጥያቄዎች የጉግል ውሎች ይከተላሉ እና በራስዎ የጉግል መለያ ክፍያ/መጠን ይቆጠራሉ። ቁልፉን በመቼም ሰዓት በGoogle AI Studio ማስወገድ ይችላሉ፤ እዚህ ማስወገድ በጉግል ጎን አይሰርዝም። AI ተግባራትን ሲጠቀሙ፣ ማቀነባበር የሚመርጡት የመልእክት ይዘት በቁልፍዎ ወደ Google Generative Language API ይላካል።",
    consentCheckbox: "ከላይ ባለው የBYOK ውል ላይ እስማማለሁ",
    save: "አስቀምጠው ይሞክሩ",
    saving: "በመፈተሽ ላይ…",
    needConsent: "ለመቀጠል የስምምነት ሳጥኑን ይንኩ።",
    needKey: "መጀመሪያ በደረጃ 3 ቁልፍዎን ይለጥፉ።",
    successTitle: "ቁልፉ ተረጋግጦ ተቀምጧል",
    successBody: "በ{last4} የሚጨርስ ቁልፍ ለአገልግሎት ዝግጁ ነው። AI ተግባራት አሁን ቁልፍዎን ይጠቀማሉ።",
  },
  errors: {
    BYOK_KEY_INVALID:
      "ጉግል ይህን ቁልፍ አልተቀበለም (ስህተት፣ የታገደ ወይም የተገደበ)። ሙሉ ቁልፉን እንደገና ቀድተው ያረጋግጡ።",
    BYOK_KEY_QUOTA:
      "የጉግል ፕሮጀክትዎ ለዚህ ቁልፍ መጠን (quota) አልቋል። በAI Studio ውስጥ quota/billing ይመልከቱ፣ ከዚያ እንደገና ይሞክሩ።",
    BYOK_NETWORK: "ለፈተናው ወደ ጉግል ማድረስ አልተቻለም። ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።",
    BYOK_PROVIDER_ERROR: "ጉግል ጊዜያዊ ችግር አጋጥሞታል (የሰርቨር ስህተት)። እባክዎ እንደገና ይሞክሩ።",
    BYOK_INVALID_FORMAT: "ይሄ እንደ Gemini API ቁልፍ አይመስልም — ቁልፎች በ“AIza” ይጀምራሉ።",
    BYOK_CONSENT_REQUIRED: "ለመቀጠል እባክዎ የስምምነት ሳጥኑን ይንኩ።",
    BYOK_STEPS_INCOMPLETE: "መጀመሪያ ቀደሙት ደረጃዎችን ይጠናቁ።",
    BYOK_STEP4_NOT_COMPLETABLE: "ደረጃ 4 የቁልፍ ፈተናው ከሳካ በኋላ ብቻ ይጠናቃል።",
    BYOK_NOT_CONFIGURED: "እስካሁን ቁልፍ አልተቀመጠም።",
    UNKNOWN: "የሆነ ስህተት ተከስቷል። እባክዎ እንደገና ይሞክሩ።",
  },
  help: {
    title: "ችግር አለ?",
    items: [
      "አዝራሩ አዲስ ትር አልከፈተም? ብራውዘርዎ pop-ups ሊዝጋ ይችላል — ለዚህ ገጽ ፍቀዱት እና እንደገና ይሞክሩ።",
      "በAI Studio ውስጥ “Get API key” የለም? መጀመሪያ ደረጃ 1 (መግቢያ) መጠናቀቁን ያረጋግጡ።",
      "ቁልፉ ሲቀመጥ ተቀብሏል? ከAI Studio እንደገና ይቅዱት — ተጨማሪ ክፍተቶች ወይም የጎደለ ቁምፊ ዋና ምክንያቶች ናቸው።",
      "“Quota exceeded”? የነጻ ደረጃ ቁልፎች በጉግል ፕሮጀክት የዕለት ገደብ አላቸው። ለማደስ ይጠብቁ ወይም billing ይክፈቱ።",
      "ቁልፍዎ ደህንነቱ ተጠብቋል፦ ReplyMate ተመስጥሮ ያከማሻል እና ሁልጊዜ የመጨረሻውን 4 ቁምፊዎች ብቻ ያሳያል።",
    ],
  },
};

export const WIZARD_MESSAGES: Record<WizardLanguage, WizardMessages> = { en, om, am };

export function getWizardMessages(language: WizardLanguage): WizardMessages {
  return WIZARD_MESSAGES[language] ?? WIZARD_MESSAGES.en;
}
