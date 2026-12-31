"""Free Dictionary API (dictionaryapi.dev) fallback adapter."""
from __future__ import annotations

import logging
from typing import Any

from core.exceptions import ExternalServiceError
from core.http import HttpClient

logger = logging.getLogger(__name__)


class FreeDictionaryClient:
    """Fetches fallback definitions & phonetics from api.dictionaryapi.dev."""

    API_URL = 'https://api.dictionaryapi.dev/api/v2/entries/en/{word}'

    def __init__(self, http_client: HttpClient | None = None):
        self._http = http_client or HttpClient(default_timeout=10.0)

    def fetch_word(self, word: str) -> dict[str, Any] | None:
        cleaned = (word or '').strip()
        if not cleaned:
            return None
        try:
            response = self._http.get(self.API_URL.format(word=cleaned))
            data = response.json()
        except (ExternalServiceError, ValueError) as exc:
            logger.info("dictionaryapi.dev lookup failed for '%s': %s", cleaned, exc)
            return None

        if not isinstance(data, list) or not data or not isinstance(data[0], dict):
            return None

        entry = data[0]
        phonetics = [
            {'text': p.get('text', ''), 'audio': p.get('audio', '')}
            for p in entry.get('phonetics', [])
            if isinstance(p, dict)
        ]
        meanings = []
        for meaning in entry.get('meanings', []):
            if not isinstance(meaning, dict):
                continue
            defs = [
                {'en': d.get('definition', ''), 'example': d.get('example', '')}
                for d in meaning.get('definitions', [])
                if isinstance(d, dict)
            ]
            meanings.append({
                'part_of_speech': meaning.get('partOfSpeech', ''),
                'definitions': defs,
            })

        return {
            'word': entry.get('word', cleaned),
            'phonetics': phonetics,
            'meanings': meanings,
        }
