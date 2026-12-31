"""Unit tests for external integration adapters using fake HttpClients (0 network)."""
from unittest.mock import MagicMock

from django.test import SimpleTestCase, override_settings

from core.exceptions import ExternalServiceError
from core.http import HttpClient
from core.integrations.cambridge import (
    CambridgeClient,
    parse_cambridge_audio_options,
    parse_cambridge_word_html,
)
from core.integrations.datamuse import DatamuseClient
from core.integrations.dictionary_api import FreeDictionaryClient
from core.integrations.sd_webui import StableDiffusionClient
from core.integrations.tts import GoogleTTSClient
from core.integrations.youtube import YouTubeClient

SAMPLE_HTML = b"""
<html><body>
<span class="pos dpos">noun</span>
<span class="epp-xref">B2</span>
<span class="uk dpron-i"><span class="ipa">t\xc9\x9bst</span></span>
<div class="def ddef_d">a procedure: </div>
<span class="eg deg">This is a test.</span>
<div><div id="audio1"><source src="/media/uk.mp3"></div><span class="region">UK</span></div>
<div><div id="audio2"><source src="/media/us.mp3"></div><span class="region">US</span></div>
</body></html>
"""


class IntegrationAdaptersTest(SimpleTestCase):
    def test_datamuse_suggest_and_error_fallback(self):
        http = MagicMock(spec=HttpClient)
        resp = MagicMock()
        resp.json.return_value = [{'word': 'apple'}, {'word': 'apply'}]
        http.get.return_value = resp

        client = DatamuseClient(http_client=http)
        self.assertEqual(client.suggest('app'), ['apple', 'apply'])
        self.assertEqual(client.suggest('  '), [])

        http.get.side_effect = ExternalServiceError('boom')
        self.assertEqual(client.suggest('app'), [])

    def test_free_dictionary_client_parses_response(self):
        http = MagicMock(spec=HttpClient)
        resp = MagicMock()
        resp.json.return_value = [{
            'word': 'hello',
            'phonetics': [{'text': '/həˈloʊ/', 'audio': 'https://a.mp3'}],
            'meanings': [{'partOfSpeech': 'noun', 'definitions': [{'definition': 'greeting', 'example': 'Hello!'}]}],
        }]
        http.get.return_value = resp

        data = FreeDictionaryClient(http_client=http).fetch_word('hello')
        self.assertEqual(data['word'], 'hello')
        self.assertEqual(data['meanings'][0]['part_of_speech'], 'noun')

    def test_cambridge_parsers_and_client(self):
        word = parse_cambridge_word_html(SAMPLE_HTML, 'test')
        self.assertEqual(word.part_of_speech, 'noun')
        self.assertEqual(word.cefr_level, 'B2')
        self.assertEqual(word.definition_en, 'a procedure')

        opts = parse_cambridge_audio_options(SAMPLE_HTML)
        self.assertEqual(len(opts), 2)
        self.assertEqual(opts[0].label, 'UK pronunciation')

        http = MagicMock(spec=HttpClient)
        resp = MagicMock()
        resp.content = b'mp3bytes'
        resp.headers = {'Content-Type': 'audio/mpeg'}
        http.get.return_value = resp
        client = CambridgeClient(http_client=http, request_delay=0, sleep_fn=lambda _: None)
        body, ctype = client.download_audio_bytes('https://dictionary.cambridge.org/a.mp3')
        self.assertEqual((body, ctype), (b'mp3bytes', 'audio/mpeg'))

    def test_google_tts_client(self):
        http = MagicMock(spec=HttpClient)
        resp = MagicMock()
        resp.content = b'ttsmp3'
        http.get.return_value = resp
        body, ctype = GoogleTTSClient(http_client=http).synthesize('hello')
        self.assertEqual((body, ctype), (b'ttsmp3', 'audio/mpeg'))

    @override_settings(CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}})
    def test_stable_diffusion_client_generates_and_caches(self):
        http = MagicMock(spec=HttpClient)
        resp = MagicMock()
        resp.json.return_value = {'images': ['BASE64IMG'], 'info': '{"sd_model_name": "sdxl"}'}
        http.post.return_value = resp

        client = StableDiffusionClient(
            base_url='http://127.0.0.1:7860',
            timeout=10,
            http_client=http,
            sleep_fn=lambda _: None,
        )
        res1 = client.generate('apple', 'a fruit')
        self.assertEqual(res1['source'], 'generated')
        self.assertEqual(res1['model'], 'sdxl')

        # Second call hits cache
        res2 = client.generate('apple', 'a fruit')
        self.assertEqual(res2['source'], 'cache')
        self.assertEqual(http.post.call_count, 1)

    def test_youtube_oembed_metadata_and_fallback(self):
        http = MagicMock(spec=HttpClient)
        resp = MagicMock()
        resp.json.return_value = {'title': 'My Video', 'thumbnail_url': 'https://t.jpg', 'author_name': 'Ch'}
        http.get.return_value = resp
        self.assertEqual(YouTubeClient(http_client=http).fetch_metadata('abc12345678'), ('My Video', 'https://t.jpg', 'Ch'))

        http.get.side_effect = ExternalServiceError('offline')
        self.assertEqual(YouTubeClient(http_client=http).fetch_metadata('abc12345678'), ('abc12345678', '', ''))
