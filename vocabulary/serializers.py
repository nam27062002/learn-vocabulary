"""Request parsers and JSON response serializers for vocabulary views."""
from __future__ import annotations

from typing import Any

from vocabulary.models import Flashcard


def parse_int_list(raw_values: list[Any]) -> list[int]:
    """Convert a list of string/int values into integers, skipping non-numeric entries."""
    result: list[int] = []
    for item in raw_values:
        text = str(item)
        if text.isdigit():
            result.append(int(text))
    return result


def parse_multipart_flashcards(post_data, files_data) -> list[dict[str, Any]]:
    """Group indexed `flashcards-<idx>-<field>` POST and FILES fields into ordered card dicts."""
    grouped: dict[int, dict[str, Any]] = {}
    for source in (post_data, files_data):
        for key, value in source.items():
            if not key.startswith('flashcards-'):
                continue
            parts = key.split('-', 2)
            if len(parts) != 3 or not parts[1].isdigit():
                continue
            idx = int(parts[1])
            grouped.setdefault(idx, {})[parts[2]] = value
    return [grouped[idx] for idx in sorted(grouped)]


def serialize_flashcard_detail(card: Flashcard) -> dict[str, Any]:
    """Serialize a Flashcard and its definitions for API update responses."""
    definitions = list(
        card.definitions.values(
            'english_definition',
            'vietnamese_definition',
            'definition_synonyms',
            'definition_antonyms',
        )
    )
    return {
        'id': card.id,
        'word': card.word,
        'phonetic': card.phonetic,
        'part_of_speech': card.part_of_speech,
        'audio_url': card.audio_url,
        'related_image_url': card.related_image_url,
        'general_synonyms': card.general_synonyms,
        'general_antonyms': card.general_antonyms,
        'definitions': definitions,
        'image_url': card.image.url if card.image else card.related_image_url,
        'cefr_level': card.cefr_level,
    }
