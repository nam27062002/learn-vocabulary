"""Unit tests for the unified DatabricksLLMClient adapter."""
from unittest.mock import MagicMock

from django.test import SimpleTestCase

from core.exceptions import ExternalServiceError
from core.http import HttpClient
from core.integrations.llm import (
    DatabricksLLMClient,
    extract_json_array,
    extract_lines_fallback,
)


class DatabricksLLMClientTest(SimpleTestCase):
    def test_chat_sends_payload_and_extracts_content(self):
        mock_http = MagicMock(spec=HttpClient)
        mock_resp = MagicMock()
        mock_resp.json.return_value = {'choices': [{'message': {'content': '  ["a", "b"]  '}}]}
        mock_http.post.return_value = mock_resp

        client = DatabricksLLMClient(
            url='https://llm.local/invocations',
            model='haiku',
            api_key='secret-token',
            timeout=15,
            verify_ssl=True,
            http_client=mock_http,
        )
        out = client.chat([{'role': 'user', 'content': 'hi'}], temperature=0.2, max_tokens=50)

        self.assertEqual(out, '["a", "b"]')
        mock_http.post.assert_called_once_with(
            'https://llm.local/invocations',
            json={
                'model': 'haiku',
                'messages': [{'role': 'user', 'content': 'hi'}],
                'temperature': 0.2,
                'max_tokens': 50,
            },
            headers={'Authorization': 'Bearer secret-token'},
            timeout=15.0,
            verify=True,
        )

    def test_chat_malformed_response_raises_external_service_error(self):
        mock_http = MagicMock(spec=HttpClient)
        mock_resp = MagicMock()
        mock_resp.json.return_value = {'unexpected': []}
        mock_http.post.return_value = mock_resp

        client = DatabricksLLMClient(
            url='https://llm.local/invocations',
            model='haiku',
            api_key='token',
            http_client=mock_http,
        )
        with self.assertRaises(ExternalServiceError):
            client.chat([{'role': 'user', 'content': 'hi'}])

    def test_extract_helpers(self):
        self.assertEqual(extract_json_array('Result: ["one", "two"] done'), ['one', 'two'])
        self.assertIsNone(extract_json_array('no array here'))
        self.assertEqual(extract_lines_fallback('1. First.\n2) Second.\n- Third.'), ['First.', 'Second.', 'Third.'])
