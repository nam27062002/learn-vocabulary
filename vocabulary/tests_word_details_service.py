"""Tests for word lookup service (Cambridge primary + FreeDictionary fallback)."""
from unittest.mock import MagicMock

from django.test import SimpleTestCase

from core.exceptions import NotFoundError
from core.integrations.ports import CambridgeWordData, TranslationResult
from vocabulary.services.enrichment_service import lookup_word_details


class WordDetailsServiceTest(SimpleTestCase):
    def test_cambridge_success(self):
        primary = MagicMock()
        primary.fetch_word_data.return_value = CambridgeWordData(
            word='resilient',
            phonetic_uk='/rɪˈzɪl.i.ənt/',
            phonetic_us='/rɪˈzɪl.jənt/',
            audio_uk='https://dictionary.cambridge.org/media/uk.mp3',
            audio_us='https://dictionary.cambridge.org/media/us.mp3',
            definition_en='able to recover quickly',
            part_of_speech='adjective',
            cefr_level='C2',
            example_en='She is resilient.',
        )
        translator = MagicMock()
        translator.translate_definition.return_value = TranslationResult(
            definition_vi='kiên cường', short_meaning_vi='kiên cường', source='llm'
        )

        result = lookup_word_details('resilient', primary_provider=primary, translator=translator)

        self.assertEqual(result['word'], 'resilient')
        self.assertEqual(result['phonetic'], '/rɪˈzɪl.i.ənt/')
        self.assertEqual(result['audio_url'], 'https://dictionary.cambridge.org/media/uk.mp3')
        self.assertEqual(result['definition_en'], 'able to recover quickly')
        self.assertEqual(result['definition_vi'], 'kiên cường')
        self.assertEqual(result['cefr_level'], 'C2')
        self.assertEqual(result['source'], 'cambridge')
        self.assertIn('phonetics', result)
        self.assertIn('meanings', result)

    def test_cambridge_fail_fallback_to_dictionary_api(self):
        primary = MagicMock()
        primary.fetch_word_data.return_value = None
        fallback = MagicMock()
        fallback.fetch_word.return_value = {
            'word': 'test',
            'phonetics': [{'text': '/tɛst/', 'audio': ''}],
            'meanings': [{'part_of_speech': 'noun', 'definitions': [{'en': 'a procedure', 'example': ''}]}],
        }
        translator = MagicMock()
        translator.translate_definition.return_value = TranslationResult(
            definition_vi='bài kiểm tra', short_meaning_vi='kiểm tra', source='google_translate'
        )
        llm = MagicMock()
        llm.chat.return_value = ''

        result = lookup_word_details(
            'test',
            primary_provider=primary,
            fallback_provider=fallback,
            translator=translator,
            llm_client=llm,
        )
        self.assertEqual(result['source'], 'dictionary_api')
        self.assertIn('phonetics', result)

    def test_both_sources_fail_raises_not_found(self):
        primary = MagicMock()
        primary.fetch_word_data.return_value = None
        fallback = MagicMock()
        fallback.fetch_word.return_value = None

        with self.assertRaises(NotFoundError):
            lookup_word_details('xyznotaword', primary_provider=primary, fallback_provider=fallback)
