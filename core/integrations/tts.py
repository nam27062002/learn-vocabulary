"""Google Translate TTS fallback audio client."""
from __future__ import annotations

from core.http import HttpClient


class GoogleTTSClient:
    """Fetches MP3 pronunciation audio from Google Translate TTS endpoint."""

    TTS_URL = 'https://translate.google.com/translate_tts'
    HEADERS = {
        'User-Agent': (
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
            '(KHTML, like Gecko) Chrome/120.0 Safari/537.36'
        ),
        'Referer': 'https://translate.google.com/',
    }

    def __init__(self, http_client: HttpClient | None = None):
        self._http = http_client or HttpClient(default_timeout=10.0, max_retries=1)

    def synthesize(self, word: str, *, lang: str = 'en') -> tuple[bytes, str]:
        resp = self._http.get(
            self.TTS_URL,
            params={'ie': 'UTF-8', 'q': word, 'tl': lang, 'client': 'tw-ob'},
            headers=self.HEADERS,
        )
        return resp.content, 'audio/mpeg'
