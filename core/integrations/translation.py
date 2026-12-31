"""Text translation adapter backed by deep-translator."""
from __future__ import annotations

from deep_translator import GoogleTranslator

from core.exceptions import ExternalServiceError


class DeepTranslatorClient:
    """Implements TextTranslator via deep_translator.GoogleTranslator."""

    def translate(self, text: str, *, source: str = 'auto', target: str = 'vi') -> str:
        try:
            translated = GoogleTranslator(source=source, target=target).translate(text)
            return translated or ''
        except Exception as exc:
            raise ExternalServiceError(f'Translation failed: {exc}') from exc
