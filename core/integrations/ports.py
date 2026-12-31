"""Protocols (ports) and shared value objects for external integrations."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Protocol


@dataclass
class AudioOption:
    """Data structure for audio pronunciation options."""

    url: str
    label: str
    selector_source: str
    is_valid: bool
    error_message: str | None = None


@dataclass
class CambridgeWordData:
    """Complete word data scraped from Cambridge Dictionary in a single request."""

    word: str
    phonetic_uk: str = ""
    phonetic_us: str = ""
    audio_uk: str = ""
    audio_us: str = ""
    definition_en: str = ""
    part_of_speech: str = ""
    cefr_level: str = ""
    example_en: str = ""
    source: str = "cambridge"


@dataclass
class TranslationResult:
    """Result of translating a word's definition to Vietnamese."""

    definition_vi: str
    short_meaning_vi: str
    source: str


class LLMClient(Protocol):
    """Port for chat-completion LLM providers."""

    def chat(
        self,
        messages: list[dict[str, str]],
        *,
        temperature: float = 0.3,
        max_tokens: int = 500,
    ) -> str: ...


class Translator(Protocol):
    """Port for translating definitions and free text."""

    def translate_definition(self, word_data: CambridgeWordData) -> TranslationResult: ...


class TextTranslator(Protocol):
    """Port for translating arbitrary text."""

    def translate(self, text: str, *, source: str = 'auto', target: str = 'vi') -> str: ...


class AudioProvider(Protocol):
    """Port for pronunciation audio lookup."""

    def fetch_audio_url(self, word: str) -> str | None: ...
    def fetch_multiple_audio_sources(self, word: str) -> list[AudioOption]: ...


class DictionaryProvider(Protocol):
    """Port for word definition lookup."""

    def fetch_word_data(self, word: str) -> CambridgeWordData | None: ...


class FallbackDictionaryProvider(Protocol):
    """Port for secondary dictionary API lookup."""

    def fetch_word(self, word: str) -> dict[str, Any] | None: ...


class WordSuggester(Protocol):
    """Port for autocomplete word suggestions."""

    def suggest(self, query: str) -> list[str]: ...


class ImageGenerator(Protocol):
    """Port for generating illustrative flashcard images."""

    def generate(self, word: str, definition: str = '') -> dict[str, Any] | None: ...


class TranscriptProvider(Protocol):
    """Port for fetching video subtitles and metadata."""

    def fetch_subtitles(self, video_id: str) -> tuple[list[dict[str, Any]], str]: ...
    def fetch_metadata(self, video_id: str) -> tuple[str, str, str]: ...
