"""Local Stable Diffusion WebUI (AUTOMATIC1111) image-generation adapter."""
from __future__ import annotations

import json
import logging
import time
from collections.abc import Callable
from typing import Any

from django.conf import settings
from django.core.cache import cache

from core.cache import CacheKeys, get_timeout
from core.exceptions import ExternalServiceError
from core.http import HttpClient

logger = logging.getLogger(__name__)


def build_image_result(image_b64: str, provider: str, model: str, source: str) -> dict[str, str]:
    provider_label = 'Stable Diffusion' if provider == 'sd_webui' else provider.replace('_', ' ').title()
    model_label = model or 'unknown-model'
    return {
        'image_b64': image_b64,
        'provider': provider,
        'model': model,
        'source': source,
        'provider_label': provider_label,
        'model_label': model_label,
        'engine_label': f'{provider_label} / {model_label}',
    }


def build_image_prompt(word: str, definition: str = '') -> str:
    context = f"'{word}'"
    if definition:
        context += f" which means '{definition}'"
    return (
        f"A simple, clean, colorful illustration representing the English word {context}. "
        f"Flat design style, educational, suitable as a vocabulary flashcard image. "
        f"No text or letters in the image."
    )


class StableDiffusionClient:
    """Implements ImageGenerator against local AUTOMATIC1111 WebUI."""

    MAX_RETRIES = 3
    RETRY_BACKOFF_SECONDS = 5.0

    def __init__(
        self,
        *,
        base_url: str | None = None,
        timeout: float | None = None,
        http_client: HttpClient | None = None,
        sleep_fn: Callable[[float], None] = time.sleep,
    ):
        self._base_url = base_url
        self._timeout = timeout
        self._http = http_client
        self._sleep = sleep_fn

    @property
    def base_url(self) -> str:
        return self._base_url if self._base_url is not None else getattr(settings, 'SD_WEBUI_URL', '')

    @property
    def timeout(self) -> float:
        return float(self._timeout if self._timeout is not None else getattr(settings, 'LLM_IMAGE_TIMEOUT', 180))

    def _get_http(self) -> HttpClient:
        if self._http is None:
            self._http = HttpClient(default_timeout=self.timeout, max_retries=1)
        return self._http

    def _request_once(self, prompt: str) -> dict[str, Any] | None:
        url = self.base_url
        if not url:
            return None

        resp = self._get_http().post(
            f'{url.rstrip("/")}/sdapi/v1/txt2img',
            json={
                'prompt': prompt,
                'negative_prompt': 'text, letters, watermark, signature',
                'steps': 25,
                'width': 1024,
                'height': 1024,
            },
            timeout=self.timeout,
        )
        data = resp.json()
        images = data.get('images') or []
        if not images:
            return None

        model = 'stable-diffusion'
        try:
            info = json.loads(data.get('info', '{}'))
            model = info.get('sd_model_name') or model
        except (ValueError, TypeError):
            pass

        return build_image_result(images[0], 'sd_webui', model, 'generated')

    def generate(self, word: str, definition: str = '') -> dict[str, Any] | None:
        cache_key = CacheKeys.AI_WORD_IMAGE.format(word=word.lower())
        cached = cache.get(cache_key)
        if cached is not None:
            if isinstance(cached, dict) and cached.get('image_b64'):
                return {**cached, 'source': 'cache'}
            if isinstance(cached, str):
                return build_image_result(cached, 'cache', 'cached-image', 'cache')

        prompt = build_image_prompt(word, definition)
        for attempt in range(1, self.MAX_RETRIES + 1):
            try:
                result = self._request_once(prompt)
                if result:
                    cache.set(cache_key, result, timeout=get_timeout('generated_image', 60 * 60 * 24 * 7))
                    return result
                logger.warning("No image returned for '%s' (attempt %d/%d)", word, attempt, self.MAX_RETRIES)
            except (ExternalServiceError, Exception) as exc:
                logger.warning("Image generation failed for '%s' (attempt %d/%d): %s", word, attempt, self.MAX_RETRIES, exc)

            if attempt < self.MAX_RETRIES:
                self._sleep(self.RETRY_BACKOFF_SECONDS)

        logger.error("Image generation failed for '%s' after %d attempts", word, self.MAX_RETRIES)
        return None
