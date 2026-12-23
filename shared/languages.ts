export interface LanguageInfo {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
  bcp47: string;
  rtl?: boolean;
  ttsVoice: string;
  edgeVoice: string;
  tesseractCode: string;
  providers: {
    gemini: boolean;
    googleFree: boolean;
    deepl: boolean;
    whisper: boolean;
    edgeTts: boolean;
    tesseract: boolean;
  };
}

export const SUPPORTED_LANGUAGES: LanguageInfo[] = [
  { code: 'uz', name: 'Uzbek', nativeName: "O'zbekcha", flag: '🇺🇿', bcp47: 'uz-UZ', ttsVoice: 'Kore', edgeVoice: 'uz-UZ-MadinaNeural', tesseractCode: 'uzb', providers: { gemini: true, googleFree: true, deepl: false, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'en', name: 'English', nativeName: 'English', flag: '🇬🇧', bcp47: 'en-US', ttsVoice: 'Kore', edgeVoice: 'en-US-AriaNeural', tesseractCode: 'eng', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', flag: '🇷🇺', bcp47: 'ru-RU', ttsVoice: 'Charon', edgeVoice: 'ru-RU-SvetlanaNeural', tesseractCode: 'rus', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', flag: '🇹🇷', bcp47: 'tr-TR', ttsVoice: 'Zephyr', edgeVoice: 'tr-TR-EmelNeural', tesseractCode: 'tur', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', flag: '🇸🇦', bcp47: 'ar-SA', rtl: true, ttsVoice: 'Charon', edgeVoice: 'ar-SA-ZariyahNeural', tesseractCode: 'ara', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'de', name: 'German', nativeName: 'Deutsch', flag: '🇩🇪', bcp47: 'de-DE', ttsVoice: 'Fenrir', edgeVoice: 'de-DE-KatjaNeural', tesseractCode: 'deu', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'fr', name: 'French', nativeName: 'Français', flag: '🇫🇷', bcp47: 'fr-FR', ttsVoice: 'Kore', edgeVoice: 'fr-FR-DeniseNeural', tesseractCode: 'fra', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'es', name: 'Spanish', nativeName: 'Español', flag: '🇪🇸', bcp47: 'es-ES', ttsVoice: 'Zephyr', edgeVoice: 'es-ES-ElviraNeural', tesseractCode: 'spa', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', flag: '🇮🇹', bcp47: 'it-IT', ttsVoice: 'Kore', edgeVoice: 'it-IT-ElsaNeural', tesseractCode: 'ita', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', flag: '🇵🇹', bcp47: 'pt-PT', ttsVoice: 'Puck', edgeVoice: 'pt-PT-RaquelNeural', tesseractCode: 'por', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'zh', name: 'Chinese (Simplified)', nativeName: '简体中文', flag: '🇨🇳', bcp47: 'zh-CN', ttsVoice: 'Kore', edgeVoice: 'zh-CN-XiaoxiaoNeural', tesseractCode: 'chi_sim', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', flag: '🇯🇵', bcp47: 'ja-JP', ttsVoice: 'Zephyr', edgeVoice: 'ja-JP-NanamiNeural', tesseractCode: 'jpn', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'ko', name: 'Korean', nativeName: '한국어', flag: '🇰🇷', bcp47: 'ko-KR', ttsVoice: 'Kore', edgeVoice: 'ko-KR-SunHiNeural', tesseractCode: 'kor', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', flag: '🇮🇳', bcp47: 'hi-IN', ttsVoice: 'Kore', edgeVoice: 'hi-IN-SwaraNeural', tesseractCode: 'hin', providers: { gemini: true, googleFree: true, deepl: false, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'fa', name: 'Persian', nativeName: 'فارسی', flag: '🇮🇷', bcp47: 'fa-IR', rtl: true, ttsVoice: 'Charon', edgeVoice: 'fa-IR-DilaraNeural', tesseractCode: 'fas', providers: { gemini: true, googleFree: true, deepl: false, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'uk', name: 'Ukrainian', nativeName: 'Українська', flag: '🇺🇦', bcp47: 'uk-UA', ttsVoice: 'Kore', edgeVoice: 'uk-UA-PolinaNeural', tesseractCode: 'ukr', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'pl', name: 'Polish', nativeName: 'Polski', flag: '🇵🇱', bcp47: 'pl-PL', ttsVoice: 'Zephyr', edgeVoice: 'pl-PL-ZofiaNeural', tesseractCode: 'pol', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands', flag: '🇳🇱', bcp47: 'nl-NL', ttsVoice: 'Fenrir', edgeVoice: 'nl-NL-ColetteNeural', tesseractCode: 'nld', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'sv', name: 'Swedish', nativeName: 'Svenska', flag: '🇸🇪', bcp47: 'sv-SE', ttsVoice: 'Kore', edgeVoice: 'sv-SE-SofieNeural', tesseractCode: 'swe', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'no', name: 'Norwegian', nativeName: 'Norsk', flag: '🇳🇴', bcp47: 'nb-NO', ttsVoice: 'Zephyr', edgeVoice: 'nb-NO-PernilleNeural', tesseractCode: 'nor', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'da', name: 'Danish', nativeName: 'Dansk', flag: '🇩🇰', bcp47: 'da-DK', ttsVoice: 'Kore', edgeVoice: 'da-DK-ChristelNeural', tesseractCode: 'dan', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'fi', name: 'Finnish', nativeName: 'Suomi', flag: '🇫🇮', bcp47: 'fi-FI', ttsVoice: 'Zephyr', edgeVoice: 'fi-FI-NooraNeural', tesseractCode: 'fin', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'el', name: 'Greek', nativeName: 'Ελληνικά', flag: '🇬🇷', bcp47: 'el-GR', ttsVoice: 'Kore', edgeVoice: 'el-GR-AthinaNeural', tesseractCode: 'ell', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'he', name: 'Hebrew', nativeName: 'עברית', flag: '🇮🇱', bcp47: 'he-IL', rtl: true, ttsVoice: 'Charon', edgeVoice: 'he-IL-HilaNeural', tesseractCode: 'heb', providers: { gemini: true, googleFree: true, deepl: false, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', flag: '🇮🇩', bcp47: 'id-ID', ttsVoice: 'Puck', edgeVoice: 'id-ID-GadisNeural', tesseractCode: 'ind', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'ms', name: 'Malay', nativeName: 'Bahasa Melayu', flag: '🇲🇾', bcp47: 'ms-MY', ttsVoice: 'Puck', edgeVoice: 'ms-MY-YasminNeural', tesseractCode: 'msa', providers: { gemini: true, googleFree: true, deepl: false, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'th', name: 'Thai', nativeName: 'ไทย', flag: '🇹🇭', bcp47: 'th-TH', ttsVoice: 'Kore', edgeVoice: 'th-TH-PremwadeeNeural', tesseractCode: 'tha', providers: { gemini: true, googleFree: true, deepl: false, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', flag: '🇻🇳', bcp47: 'vi-VN', ttsVoice: 'Zephyr', edgeVoice: 'vi-VN-HoaiMyNeural', tesseractCode: 'vie', providers: { gemini: true, googleFree: true, deepl: false, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', flag: '🇧🇩', bcp47: 'bn-BD', ttsVoice: 'Kore', edgeVoice: 'bn-BD-NabanitaNeural', tesseractCode: 'ben', providers: { gemini: true, googleFree: true, deepl: false, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', flag: '🇵🇰', bcp47: 'ur-PK', rtl: true, ttsVoice: 'Charon', edgeVoice: 'ur-PK-UzmaNeural', tesseractCode: 'urd', providers: { gemini: true, googleFree: true, deepl: false, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'kk', name: 'Kazakh', nativeName: 'Қазақша', flag: '🇰🇿', bcp47: 'kk-KZ', ttsVoice: 'Kore', edgeVoice: 'kk-KZ-AigulNeural', tesseractCode: 'kaz', providers: { gemini: true, googleFree: true, deepl: false, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'ky', name: 'Kyrgyz', nativeName: 'Кыргызча', flag: '🇰🇬', bcp47: 'ky-KG', ttsVoice: 'Kore', edgeVoice: 'ru-RU-SvetlanaNeural', tesseractCode: 'kir', providers: { gemini: true, googleFree: true, deepl: false, whisper: true, edgeTts: false, tesseract: true } },
  { code: 'az', name: 'Azerbaijani', nativeName: 'Azərbaycan dili', flag: '🇦🇿', bcp47: 'az-AZ', ttsVoice: 'Zephyr', edgeVoice: 'az-AZ-BanuNeural', tesseractCode: 'aze', providers: { gemini: true, googleFree: true, deepl: false, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'ro', name: 'Romanian', nativeName: 'Română', flag: '🇷🇴', bcp47: 'ro-RO', ttsVoice: 'Kore', edgeVoice: 'ro-RO-AlinaNeural', tesseractCode: 'ron', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
  { code: 'cs', name: 'Czech', nativeName: 'Čeština', flag: '🇨🇿', bcp47: 'cs-CZ', ttsVoice: 'Fenrir', edgeVoice: 'cs-CZ-VlastaNeural', tesseractCode: 'ces', providers: { gemini: true, googleFree: true, deepl: true, whisper: true, edgeTts: true, tesseract: true } },
];

export const LANGUAGE_BY_CODE: Record<string, LanguageInfo> = Object.fromEntries(
  SUPPORTED_LANGUAGES.map((l) => [l.code, l])
);

export function getLanguage(code: string | undefined | null): LanguageInfo {
  if (!code) return LANGUAGE_BY_CODE.en;
  const normalized = code.toLowerCase().split('-')[0].split('_')[0];
  return LANGUAGE_BY_CODE[normalized] ?? LANGUAGE_BY_CODE.en;
}

export function findLanguageByQuery(query: string): LanguageInfo[] {
  const q = query.trim().toLowerCase();
  if (!q) return SUPPORTED_LANGUAGES;
  return SUPPORTED_LANGUAGES.filter(
    (l) =>
      l.name.toLowerCase().includes(q) ||
      l.nativeName.toLowerCase().includes(q) ||
      l.code.toLowerCase() === q
  );
}

export function isSupportedLanguageCode(code: string | undefined | null): boolean {
  if (!code) return false;
  const normalized = code.toLowerCase().split('-')[0].split('_')[0];
  return Boolean(LANGUAGE_BY_CODE[normalized]);
}
