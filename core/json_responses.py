"""Shared JSON request parsing and exception-to-JsonResponse helpers."""
from __future__ import annotations

import json
import logging
from functools import wraps
from typing import Any

from django.http import JsonResponse

from .exceptions import AppError, ValidationError

logger = logging.getLogger(__name__)


def parse_json_body(request, *, allow_empty: bool = False) -> dict[str, Any]:
    """Decode a JSON object from request.body or raise ValidationError."""
    if not request.body:
        if allow_empty:
            return {}
        raise ValidationError('No data provided')
    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise ValidationError('Invalid JSON data') from exc
    if not isinstance(data, dict):
        raise ValidationError('Expected a JSON object')
    return data


def json_error(message: str, status: int = 400, *, include_success: bool = True) -> JsonResponse:
    """Return a consistent JSON error response."""
    payload: dict[str, Any] = {'error': message}
    if include_success:
        payload['success'] = False
    return JsonResponse(payload, status=status)


def handle_api_errors(*, include_success: bool = True):
    """Decorator converting AppError exceptions into JSON HTTP responses."""
    def decorator(view_func):
        @wraps(view_func)
        def wrapped(request, *args, **kwargs):
            try:
                return view_func(request, *args, **kwargs)
            except AppError as exc:
                return json_error(exc.message, status=exc.status_code, include_success=include_success)
            except Exception as exc:
                logger.exception("Unhandled error in %s: %s", view_func.__name__, exc)
                return json_error('Internal server error', status=500, include_success=include_success)
        return wrapped
    return decorator
