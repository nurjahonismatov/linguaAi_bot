"""Automatic source language detection using langdetect with Unicode script heuristics."""

from __future__ import annotations

from dataclasses import dataclass

from services.languages import LANGUAGE_MAP, normalize_lang_code

try:
    from langdetect import DetectorFactory, detect_langs

    DetectorFactory.seed = 42
    _HAS_LANGDETECT = True
except ImportError:
    _HAS_LANGDETECT = False


@dataclass(frozen=True)
class DetectionResult:
    lang_code: str
    confidence: float
    is_uncertain: bool


def _script_hint(text: str) -> str | None:
    """Fast Unicode range check for unambiguous scripts."""
    for ch in text:
        cp = ord(ch)
        if 0x3040 <= cp <= 0x30FF:
            return "ja"
        if 0xAC00 <= cp <= 0xD7AF:
            return "ko"
        if 0x4E00 <= cp <= 0x9FFF:
            return "zh"
        if 0x0590 <= cp <= 0x05FF:
            return "he"
        if 0x0370 <= cp <= 0x03FF:
            return "el"
        if 0x0E00 <= cp <= 0x0E7F:
            return "th"
        if 0x0900 <= cp <= 0x097F:
            return "hi"
        if 0x0980 <= cp <= 0x09FF:
            return "bn"
    return None


def detect_language(text: str) -> DetectionResult:
    cleaned = text.strip()
    if not cleaned:
        return DetectionResult("en", 0.0, True)

    hint = _script_hint(cleaned)
    if hint:
        return DetectionResult(hint, 0.96, False)

    if _HAS_LANGDETECT:
        try:
            candidates = detect_langs(cleaned)
            if candidates:
                top = candidates[0]
                code = normalize_lang_code(top.lang)
                if code in LANGUAGE_MAP:
                    conf = round(float(top.prob), 3)
                    return DetectionResult(code, conf, conf < 0.72)
        except Exception:
            pass

    return DetectionResult("en", 0.4, True)
