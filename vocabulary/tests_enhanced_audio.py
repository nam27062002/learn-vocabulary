"""Unit & API tests for enhanced audio options and audio update endpoints."""
import json
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.test import Client, SimpleTestCase, TestCase

from core.http import HttpClient
from core.integrations.cambridge import (
    AUDIO_SELECTORS,
    CambridgeClient,
    parse_cambridge_audio_options,
)
from core.integrations.ports import AudioOption
from vocabulary.models import Deck, Flashcard

User = get_user_model()


class TestAudioOption(SimpleTestCase):
    def test_audio_option_creation(self):
        option = AudioOption(
            url='https://example.com/audio.mp3',
            label='US pronunciation',
            selector_source='audio1',
            is_valid=True,
        )
        self.assertEqual(option.url, 'https://example.com/audio.mp3')
        self.assertTrue(option.is_valid)
        self.assertIsNone(option.error_message)

    def test_audio_option_with_error(self):
        option = AudioOption(
            url='https://example.com/audio.mp3',
            label='UK pronunciation',
            selector_source='audio2',
            is_valid=False,
            error_message='HTTP 404',
        )
        self.assertFalse(option.is_valid)
        self.assertEqual(option.error_message, 'HTTP 404')


class TestCambridgeAudioParsing(SimpleTestCase):
    def test_fetch_multiple_audio_sources_success(self):
        mock_html = b"""
        <html>
            <div><div id="audio1"><source src="/us/audio.mp3"></div><span class="region">US</span></div>
            <div><div id="audio2"><source src="/uk/audio.mp3"></div><span class="region">UK</span></div>
        </html>
        """
        http = MagicMock(spec=HttpClient)
        resp = MagicMock()
        resp.content = mock_html
        http.get.return_value = resp

        client = CambridgeClient(http_client=http, request_delay=0, sleep_fn=lambda _: None)
        options = client.fetch_multiple_audio_sources('test')

        self.assertEqual(len(options), 2)
        self.assertTrue(all(o.is_valid for o in options))
        urls = [o.url for o in options]
        self.assertIn('https://dictionary.cambridge.org/us/audio.mp3', urls)
        self.assertIn('https://dictionary.cambridge.org/uk/audio.mp3', urls)

    def test_parse_audio_options_skips_invalid_urls(self):
        mock_html = b"""
        <html>
            <div><div id="audio1"><source src="/us/audio.mp3"></div><span class="region">US</span></div>
            <div><div id="audio2"><source src="invalid-url"></div></div>
        </html>
        """
        options = parse_cambridge_audio_options(mock_html)
        self.assertEqual(len(options), 1)
        self.assertEqual(options[0].selector_source, 'audio1')

    def test_audio_selectors_structure(self):
        self.assertEqual(len(AUDIO_SELECTORS), 2)
        self.assertEqual(AUDIO_SELECTORS[0]['id'], 'audio1')
        self.assertEqual(AUDIO_SELECTORS[1]['id'], 'audio2')


class TestEnhancedAudioAPI(TestCase):
    def setUp(self):
        self.client = Client()
        self.user = User.objects.create(email='audio_api@example.com')
        self.deck = Deck.objects.create(name='Test Deck', user=self.user)
        self.flashcard = Flashcard.objects.create(word='test', user=self.user, deck=self.deck)
        self.client.force_login(self.user)

    @patch('vocabulary.services.audio_service.CambridgeClient.fetch_multiple_audio_sources')
    def test_api_fetch_enhanced_audio_success(self, mock_fetch):
        mock_fetch.return_value = [
            AudioOption(url='https://example.com/us.mp3', label='US pronunciation', selector_source='audio1', is_valid=True),
            AudioOption(url='https://example.com/uk.mp3', label='UK pronunciation', selector_source='audio2', is_valid=True),
        ]
        response = self.client.post(
            '/api/fetch-enhanced-audio/',
            {'card_id': self.flashcard.id, 'word': 'test'},
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.content)
        self.assertTrue(data['success'])
        self.assertEqual(len(data['audio_options']), 2)
        self.assertEqual(data['total_found'], 2)

    def test_api_fetch_enhanced_audio_invalid_card(self):
        response = self.client.post(
            '/api/fetch-enhanced-audio/',
            {'card_id': 99999, 'word': 'test'},
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()['error'], 'Flashcard not found')

    def test_api_update_flashcard_audio_success(self):
        response = self.client.post(
            '/api/update-flashcard-audio/',
            {'card_id': self.flashcard.id, 'audio_url': 'https://example.com/new-audio.mp3'},
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 200)
        self.flashcard.refresh_from_db()
        self.assertEqual(self.flashcard.audio_url, 'https://example.com/new-audio.mp3')

    def test_api_update_flashcard_audio_invalid_url(self):
        response = self.client.post(
            '/api/update-flashcard-audio/',
            {'card_id': self.flashcard.id, 'audio_url': 'invalid-url'},
            content_type='application/json',
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()['error'], 'Invalid audio URL format')
