from unittest.mock import MagicMock, patch

from django.test import SimpleTestCase

from core.integrations.ports import CambridgeWordData, TranslationResult
from vocabulary.llm_translator import LiteLLMTranslator


class _FakeLLMClient:
    def __init__(self, response: str | None = None, error: Exception | None = None):
        self.response = response
        self.error = error
        self.calls = []

    def chat(self, messages, *, temperature=0.3, max_tokens=500):
        self.calls.append((messages, temperature, max_tokens))
        if self.error:
            raise self.error
        return self.response


class TranslationResultTest(SimpleTestCase):
    def test_dataclass_fields(self):
        result = TranslationResult(
            definition_vi="kiên cường",
            short_meaning_vi="kiên cường",
            source="llm",
        )
        self.assertEqual(result.definition_vi, "kiên cường")
        self.assertEqual(result.source, "llm")


class LiteLLMTranslatorTest(SimpleTestCase):
    def setUp(self):
        self.word_data = CambridgeWordData(
            word="resilient",
            phonetic_uk="/rɪˈzɪl.i.ənt/",
            definition_en="able to be happy again after something difficult",
            part_of_speech="adjective",
            cefr_level="C2",
            example_en="She's a resilient girl.",
        )

    @patch('vocabulary.llm_translator.cache')
    def test_translate_success(self, mock_cache):
        mock_cache.get.return_value = None
        fake_llm = _FakeLLMClient(
            response='{"definition_vi": "kiên cường, có khả năng phục hồi", "short_meaning_vi": "kiên cường"}'
        )
        translator = LiteLLMTranslator(llm_client=fake_llm)

        result = translator.translate_definition(self.word_data)

        self.assertEqual(result.definition_vi, "kiên cường, có khả năng phục hồi")
        self.assertEqual(result.short_meaning_vi, "kiên cường")
        self.assertEqual(result.source, "llm")
        mock_cache.set.assert_called_once()

    @patch('vocabulary.llm_translator.cache')
    def test_translate_cache_hit(self, mock_cache):
        cached = TranslationResult(
            definition_vi="kiên cường",
            short_meaning_vi="kiên cường",
            source="llm",
        )
        mock_cache.get.return_value = cached
        translator = LiteLLMTranslator(llm_client=_FakeLLMClient(error=AssertionError('should not call')))

        result = translator.translate_definition(self.word_data)

        self.assertEqual(result.definition_vi, "kiên cường")
        self.assertEqual(result.source, "llm")

    @patch('vocabulary.llm_translator.cache')
    @patch('vocabulary.llm_translator.GoogleTranslator')
    def test_translate_llm_fail_fallback_to_google(self, mock_google_cls, mock_cache):
        mock_cache.get.return_value = None
        mock_google_instance = MagicMock()
        mock_google_instance.translate.return_value = "kiên cường (Google)"
        mock_google_cls.return_value = mock_google_instance

        translator = LiteLLMTranslator(llm_client=_FakeLLMClient(error=RuntimeError("LLM timeout")))
        result = translator.translate_definition(self.word_data)

        self.assertIn("kiên cường", result.definition_vi)
        self.assertEqual(result.source, "google_translate")
        mock_cache.set.assert_called_once()

    @patch('vocabulary.llm_translator.cache')
    def test_translate_llm_returns_invalid_json(self, mock_cache):
        mock_cache.get.return_value = None
        translator = LiteLLMTranslator(llm_client=_FakeLLMClient(response='not json at all'))

        with patch('vocabulary.llm_translator.GoogleTranslator') as mock_google_cls:
            mock_google_instance = MagicMock()
            mock_google_instance.translate.return_value = "fallback translation"
            mock_google_cls.return_value = mock_google_instance

            result = translator.translate_definition(self.word_data)

        self.assertEqual(result.source, "google_translate")
