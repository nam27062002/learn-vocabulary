"""Word lookup, translation, AI suggestions, and image generation use-cases."""
from __future__ import annotations

import base64
import logging
import re
from typing import Any

from django.core.files.base import ContentFile

from core.exceptions import NotFoundError, ValidationError
from core.integrations.cambridge import CambridgeClient
from core.integrations.datamuse import DatamuseClient
from core.integrations.dictionary_api import FreeDictionaryClient
from core.integrations.llm import get_default_llm_client
from core.integrations.ports import (
    CambridgeWordData,
    DictionaryProvider,
    FallbackDictionaryProvider,
    ImageGenerator,
    LLMClient,
    TextTranslator,
    TranslationResult,
    Translator,
    WordSuggester,
)
from core.integrations.sd_webui import StableDiffusionClient
from core.integrations.translation import DeepTranslatorClient
from vocabulary.ai_service import get_vstep_suggestions as _vstep_suggestions
from vocabulary.ai_service import get_word_examples as _word_examples
from vocabulary.llm_translator import LiteLLMTranslator
from vocabulary.models import Flashcard

logger = logging.getLogger(__name__)


def suggest_words(query: str, *, suggester: WordSuggester | None = None) -> list[str]:
    return (suggester or DatamuseClient()).suggest(query)


def translate_text(text: str, *, translator: TextTranslator | None = None) -> str:
    if not text:
        raise ValidationError('No text provided')
    return (translator or DeepTranslatorClient()).translate(text, source='auto', target='vi')


def _generate_example_sentence(word: str, definition_en: str, *, llm_client: LLMClient | None = None) -> str:
    try:
        client = llm_client or get_default_llm_client()
        return client.chat(
            [
                {
                    'role': 'system',
                    'content': (
                        'You are an English teacher. Respond with exactly one natural '
                        'example sentence and nothing else. No quotation marks.'
                    ),
                },
                {
                    'role': 'user',
                    'content': f"Write one natural English example sentence for the word '{word}' meaning: {definition_en}",
                },
            ],
            temperature=0.7,
            max_tokens=80,
        )
    except Exception as exc:
        logger.warning("LLM example generation failed for '%s': %s", word, exc)
        return ''


def _attach_example(word: str, result: dict[str, Any], *, llm_client: LLMClient | None = None) -> None:
    cambridge_ex = result.get('example_en', '')
    if cambridge_ex:
        result['example_sentence'] = cambridge_ex
        result['example_source'] = 'cambridge'
    else:
        generated = _generate_example_sentence(word, result.get('definition_en', ''), llm_client=llm_client)
        result['example_sentence'] = generated
        result['example_source'] = 'llm' if generated else ''


def _safe_translate(word_data: CambridgeWordData, translator: Translator) -> TranslationResult:
    try:
        return translator.translate_definition(word_data)
    except Exception as exc:
        logger.warning("Translation error for '%s': %s", word_data.word, exc)
        return TranslationResult(definition_vi='', short_meaning_vi='', source='error')


