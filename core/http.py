"""Shared HTTP client wrapper with timeouts, retries, logging, and error mapping."""
from __future__ import annotations

import logging
import time
from collections.abc import Callable
from typing import Any

import requests

from .exceptions import ExternalServiceError, ServiceUnavailableError

logger = logging.getLogger(__name__)


class HttpClient:
    """Thin wrapper over requests.Session providing uniform timeouts, retries, and error mapping."""

    def __init__(
        self,
        *,
        default_timeout: float = 10.0,
        max_retries: int = 1,
        backoff_base: float = 1.0,
        headers: dict[str, str] | None = None,
        verify_ssl: bool = True,
        session: requests.Session | None = None,
        sleep_fn: Callable[[float], None] = time.sleep,
    ):
        self.default_timeout = default_timeout
        self.max_retries = max(1, max_retries)
        self.backoff_base = backoff_base
        self.verify_ssl = verify_ssl
        self.session = session or requests.Session()
        if headers:
            self.session.headers.update(headers)
        self._sleep = sleep_fn

    def request(
        self,
        method: str,
        url: str,
        *,
        timeout: float | None = None,
        verify: bool | None = None,
        retries: int | None = None,
        **kwargs: Any,
    ) -> requests.Response:
        attempts = max(1, retries if retries is not None else self.max_retries)
        effective_timeout = timeout if timeout is not None else self.default_timeout
        effective_verify = self.verify_ssl if verify is None else verify
        last_exc: Exception | None = None

        for attempt in range(attempts):
            try:
                response = self.session.request(
                    method=method,
                    url=url,
                    timeout=effective_timeout,
                    verify=effective_verify,
                    **kwargs,
                )
                response.raise_for_status()
                return response
            except requests.exceptions.ConnectionError as exc:
                last_exc = exc
                logger.warning("HTTP %s %s connection error (attempt %d/%d): %s", method, url, attempt + 1, attempts, exc)
            except requests.exceptions.RequestException as exc:
                last_exc = exc
                logger.warning("HTTP %s %s failed (attempt %d/%d): %s", method, url, attempt + 1, attempts, exc)

            if attempt < attempts - 1 and self.backoff_base > 0:
                self._sleep(self.backoff_base * (2 ** attempt))

        if isinstance(last_exc, requests.exceptions.ConnectionError):
            raise ServiceUnavailableError(f"Unable to connect to {url}: {last_exc}") from last_exc
        raise ExternalServiceError(f"Request failed for {url}: {last_exc}") from last_exc

    def get(self, url: str, **kwargs: Any) -> requests.Response:
        return self.request('GET', url, **kwargs)

    def post(self, url: str, **kwargs: Any) -> requests.Response:
        return self.request('POST', url, **kwargs)
