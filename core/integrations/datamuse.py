"""Datamuse API word-suggestion adapter."""
from __future__ import annotations

import logging

from core.exceptions import ExternalServiceError
from core.http import HttpClient

logger = logging.getLogger(__name__)


class DatamuseClient:
    """Implements WordSuggester against https://api.datamuse.com/sug."""

    API_URL = 'https://api.datamuse.com/sug'

    def __init__(self, http_client: HttpClient | None = None):
        self._http = http_client or HttpClient(default_timeout=5.0)

    def suggest(self, query: str) -> list[str]:
        cleaned = (query or '').strip()
        if not cleaned:
            return []
        try:
            response = self._http.get(self.API_URL, params={'s': cleaned})
            data = response.json()
            if not isinstance(data, list):
                return []
            return [str(item['word']) for item in data if isinstance(item, dict) and 'word' in item]
        except (ExternalServiceError, ValueError) as exc:
            logger.warning("Datamuse suggestion lookup failed for '%s': %s", cleaned, exc)
            return []
