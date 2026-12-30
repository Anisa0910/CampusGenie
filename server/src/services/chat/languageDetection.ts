export type DetectedLanguage = 'en' | 'hi' | 'kn' | 'ur' | 'hinglish' | 'other';

export type ChatLanguageInput = 'auto' | 'en' | 'hi' | 'kn' | 'ur';

// Common conversational Roman-script Hindi/Hinglish tokens (avoiding English collisions like "to", "me", "in", "is", "no", "do", "us", "hi")
const HINGLISH_MARKERS = new Set([
  'samjhao', 'samjha', 'samjhado', 'samajh', 'samjho', 'batao', 'bataye', 'bata',
  'sikhao', 'sikha', 'sikho', 'mujhe', 'mujhko', 'humko', 'hume', 'hamare', 'mera',
  'meri', 'mere', 'tera', 'apna', 'apne', 'apni', 'tumhara', 'aapka', 'aapke',
  'kya', 'kyun', 'kyu', 'kaise', 'kaisa', 'kaisi', 'kahan', 'kaun', 'kitna', 'kitne',
  'kab', 'hai', 'hain', 'tha', 'thi', 'the', 'hota', 'hoti', 'hote', 'hoga', 'hogi',
  'karo', 'karen', 'karna', 'karke', 'kiya', 'chahiye', 'chahte', 'dekh', 'dekho',
  'likho', 'banao', 'padhao', 'padhna', 'nahi', 'nahin', 'mat', 'aur', 'lekin',
  'agar', 'toh', 'kyunki', 'yaar', 'bhai', 'madad', 'sawal', 'jawab', 'baare',
  'pariksha', 'padhai', 'vishay', 'pucho', 'bolo', 'dijiye', 'kariye', 'bhejo',
  'waala', 'wala', 'wali', 'wale', 'iska', 'iski', 'iske', 'uska', 'uski', 'uske',
  'yeh', 'ye', 'woh', 'wo', 'idhar', 'udhar', 'abhi', 'phir', 'fir', 'ekdum',
  'thoda', 'thodi', 'zyada', 'bahut', 'accha', 'acha', 'theek', 'thik', 'shukriya',
  'dhanyawad', 'asani', 'aasan', 'saral', 'bhasha', 'mein', 'se', 'ko', 'ke', 'ki',
]);

// High-confidence standalone Hinglish verbs/pronouns even in a 2-3 word prompt
const STRONG_HINGLISH_MARKERS = new Set([
  'samjhao', 'samjhado', 'samajhna', 'batao', 'bataye', 'sikhao', 'sikhado',
  'mujhe', 'mujhko', 'kya', 'kaise', 'kyun', 'kyu', 'chahiye', 'karo', 'banao',
  'likho', 'padhao', 'nahi', 'nahin', 'dijiye', 'kariye', 'shukriya', 'dhanyawad',
  'mera', 'meri', 'mere', 'hume', 'aapka', 'bhejo', 'madad',
]);

