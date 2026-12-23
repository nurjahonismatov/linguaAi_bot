"""Registry of all 35 supported languages and provider compatibility codes."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Language:
    code: str
    name: str
    native_name: str
    flag: str
    google_code: str
    deepl_code: str | None
    whisper_code: str
    edge_voice: str | None
    tesseract_code: str
    ocr_space_code: str | None


SUPPORTED_LANGUAGES: tuple[Language, ...] = (
    Language("uz", "Uzbek", "O'zbekcha", "🇺🇿", "uz", None, "uz", "uz-UZ-MadinaNeural", "uzb", None),
    Language("en", "English", "English", "🇬🇧", "en", "EN", "en", "en-US-AriaNeural", "eng", "eng"),
    Language("ru", "Russian", "Русский", "🇷🇺", "ru", "RU", "ru", "ru-RU-SvetlanaNeural", "rus", "rus"),
    Language("tr", "Turkish", "Türkçe", "🇹🇷", "tr", "TR", "tr", "tr-TR-EmelNeural", "tur", "tur"),
    Language("ar", "Arabic", "العربية", "🇸🇦", "ar", "AR", "ar", "ar-SA-ZariyahNeural", "ara", "ara"),
    Language("de", "German", "Deutsch", "🇩🇪", "de", "DE", "de", "de-DE-KatjaNeural", "deu", "ger"),
    Language("fr", "French", "Français", "🇫🇷", "fr", "FR", "fr", "fr-FR-DeniseNeural", "fra", "fre"),
    Language("es", "Spanish", "Español", "🇪🇸", "es", "ES", "es", "es-ES-ElviraNeural", "spa", "spa"),
    Language("it", "Italian", "Italiano", "🇮🇹", "it", "IT", "it", "it-IT-ElsaNeural", "ita", "ita"),
    Language("pt", "Portuguese", "Português", "🇵🇹", "pt", "PT", "pt", "pt-PT-RaquelNeural", "por", "por"),
    Language("zh", "Chinese (Simplified)", "简体中文", "🇨🇳", "zh-CN", "ZH", "zh", "zh-CN-XiaoxiaoNeural", "chi_sim", "chs"),
    Language("ja", "Japanese", "日本語", "🇯🇵", "ja", "JA", "ja", "ja-JP-NanamiNeural", "jpn", "jpn"),
    Language("ko", "Korean", "한국어", "🇰🇷", "ko", "KO", "ko", "ko-KR-SunHiNeural", "kor", "kor"),
    Language("hi", "Hindi", "हिन्दी", "🇮🇳", "hi", None, "hi", "hi-IN-SwaraNeural", "hin", None),
    Language("fa", "Persian", "فارسی", "🇮🇷", "fa", None, "fa", "fa-IR-DilaraNeural", "fas", None),
    Language("uk", "Ukrainian", "Українська", "🇺🇦", "uk", "UK", "uk", "uk-UA-PolinaNeural", "ukr", None),
    Language("pl", "Polish", "Polski", "🇵🇱", "pl", "PL", "pl", "pl-PL-ZofiaNeural", "pol", "pol"),
    Language("nl", "Dutch", "Nederlands", "🇳🇱", "nl", "NL", "nl", "nl-NL-ColetteNeural", "nld", "dut"),
    Language("sv", "Swedish", "Svenska", "🇸🇪", "sv", "SV", "sv", "sv-SE-SofieNeural", "swe", "swe"),
    Language("no", "Norwegian", "Norsk", "🇳🇴", "no", "NB", "no", "nb-NO-PernilleNeural", "nor", None),
    Language("da", "Danish", "Dansk", "🇩🇰", "da", "DA", "da", "da-DK-ChristelNeural", "dan", "dan"),
    Language("fi", "Finnish", "Suomi", "🇫🇮", "fi", "FI", "fi", "fi-FI-NooraNeural", "fin", "fin"),
    Language("el", "Greek", "Ελληνικά", "🇬🇷", "el", "EL", "el", "el-GR-AthinaNeural", "ell", "gre"),
    Language("he", "Hebrew", "עברית", "🇮🇱", "iw", None, "he", "he-IL-HilaNeural", "heb", None),
    Language("id", "Indonesian", "Bahasa Indonesia", "🇮🇩", "id", "ID", "id", "id-ID-GadisNeural", "ind", None),
    Language("ms", "Malay", "Bahasa Melayu", "🇲🇾", "ms", None, "ms", "ms-MY-YasminNeural", "msa", None),
    Language("th", "Thai", "ไทย", "🇹🇭", "th", None, "th", "th-TH-PremwadeeNeural", "tha", None),
    Language("vi", "Vietnamese", "Tiếng Việt", "🇻🇳", "vi", None, "vi", "vi-VN-HoaiMyNeural", "vie", None),
    Language("bn", "Bengali", "বাংলা", "🇧🇩", "bn", None, "bn", "bn-BD-NabanitaNeural", "ben", None),
    Language("ur", "Urdu", "اردو", "🇵🇰", "ur", None, "ur", "ur-PK-UzmaNeural", "urd", None),
    Language("kk", "Kazakh", "Қазақша", "🇰🇿", "kk", None, "kk", "kk-KZ-AigulNeural", "kaz", None),
    Language("ky", "Kyrgyz", "Кыргызча", "🇰🇬", "ky", None, "ky", None, "kir", None),
    Language("az", "Azerbaijani", "Azərbaycan dili", "🇦🇿", "az", None, "az", "az-AZ-BanuNeural", "aze", None),
    Language("ro", "Romanian", "Română", "🇷🇴", "ro", "RO", "ro", "ro-RO-AlinaNeural", "ron", None),
    Language("cs", "Czech", "Čeština", "🇨🇿", "cs", "CS", "cs", "cs-CZ-VlastaNeural", "ces", "cze"),
)

LANGUAGE_MAP: dict[str, Language] = {lang.code: lang for lang in SUPPORTED_LANGUAGES}


def normalize_lang_code(code: str | None) -> str:
    if not code:
        return "en"
    raw = code.strip().lower().replace("_", "-")
    primary = raw.split("-")[0]
    aliases = {"iw": "he", "nb": "no", "nn": "no", "zh": "zh", "uzb": "uz", "rus": "ru", "eng": "en", "tur": "tr"}
    mapped = aliases.get(primary, primary)
    return mapped if mapped in LANGUAGE_MAP else "en"


def get_language(code: str | None) -> Language:
    return LANGUAGE_MAP.get(normalize_lang_code(code), LANGUAGE_MAP["en"])


def search_languages(query: str) -> list[Language]:
    q = query.strip().lower()
    if not q:
        return list(SUPPORTED_LANGUAGES)
    return [
        lang
        for lang in SUPPORTED_LANGUAGES
        if q in lang.name.lower() or q in lang.native_name.lower() or q == lang.code
    ]


def is_supported_code(code: str | None) -> bool:
    if not code:
        return False
    return code.strip().lower().split("-")[0] in LANGUAGE_MAP
