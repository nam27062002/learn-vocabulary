"""Unified OpenAI-compatible / Databricks Model Serving LLM client."""
from __future__ import annotations

import json
import logging
import re
from typing import Any

import urllib3
from django.conf import settings

from core.exceptions import ExternalServiceError
from core.http import HttpClient

logger = logging.getLogger(__name__)


class DatabricksLLMClient:
    """Single LLM client adapter implementing the LLMClient protocol."""

    def __init__(
        self,
        *,
        url: str | None = None,
        model: str | None = None,
        api_key: str | None = None,
        timeout: float | None = None,
        verify_ssl: bool | None = None,
        http_client: HttpClient | None = None,
    ):
        self._url = url
        self._model = model
        self._api_key = api_key
        self._timeout = timeout
        self._verify_ssl = verify_ssl
        self._http = http_client

    @property
    def url(self) -> str:
        return self._url if self._url is not None else settings.LLM_URL

    @property
    def model(self) -> str:
        return self._model if self._model is not None else settings.LLM_MODEL

    @property
    def api_key(self) -> str:
        return self._api_key if self._api_key is not None else settings.LLM_API_KEY

    @property
    def timeout(self) -> float:
        return float(self._timeout if self._timeout is not None else settings.LLM_TIMEOUT)

    @property
    def verify_ssl(self) -> bool:
        if self._verify_ssl is not None:
            return self._verify_ssl
        return bool(getattr(settings, 'LLM_VERIFY_SSL', False))

    def _get_http(self) -> HttpClient:
        if self._http is None:
            if not self.verify_ssl:
                urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
            self._http = HttpClient(default_timeout=self.timeout, verify_ssl=self.verify_ssl)
        return self._http

    def chat(
        self,
        messages: list[dict[str, str]],
        *,
        temperature: float = 0.3,
        max_tokens: int = 500,
    ) -> str:
        response = self._get_http().post(
            self.url,
            json={
                'model': self.model,
                'messages': messages,
                'temperature': temperature,
                'max_tokens': max_tokens,
            },
            headers={'Authorization': f'Bearer {self.api_key}'},
            timeout=self.timeout,
            verify=self.verify_ssl,
        )
        try:
            payload = response.json()
            return str(payload['choices'][0]['message']['content']).strip()
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise ExternalServiceError(f'Malformed LLM response: {exc}') from exc


def get_default_llm_client() -> DatabricksLLMClient:
    """Factory returning a DatabricksLLMClient backed by Django settings."""
    return DatabricksLLMClient()


def extract_json_array(content: str) -> list[Any] | None:
    """Extract the first JSON array embedded in LLM text output."""
    if not content:
        return None
    start = content.find('[')
    end = content.rfind(']') + 1
    if start < 0 or end <= start:
        return None
    try:
        parsed = json.loads(content[start:end])
    except json.JSONDecodeError:
        return None
    return parsed if isinstance(parsed, list) else None


def extract_lines_fallback(content: str) -> list[str]:
    """Parse numbered/bulleted lines when LLM omits JSON array formatting."""
    return [
        re.sub(r'^[\d.\-) ]+', '', line).strip()
        for line in content.splitlines()
        if line.strip()
    ]
