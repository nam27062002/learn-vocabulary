"""LLM-based definition translator with Google Translate fallback."""
from __future__ import annotations

import hashlib
import json
import logging
from abc import ABC, abstractmethod
from typing import TYPE_CHECKING

from deep_translator import GoogleTranslator
from django.core.cache import cache

from core.cache import CacheKeys
from core.integrations.llm import get_default_llm_client
from core.integrations.ports import LLMClient, TranslationResult

if TYPE_CHECKING:
    from core.integrations.ports import CambridgeWordData

logger = logging.getLogger(__name__)

TRANSLATION_CACHE_TIMEOUT = 60 * 60 * 24 * 7  # 7 days


class BaseLLMTranslator(ABC):
    """Abstract interface for LLM-based translation."""

    @abstractmethod
    def translate_definition(self, word_data: CambridgeWordData) -> TranslationResult:
        ...


class LiteLLMTranslator(BaseLLMTranslator):
    """Translator using the unified LLMClient with Google Translate fallback."""

    SYSTEM_PROMPT = (
        "You are a Vietnamese language expert. Translate English vocabulary to Vietnamese. "
        "Always respond with valid JSON only, no markdown, no extra text."
    )

    USER_PROMPT_TEMPLATE = (
        "Translate this English word and its definition to Vietnamese.\n\n"
        "Word: {word}\n"
        "Part of speech: {part_of_speech}\n"
        "English definition: {definition_en}\n"
        "Example: {example_en}\n"
        "CEFR Level: {cefr_level}\n\n"
        'Respond in JSON: {{"definition_vi": "...", "short_meaning_vi": "..."}}\n\n'
        "Rules:\n"
        "- definition_vi: natural Vietnamese translation of the definition, include the Vietnamese equivalent word(s)\n"
        "- short_meaning_vi: 1-3 Vietnamese words, the core meaning only\n"
        "- Do NOT transliterate, provide actual Vietnamese meaning"
    )

    def __init__(self, llm_client: LLMClient | None = None):
        self._llm_client = llm_client

    def _build_cache_key(self, word_data: CambridgeWordData) -> str:
        def_hash = hashlib.md5(word_data.definition_en.encode()).hexdigest()[:8]
        return CacheKeys.LLM_TRANSLATION.format(word=word_data.word, def_hash=def_hash)

    def translate_definition(self, word_data: CambridgeWordData) -> TranslationResult:
        cache_key = self._build_cache_key(word_data)
        cached = cache.get(cache_key)
        if cached is not None:
            logger.info("Translation cache hit for '%s'", word_data.word)
            return cached

        result = self._call_llm(word_data)
        if result is None:
            result = self._fallback_google_translate(word_data)

        if result.definition_vi or result.short_meaning_vi:
            cache.set(cache_key, result, timeout=TRANSLATION_CACHE_TIMEOUT)

        return result

    def _call_llm(self, word_data: CambridgeWordData) -> TranslationResult | None:
        user_prompt = self.USER_PROMPT_TEMPLATE.format(
            word=word_data.word,
            part_of_speech=word_data.part_of_speech,
            definition_en=word_data.definition_en,
            example_en=word_data.example_en,
            cefr_level=word_data.cefr_level,
        )

        try:
            client = self._llm_client or get_default_llm_client()
            content = client.chat(
                [
                    {"role": "system", "content": self.SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=0.3,
                max_tokens=200,
            )
            parsed = json.loads(content)
            definition_vi = parsed.get("definition_vi", "")
            short_meaning_vi = parsed.get("short_meaning_vi", "")

            if not definition_vi:
                logger.warning("LLM returned empty definition_vi for '%s'", word_data.word)
                return None

            logger.info("LLM translation success for '%s'", word_data.word)
            return TranslationResult(
                definition_vi=definition_vi,
                short_meaning_vi=short_meaning_vi,
                source="llm",
            )
        except (json.JSONDecodeError, KeyError, AttributeError) as exc:
            logger.warning("LLM response parse error for '%s': %s", word_data.word, exc)
            return None
        except Exception as exc:
            logger.warning("LLM translation failed for '%s': %s", word_data.word, exc)
            return None

    def _fallback_google_translate(self, word_data: CambridgeWordData) -> TranslationResult:
        try:
            translated = GoogleTranslator(source="auto", target="vi").translate(word_data.word)
            logger.info("Google Translate fallback for '%s': %s", word_data.word, translated)
            return TranslationResult(
                definition_vi=translated or "",
                short_meaning_vi=translated or "",
                source="google_translate",
            )
        except Exception as exc:
            logger.error("Google Translate fallback also failed for '%s': %s", word_data.word, exc)
            return TranslationResult(
                definition_vi="",
                short_meaning_vi="",
                source="google_translate",
            )


__all__ = ['BaseLLMTranslator', 'LiteLLMTranslator', 'TranslationResult', 'TRANSLATION_CACHE_TIMEOUT']
