"""Unit tests for core infrastructure (exceptions, HttpClient, JSON helpers, cache)."""
import json
from unittest.mock import MagicMock

import requests
from django.core.cache import cache
from django.test import RequestFactory, SimpleTestCase, override_settings

from core.cache import (
    CacheKeys,
    invalidate_user_favorites_cache,
    invalidate_user_incorrect_words_cache,
    invalidate_user_study_cache,
)
from core.exceptions import (
    ConflictError,
    ExternalServiceError,
    NotFoundError,
    ServiceUnavailableError,
    ValidationError,
)
from core.http import HttpClient
from core.json_responses import handle_api_errors, parse_json_body


class CoreExceptionsAndJsonTest(SimpleTestCase):
    def setUp(self):
        self.rf = RequestFactory()

    def test_parse_json_body_valid_empty_and_invalid(self):
        req = self.rf.post('/', data=json.dumps({'a': 1}), content_type='application/json')
        self.assertEqual(parse_json_body(req), {'a': 1})

        empty_req = self.rf.post('/', data=b'', content_type='application/json')
        self.assertEqual(parse_json_body(empty_req, allow_empty=True), {})
        with self.assertRaises(ValidationError):
            parse_json_body(empty_req)

        bad_req = self.rf.post('/', data=b'{bad', content_type='application/json')
        with self.assertRaises(ValidationError):
            parse_json_body(bad_req)

        list_req = self.rf.post('/', data=b'[1,2]', content_type='application/json')
        with self.assertRaises(ValidationError):
            parse_json_body(list_req)

    def test_handle_api_errors_maps_status_codes(self):
        @handle_api_errors()
        def not_found_view(request):
            raise NotFoundError('Missing card')

        @handle_api_errors()
        def conflict_view(request):
            raise ConflictError('Duplicate deck')

        @handle_api_errors(include_success=False)
        def unavail_view(request):
            raise ServiceUnavailableError('Down')

        req = self.rf.get('/')
        r404 = not_found_view(req)
        self.assertEqual(r404.status_code, 404)
        self.assertEqual(json.loads(r404.content), {'success': False, 'error': 'Missing card'})

        r409 = conflict_view(req)
        self.assertEqual(r409.status_code, 409)

        r503 = unavail_view(req)
        self.assertEqual(r503.status_code, 503)
        self.assertEqual(json.loads(r503.content), {'error': 'Down'})


class HttpClientTest(SimpleTestCase):
    def test_retries_and_succeeds(self):
        mock_session = MagicMock(spec=requests.Session)
        ok_resp = MagicMock()
        ok_resp.raise_for_status.return_value = None
        mock_session.request.side_effect = [requests.exceptions.Timeout('t1'), ok_resp]
        sleeps = []

        client = HttpClient(max_retries=2, backoff_base=0.5, session=mock_session, sleep_fn=sleeps.append)
        resp = client.get('https://example.com/api')

        self.assertIs(resp, ok_resp)
        self.assertEqual(sleeps, [0.5])

    def test_connection_error_raises_service_unavailable(self):
        mock_session = MagicMock(spec=requests.Session)
        mock_session.request.side_effect = requests.exceptions.ConnectionError('refused')
        client = HttpClient(max_retries=1, session=mock_session, sleep_fn=lambda _: None)

        with self.assertRaises(ServiceUnavailableError):
            client.post('http://127.0.0.1:7860/sdapi/v1/txt2img')

    def test_http_error_raises_external_service_error(self):
        mock_session = MagicMock(spec=requests.Session)
        mock_session.request.side_effect = requests.exceptions.HTTPError('500')
        client = HttpClient(max_retries=1, session=mock_session, sleep_fn=lambda _: None)

        with self.assertRaises(ExternalServiceError):
            client.get('https://example.com/fail')


@override_settings(CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}})
class CoreCacheTest(SimpleTestCase):
    def test_invalidation_clears_canonical_keys(self):
        key_dash = CacheKeys.DASHBOARD_BASIC_STATS.format(user_id=7)
        key_fav = CacheKeys.USER_FAVORITES.format(user_id=7)
        key_inc = CacheKeys.USER_INCORRECT_WORDS.format(user_id=7)
        cache.set(key_dash, {'total': 1})
        cache.set(key_fav, [1])
        cache.set(key_inc, [2])

        invalidate_user_study_cache(7)
        self.assertIsNone(cache.get(key_dash))

        cache.set(key_fav, [1])
        invalidate_user_favorites_cache(7)
        self.assertIsNone(cache.get(key_fav))

        cache.set(key_inc, [2])
        invalidate_user_incorrect_words_cache(7)
        self.assertIsNone(cache.get(key_inc))
