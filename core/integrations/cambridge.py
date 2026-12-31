"""Cambridge Dictionary HTML scraper, pronunciation audio fetcher, and media proxy client."""
from __future__ import annotations

import logging
import time
from collections.abc import Callable
from urllib.parse import urljoin

from django.core.cache import cache
from lxml import html

from core.cache import CacheKeys
from core.exceptions import ExternalServiceError
from core.http import HttpClient
from core.integrations.ports import AudioOption, CambridgeWordData

logger = logging.getLogger(__name__)

AUDIO_SELECTORS = [
    {
        'id': 'audio1',
        'xpath': '//*[@id="audio1"]/source[1]',
        'label_xpath': '//*[@id="audio1"]/../span[@class="region"]',
        'default_label': 'Primary pronunciation',
    },
    {
        'id': 'audio2',
        'xpath': '//*[@id="audio2"]/source[1]',
        'label_xpath': '//*[@id="audio2"]/../span[@class="region"]',
        'default_label': 'Alternative pronunciation',
    },
]

_BROWSER_HEADERS = {
    'User-Agent': (
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
        '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    ),
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.5',
}


def parse_cambridge_word_html(content: bytes, word: str, base_url: str = 'https://dictionary.cambridge.org') -> CambridgeWordData | None:
    """Pure parser converting Cambridge Dictionary HTML bytes to CambridgeWordData."""
    tree = html.fromstring(content)
    pos_elements = tree.xpath('//span[contains(@class,"pos dpos")]')
    if not pos_elements:
        return None

    def _first_text(xpath: str) -> str:
        elems = tree.xpath(xpath)
        return elems[0].text_content().strip() if elems else ''

    def _first_src(xpath: str) -> str:
        elems = tree.xpath(xpath)
        if not elems:
            return ''
        src = elems[0].get('src', '')
        return urljoin(base_url, src) if src.startswith('/') else src

    phonetic_uk_raw = _first_text('//span[contains(@class,"uk dpron-i")]//span[contains(@class,"ipa")]')
    phonetic_us_raw = _first_text('//span[contains(@class,"us dpron-i")]//span[contains(@class,"ipa")]')
    cefr = _first_text('//span[contains(@class,"epp-xref")]')
    definition_en = _first_text('//div[contains(@class,"def ddef_d")]').rstrip(': ')

    return CambridgeWordData(
        word=word,
        phonetic_uk=f'/{phonetic_uk_raw}/' if phonetic_uk_raw else '',
        phonetic_us=f'/{phonetic_us_raw}/' if phonetic_us_raw else '',
        audio_uk=_first_src('//*[@id="audio1"]/source[1]'),
        audio_us=_first_src('//*[@id="audio2"]/source[1]'),
        definition_en=definition_en,
        part_of_speech=_first_text('//span[contains(@class,"pos dpos")]'),
        cefr_level=cefr,
        example_en=_first_text('//span[contains(@class,"eg deg")]'),
    )


def parse_cambridge_audio_options(
    content: bytes,
    base_url: str = 'https://dictionary.cambridge.org',
) -> list[AudioOption]:
    """Pure parser extracting validated AudioOption items from Cambridge HTML bytes."""
    tree = html.fromstring(content)
    options: list[AudioOption] = []

    for selector in AUDIO_SELECTORS:
        elems = tree.xpath(selector['xpath'])
        if not elems:
            continue
        src = elems[0].get('src')
        if not src:
            continue
        audio_url = urljoin(base_url, src) if src.startswith('/') else src
        if not audio_url.startswith(('http://', 'https://')):
            continue

        label_elems = tree.xpath(selector['label_xpath'])
        label_text = label_elems[0].text_content().strip().lower() if label_elems else ''
        if 'us' in label_text:
            label = 'US pronunciation'
        elif 'uk' in label_text:
            label = 'UK pronunciation'
        elif label_text:
            label = f'{label_elems[0].text_content().strip()} pronunciation'
        elif selector['id'] == 'audio1':
            label = 'US pronunciation'
        elif selector['id'] == 'audio2':
            label = 'UK pronunciation'
        else:
            label = selector['default_label']

        options.append(AudioOption(
            url=audio_url,
            label=label,
            selector_source=selector['id'],
            is_valid=True,
        ))
    return options


class CambridgeClient:
    """Cambridge Dictionary client implementing DictionaryProvider & AudioProvider."""

    BASE_URL = 'https://dictionary.cambridge.org'
    DICTIONARY_URL = 'https://dictionary.cambridge.org/dictionary/english/{word}'
    ALLOWED_AUDIO_HOSTS = {'dictionary.cambridge.org', 'www.dictionary.cambridge.org'}

    def __init__(
        self,
        *,
        http_client: HttpClient | None = None,
        request_delay: float = 1.0,
        sleep_fn: Callable[[float], None] = time.sleep,
        clock_fn: Callable[[], float] = time.monotonic,
    ):
        self._http = http_client or HttpClient(
            default_timeout=10.0,
            max_retries=3,
            backoff_base=1.0,
            headers=_BROWSER_HEADERS,
            sleep_fn=sleep_fn,
        )
        self._request_delay = request_delay
        self._sleep = sleep_fn
        self._clock = clock_fn
        self._last_request_at = 0.0

    def _rate_limit(self) -> None:
        if self._request_delay <= 0 or self._last_request_at == 0.0:
            self._last_request_at = self._clock()
            return
        elapsed = self._clock() - self._last_request_at
        if elapsed < self._request_delay:
            self._sleep(self._request_delay - elapsed)
        self._last_request_at = self._clock()

    def fetch_word_data(self, word: str) -> CambridgeWordData | None:
        cleaned = (word or '').strip().lower()
        if not cleaned:
            return None

        cache_key = CacheKeys.CAMBRIDGE_WORD.format(word=cleaned)
        cached = cache.get(cache_key)
        if cached is not None:
            return cached

        try:
            self._rate_limit()
            resp = self._http.get(self.DICTIONARY_URL.format(word=cleaned))
            result = parse_cambridge_word_html(resp.content, cleaned, self.BASE_URL)
            if result:
                cache.set(cache_key, result, timeout=86400)
            return result
        except (ExternalServiceError, Exception) as exc:
            logger.warning("Cambridge fetch failed for '%s': %s", cleaned, exc)
            return None

    def fetch_multiple_audio_sources(self, word: str) -> list[AudioOption]:
        cleaned = (word or '').strip().lower()
        if not cleaned:
            return []
        try:
            self._rate_limit()
            resp = self._http.get(self.DICTIONARY_URL.format(word=cleaned))
            return parse_cambridge_audio_options(resp.content, self.BASE_URL)
        except (ExternalServiceError, Exception) as exc:
            logger.warning("Cambridge audio options fetch failed for '%s': %s", cleaned, exc)
            return []

    def fetch_audio_url(self, word: str) -> str | None:
        options = self.fetch_multiple_audio_sources(word)
        return options[0].url if options else None

    def download_audio_bytes(self, audio_url: str) -> tuple[bytes, str]:
        """Download raw audio bytes from Cambridge media URL."""
        resp = self._http.get(
            audio_url,
            retries=1,
            headers={
                'Referer': 'https://dictionary.cambridge.org/dictionary/english/',
                'Accept': 'audio/mpeg,audio/*;q=0.9,*/*;q=0.8',
            },
        )
        content_type = resp.headers.get('Content-Type', '')
        if not content_type or not content_type.startswith('audio/'):
            content_type = 'audio/mpeg'
        return resp.content, content_type
