"""Tests for the api_audio_proxy view (Cambridge audio fallback chain)."""
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import RequestFactory, TestCase

from core.exceptions import ExternalServiceError
from vocabulary import views
from vocabulary.models import Flashcard


class ApiAudioProxyTest(TestCase):
    def setUp(self):
        self.factory = RequestFactory()
        self.cambridge_url = (
            'https://dictionary.cambridge.org/media/english/'
            'us_pron/s/sum/summa/summarize.mp3'
        )
        User = get_user_model()
        self.user, _ = User.objects.get_or_create(email='proxytester@example.com')

    def _request(self, url):
        request = self.factory.get('/api/audio-proxy/', {'url': url})
        request.user = self.user
        return request

    def test_rejects_non_cambridge_host(self):
        response = views.api_audio_proxy(self._request('http://evil.com/audio.mp3'))
        self.assertEqual(response.status_code, 400)

    def test_serves_cambridge_audio(self):
        with patch(
            'vocabulary.services.audio_service.CambridgeClient.download_audio_bytes',
            return_value=(b'cambridge-bytes', 'audio/mpeg'),
        ):
            response = views.api_audio_proxy(self._request(self.cambridge_url))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content, b'cambridge-bytes')
        self.assertEqual(response['Content-Type'], 'audio/mpeg')

    def test_falls_back_to_google_tts_when_cambridge_blocked(self):
        with (
            patch(
                'vocabulary.services.audio_service.CambridgeClient.download_audio_bytes',
                side_effect=ExternalServiceError('403'),
            ),
            patch(
                'vocabulary.services.audio_service.GoogleTTSClient.synthesize',
                return_value=(b'tts-bytes', 'audio/mpeg'),
            ) as mock_tts,
        ):
            response = views.api_audio_proxy(self._request(self.cambridge_url))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content, b'tts-bytes')
        mock_tts.assert_called_once_with('summarize')

    def _run_blocked_cambridge(self, url):
        spoken = []

        def fake_tts(word, *, lang='en'):
            spoken.append(word)
            return b'tts-bytes', 'audio/mpeg'

        with (
            patch(
                'vocabulary.services.audio_service.CambridgeClient.download_audio_bytes',
                side_effect=ExternalServiceError('403'),
            ),
            patch(
                'vocabulary.services.audio_service.GoogleTTSClient.synthesize',
                side_effect=fake_tts,
            ),
        ):
            response = views.api_audio_proxy(self._request(url))
        return response, spoken

    def test_fallback_uses_flashcard_word_for_opaque_cambridge_filename(self):
        """Real Cambridge files are IDs like 'ukacces017.mp3', not the word."""
        opaque_url = (
            'https://dictionary.cambridge.org/media/english/'
            'uk_pron/u/uka/ukacc/ukacces017.mp3'
        )
        Flashcard.objects.create(user=self.user, word='access', audio_url=opaque_url)

        response, spoken = self._run_blocked_cambridge(opaque_url)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(spoken, ['access'])

    def test_fallback_does_not_speak_opaque_filename_without_flashcard(self):
        """No flashcard to learn the word from -> fail instead of reading gibberish."""
        opaque_url = (
            'https://dictionary.cambridge.org/media/english/'
            'uk_pron/u/uka/ukacc/ukacces018.mp3'
        )
        response, spoken = self._run_blocked_cambridge(opaque_url)

        self.assertEqual(spoken, [])
        self.assertEqual(response.status_code, 502)

    def test_fallback_fails_returns_502(self):
        with (
            patch(
                'vocabulary.services.audio_service.CambridgeClient.download_audio_bytes',
                side_effect=ExternalServiceError('403'),
            ),
            patch(
                'vocabulary.services.audio_service.GoogleTTSClient.synthesize',
                side_effect=ExternalServiceError('500'),
            ),
        ):
            response = views.api_audio_proxy(self._request(self.cambridge_url))
        self.assertEqual(response.status_code, 502)