def lookup_word_details(
    word: str,
    *,
    primary_provider: DictionaryProvider | None = None,
    fallback_provider: FallbackDictionaryProvider | None = None,
    translator: Translator | None = None,
    llm_client: LLMClient | None = None,
) -> dict[str, Any]:
    cleaned = (word or '').strip()
    if not cleaned:
        raise ValidationError('No word provided')

    primary = primary_provider or CambridgeClient()
    trans = translator or LiteLLMTranslator(llm_client=llm_client)

    cambridge_data = primary.fetch_word_data(cleaned)
    if cambridge_data:
        tr = _safe_translate(cambridge_data, trans)
        result: dict[str, Any] = {
            'word': cambridge_data.word,
            'phonetic': cambridge_data.phonetic_uk,
            'phonetic_us': cambridge_data.phonetic_us,
            'phonetic_source': 'cambridge_uk' if cambridge_data.phonetic_uk else '',
            'audio_url': cambridge_data.audio_uk,
            'definition_en': cambridge_data.definition_en,
            'definition_vi': tr.definition_vi,
            'short_meaning_vi': tr.short_meaning_vi,
            'part_of_speech': cambridge_data.part_of_speech,
            'cefr_level': cambridge_data.cefr_level,
            'example_en': cambridge_data.example_en,
            'source': 'cambridge',
            'phonetics': [{'text': cambridge_data.phonetic_uk, 'audio': cambridge_data.audio_uk}],
            'meanings': [{
                'part_of_speech': cambridge_data.part_of_speech,
                'definitions': [{'en': cambridge_data.definition_en, 'example': cambridge_data.example_en}],
            }],
        }
        _attach_example(cleaned, result, llm_client=llm_client)
        return result

    fallback = fallback_provider or FreeDictionaryClient()
    fb_data = fallback.fetch_word(cleaned)
    if fb_data:
        first_phonetic = (fb_data.get('phonetics') or [{}])[0]
        first_meaning = (fb_data.get('meanings') or [{}])[0]
        first_def = (first_meaning.get('definitions') or [{}])[0]
        synthetic = CambridgeWordData(
            word=cleaned,
            definition_en=first_def.get('en', ''),
            part_of_speech=first_meaning.get('part_of_speech', ''),
            example_en=first_def.get('example', ''),
        )
        tr = _safe_translate(synthetic, trans)
        result = {
            'word': fb_data.get('word', cleaned),
            'phonetic': first_phonetic.get('text', ''),
            'phonetic_us': '',
            'phonetic_source': 'dictionary_api',
            'audio_url': first_phonetic.get('audio', ''),
            'definition_en': first_def.get('en', ''),
            'definition_vi': tr.definition_vi,
            'short_meaning_vi': tr.short_meaning_vi,
            'part_of_speech': first_meaning.get('part_of_speech', ''),
            'cefr_level': '',
            'example_en': first_def.get('example', ''),
            'source': 'dictionary_api',
            'phonetics': fb_data.get('phonetics', []),
            'meanings': fb_data.get('meanings', []),
        }
        _attach_example(cleaned, result, llm_client=llm_client)
        return result

    raise NotFoundError(f"Word '{cleaned}' not found.")


def get_ai_word_examples(word: str, *, llm_client: LLMClient | None = None) -> list[str]:
    cleaned = (word or '').strip()
    if not cleaned:
        raise ValidationError('Word parameter is required')
    return _word_examples(cleaned, llm_client=llm_client)


def get_user_vstep_suggestions(user, *, llm_client: LLMClient | None = None) -> list[str]:
    existing = list(Flashcard.objects.for_user(user).values_list('word', flat=True))
    return _vstep_suggestions(existing, llm_client=llm_client)


def generate_word_image(
    word: str,
    definition: str = '',
    *,
    generator: ImageGenerator | None = None,
) -> dict[str, Any] | None:
    cleaned = (word or '').strip()
    if not cleaned:
        raise ValidationError('No word provided')
    return (generator or StableDiffusionClient()).generate(cleaned, definition)


def save_generated_image_for_card(
    user,
    flashcard_id: int | None,
    *,
    generator: ImageGenerator | None = None,
) -> dict[str, Any] | None:
    if not flashcard_id:
        raise ValidationError('flashcard_id is required')
    try:
        card = Flashcard.objects.get(id=flashcard_id, user=user)
    except Flashcard.DoesNotExist as exc:
        raise NotFoundError('Flashcard not found') from exc

    first_def = card.definitions.first()
    definition = first_def.english_definition if first_def else ''
    result = (generator or StableDiffusionClient()).generate(card.word, definition)
    if not result:
        return None

    image_bytes = base64.b64decode(result['image_b64'])
    safe_stem = re.sub(r'[^a-zA-Z0-9_-]+', '_', card.word.strip().lower()).strip('_') or f'card_{card.id}'
    filename = f'{safe_stem}.png'
    card.image.save(filename, ContentFile(image_bytes), save=True)
    return {'success': True, 'word': card.word, **result}
