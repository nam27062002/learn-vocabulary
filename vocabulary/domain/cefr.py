"""Pure CEFR level classification rules and display metadata (zero Django/cache imports)."""
from __future__ import annotations

from collections.abc import Mapping, Set

CEFR_LEVELS: tuple[str, ...] = ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')

LEVEL_COLORS: dict[str, str] = {
    'A1': '#4CAF50',
    'A2': '#8BC34A',
    'B1': '#FFC107',
    'B2': '#FF9800',
    'C1': '#FF5722',
    'C2': '#F44336',
}

LEVEL_DESCRIPTIONS: dict[str, str] = {
    'A1': 'Beginner',
    'A2': 'Elementary',
    'B1': 'Intermediate',
    'B2': 'Upper Intermediate',
    'C1': 'Advanced',
    'C2': 'Proficient',
}


def classify_word_fallback(word: str) -> str | None:
    """Heuristic fallback CEFR estimation based on word length and morphological suffixes."""
    if not word:
        return None
    cleaned = word.lower().strip()
    if not cleaned:
        return None

    length = len(cleaned)
    if length <= 3:
        return 'A1'
    if length <= 5:
        return 'A2' if cleaned.endswith(('ing', 'ed', 'er', 'ly')) else 'A1'
    if length <= 8:
        if cleaned.endswith(('tion', 'sion', 'ment', 'ness', 'able', 'ible')):
            return 'B1'
        return 'A2'
    if length <= 12:
        if cleaned.endswith(('tion', 'sion', 'ment', 'ness', 'ity', 'ism', 'ist', 'ive', 'ous')):
            return 'B2'
        return 'B1'
    if length <= 15:
        return 'B2'
    return 'C1'


def classify_word(word: str, wordlist: Mapping[str, Set[str]] | None = None) -> str | None:
    """Look up a word in a CEFR wordlist (A1->C2), falling back to morphology heuristics."""
    if not word or not isinstance(word, str):
        return None
    cleaned = word.lower().strip()
    if not cleaned:
        return None

    if wordlist:
        for level in CEFR_LEVELS:
            if cleaned in wordlist.get(level, ()):
                return level
    return classify_word_fallback(cleaned)


def get_level_info(level: str | None) -> dict[str, str] | None:
    """Return display metadata (level, description, color) for a CEFR level."""
    if not level:
        return None
    return {
        'level': level,
        'description': LEVEL_DESCRIPTIONS.get(level, 'Unknown'),
        'color': LEVEL_COLORS.get(level, '#9E9E9E'),
    }