export function detectMessageLanguageHint(text: string): DetectedLanguage {
  const sample = text.trim();
  if (!sample) {
    return 'en';
  }

  // Script-level detection takes highest priority (most reliable)
  if (/[\u0C80-\u0CFF]/.test(sample)) {
    return 'kn'; // Kannada script
  }
  if (/[\u0900-\u097F]/.test(sample)) {
    return 'hi'; // Devanagari script (Hindi / Marathi)
  }
  if (/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(sample)) {
    return 'ur'; // Arabic/Nastaliq script (Urdu)
  }

  // Other common non-Latin scripts (Tamil, Telugu, Malayalam, Bengali, Gujarati, Gurmukhi, Odia, CJK, Cyrillic, etc.)
  if (
    /[\u0980-\u09FF\u0A00-\u0A7F\u0A80-\u0AFF\u0B00-\u0B7F\u0B80-\u0BFF\u0C00-\u0C7F\u0D00-\u0D7F\u0400-\u04FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/.test(
      sample,
    )
  ) {
    return 'other';
  }

  // Latin script: distinguish Roman Hinglish from English
  const words = sample
    .toLowerCase()
    .replace(/[^a-z0-9\s']/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) {
    return 'en';
  }

  let strongHits = 0;
  let generalHits = 0;
  for (const word of words) {
    if (STRONG_HINGLISH_MARKERS.has(word)) {
      strongHits += 1;
      generalHits += 1;
    } else if (HINGLISH_MARKERS.has(word)) {
      generalHits += 1;
    }
  }

  if (strongHits >= 1) {
    return 'hinglish';
  }
  if (generalHits >= 2 && generalHits / words.length >= 0.2) {
    return 'hinglish';
  }

  return 'en';
}

export function buildAutoLanguageInstruction(params: {
  requestedLanguage?: ChatLanguageInput;
  latestMessage?: string;
  isDocumentMode?: boolean;
}): string {
  const { requestedLanguage = 'auto', latestMessage = '', isDocumentMode = false } = params;

  // Preserve backward compatibility if an API caller explicitly passes en/hi/kn/ur
  if (requestedLanguage !== 'auto') {
    const map: Record<Exclude<ChatLanguageInput, 'auto'>, string> = {
      en: 'Respond in clear English, keeping technical terms, course codes, and official titles exact.',
      hi: 'Respond in clear Hindi (Devanagari script), keeping technical terms, course codes, and official titles exact.',
      kn: 'Respond in clear Kannada (Kannada script), keeping technical terms, course codes, and official titles exact.',
      ur: 'Respond in clear Urdu (Urdu/Nastaliq script), keeping technical terms, course codes, and official titles exact.',
    };
    return map[requestedLanguage];
  }

  const hint = detectMessageLanguageHint(latestMessage);
  const hintLine =
    hint === 'hi'
      ? 'Script hint from latest message: Hindi/Devanagari script detected — respond in natural Hindi using Devanagari script (unless the user explicitly asks for another language).'
      : hint === 'kn'
        ? 'Script hint from latest message: Kannada script detected — respond in natural Kannada using Kannada script (unless the user explicitly asks for another language).'
        : hint === 'ur'
          ? 'Script hint from latest message: Urdu script detected — respond in natural Urdu using Urdu script (unless the user explicitly asks for another language).'
          : hint === 'hinglish'
            ? 'Language hint from latest message: Roman Hinglish (Hindi written in English/Latin letters) detected — respond in natural Roman Hinglish using English/Latin letters (do NOT switch to Devanagari script unless requested).'
            : hint === 'other'
              ? 'Script hint from latest message: Non-Latin script detected — detect the exact language and script of the latest message and reply in that same language and script.'
              : 'Language check: Detect the exact language of the latest user message (English, Roman Hinglish, Hindi, Kannada, Urdu, or any other language) and match it directly.';

  const docRule = isDocumentMode
    ? 'DOCUMENT TRANSLATION RULE: Do NOT translate extracted document content automatically unless the user explicitly asks for a translation. Answer the user\'s question in the language of their latest message while quoting original file names, headings, or exact terms accurately.'
    : 'Always follow the language and script of the user\'s LATEST message, switching immediately if the user changes language mid-conversation.';

  return [
    'AUTOMATIC LANGUAGE DETECTION RULE (HIGHEST PRIORITY FOR OUTPUT LANGUAGE):',
    hintLine,
    '- If the user writes in English, reply in English.',
    '- If the user writes in Hinglish (Hindi in English/Latin letters, e.g., "Java OOP concepts samjhao" or "Mujhe SQL queries sikhao"), reply in natural Roman Hinglish using English/Latin letters.',
    '- If the user writes in Hindi (Devanagari script, e.g., "मुझे DBMS समझाओ।"), reply in Hindi using Devanagari script.',
    '- If the user writes in Kannada (e.g., "ನನಗೆ DBMS ವಿವರಿಸಿ."), reply in Kannada using Kannada script.',
    '- If the user writes in Urdu (e.g., "مجھے DBMS سمجھائیں۔"), reply in Urdu using Urdu script.',
    '- If the user writes in any other language supported by the model, reply in that same language and script.',
    '- If the user EXPLICITLY asks to answer in a specific language (e.g., "Explain DBMS in Hindi" or "Answer in Kannada"), ALWAYS honor that explicit request.',
    '- Do NOT force English as the default when the latest message is in another language.',
    '- Keep standard technical terms, programming keywords, code snippets, course codes (e.g., BCA301, Java, SQL, DBMS, OOP), and official titles in their standard form.',
    docRule,
  ].join('\n');
}
