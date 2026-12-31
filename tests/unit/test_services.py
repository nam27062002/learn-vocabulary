"""Service-layer tests for vocabulary.services and dictation.services with fake ports."""
import base64
import json
import random
from unittest.mock import MagicMock

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings

from core.exceptions import ConflictError, ExternalServiceError, NotFoundError, ValidationError
from core.integrations.ports import AudioOption, CambridgeWordData, TranslationResult
from dictation.models import DictationAttempt, DictationSegment, DictationVideo
from dictation.services import checking_service, quiz_service, video_service
from vocabulary.models import Deck, Flashcard
from vocabulary.services import (
    audio_service,
    curation_service,
    deck_service,
    enrichment_service,
    flashcard_service,
    statistics_service,
    study_service,
)

User = get_user_model()


class VocabularyServicesTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create(email='svc_user@example.com')

    def test_deck_and_flashcard_services(self):
        deck = deck_service.create_deck(self.user, 'Core')
        with self.assertRaises(ConflictError):
            deck_service.create_deck(self.user, 'core')

        renamed = deck_service.rename_deck(self.user, deck.id, 'Core Renamed')
        self.assertEqual(renamed.name, 'Core Renamed')

        saved = flashcard_service.save_flashcards_batch(
            self.user,
            deck.id,
            [{'word': 'ephemeral', 'english_definition': 'short-lived', 'vietnamese_definition': 'phù du'}],
        )
        self.assertEqual(saved, ['ephemeral'])
        self.assertTrue(flashcard_service.check_word_exists(self.user, 'EPHEMERAL'))

        card = Flashcard.objects.get(user=self.user, word='ephemeral')
        updated = flashcard_service.update_flashcard(
            self.user,
            {
                'card_id': card.id,
                'word': 'ephemeral',
                'phonetic': '/ɪˈfem.ər.əl/',
                'definitions': [{'english_definition': 'lasting briefly', 'vietnamese_definition': 'ngắn ngủi'}],
            },
        )
        self.assertEqual(updated.phonetic, '/ɪˈfem.ər.əl/')

        search = flashcard_service.search_words_in_decks(self.user, 'ephem')
        self.assertTrue(search['found'])
        self.assertEqual(len(flashcard_service.get_word_autocomplete(self.user, 'ep')), 1)

        # Curation
        fav = curation_service.toggle_favorite(self.user, card.id)
        self.assertTrue(fav['is_favorited'])
        bl = curation_service.toggle_blacklist(self.user, card.id)
        self.assertTrue(bl['is_blacklisted'])
        self.assertEqual(curation_service.query_blacklist(self.user)['pagination']['total_items'], 1)
        self.assertEqual(curation_service.bulk_remove_blacklist(self.user, [card.id]), 1)

        # Study + statistics
        session_store = {}
        q = study_service.get_next_question(self.user, session_store, study_mode='decks', deck_ids=[deck.id], rng=random.Random(1))
        self.assertFalse(q['done'])
        ans = study_service.submit_answer(self.user, session_store, card_id=card.id, correct=True, response_time=1.5, question_type='type')
        self.assertTrue(ans['success'])
        summary = study_service.end_active_session(self.user, session_store)
        self.assertEqual(summary['total_questions'], 1)
        self.assertEqual(statistics_service.get_statistics_page_data(self.user, '7')['period_days'], 7)

    @override_settings(CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}})
    def test_audio_and_enrichment_services_with_fake_ports(self):
        deck = Deck.objects.create(user=self.user, name='Audio Deck')
        card = Flashcard.objects.create(user=self.user, deck=deck, word='access', audio_url='')

        fake_audio = MagicMock()
        fake_audio.fetch_audio_url.return_value = 'https://dictionary.cambridge.org/media/ukacces017.mp3'
        fake_audio.fetch_multiple_audio_sources.return_value = [
            AudioOption(url='https://dictionary.cambridge.org/media/ukacces017.mp3', label='UK', selector_source='audio1', is_valid=True)
        ]

        batch = audio_service.fetch_missing_audio_for_deck(self.user, deck.id, audio_provider=fake_audio)
        self.assertEqual(batch['updated_count'], 1)

        opts = audio_service.fetch_enhanced_audio_options(self.user, card.id, 'access', audio_provider=fake_audio)
        self.assertEqual(opts['total_found'], 1)

        # Proxy fallback from Cambridge failure -> Google TTS using flashcard word
        fake_cambridge = MagicMock()
        fake_cambridge.download_audio_bytes.side_effect = ExternalServiceError('403')
        fake_tts = MagicMock()
        fake_tts.synthesize.return_value = (b'tts-bytes', 'audio/mpeg')

        content, ctype = audio_service.proxy_audio(
            self.user,
            'https://dictionary.cambridge.org/media/ukacces017.mp3',
            cambridge_client=fake_cambridge,
            tts_client=fake_tts,
        )
        self.assertEqual((content, ctype), (b'tts-bytes', 'audio/mpeg'))
        fake_tts.synthesize.assert_called_once_with('access')

        # Enrichment with fake providers
        fake_primary = MagicMock()
        fake_primary.fetch_word_data.return_value = CambridgeWordData(
            word='access', definition_en='ability to enter', example_en='You have access.', part_of_speech='noun'
        )
        fake_trans = MagicMock()
        fake_trans.translate_definition.return_value = TranslationResult('quyền truy cập', 'truy cập', 'llm')
        details = enrichment_service.lookup_word_details(
            'access', primary_provider=fake_primary, translator=fake_trans
        )
        self.assertEqual(details['example_source'], 'cambridge')
        self.assertEqual(details['definition_vi'], 'quyền truy cập')

        fake_gen = MagicMock()
        fake_gen.generate.return_value = {
            'image_b64': base64.b64encode(b'\x89PNG\r\n\x1a\n').decode(),
            'provider': 'sd_webui',
            'model': 'sdxl',
            'source': 'generated',
        }
        img_res = enrichment_service.save_generated_image_for_card(self.user, card.id, generator=fake_gen)
        self.assertTrue(img_res['success'])
        card.delete()  # Clean up test media file


class DictationServicesTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create(email='dict_svc@example.com')

    def test_video_checking_and_quiz_services(self):
        fake_yt = MagicMock()
        fake_yt.fetch_subtitles.return_value = ([{'text': 'Hello world.', 'start': 0.0, 'duration': 5.0}], 'cc')
        fake_yt.fetch_metadata.return_value = ('Title', 'https://thumb', 'Chan')

        payload, status = video_service.process_youtube_video(
            self.user, 'https://youtu.be/12345678901', transcript_provider=fake_yt
        )
        self.assertEqual(status, 200)
        self.assertEqual(payload['segment_count'], 1)

        seg = DictationSegment.objects.get(video__video_id='12345678901')
        fake_llm = MagicMock()
        fake_llm.chat.return_value = json.dumps([
            {'order': i, 'question': f'Q{i}?', 'a': '1', 'b': '2', 'c': '3', 'd': '4', 'answer': 'a'}
            for i in range(1, 11)
        ])

        checked = checking_service.check_segment_answer(seg.id, 'Hello world', llm_client=fake_llm)
        self.assertEqual(checked['score'], 1.0)

        video_service.save_attempt(self.user, segment_id=seg.id, user_input='Hello', score=0.5)
        video_service.save_attempt(self.user, segment_id=seg.id, user_input='Hello world', score=1.0)
        prog = video_service.get_user_progress(self.user, '12345678901')
        self.assertEqual(prog[seg.id]['score'], 1.0)

        quiz_data = quiz_service.create_quiz_for_video('12345678901', llm_client=fake_llm)
        self.assertEqual(len(quiz_data['questions']), 10)
        graded = quiz_service.submit_quiz_answers(
            self.user, quiz_data['quiz_id'], {str(i): 'a' for i in range(1, 11)}
        )
        self.assertEqual(graded['score'], 1.0)

        with self.assertRaises(ValidationError):
            checking_service.check_segment_answer(None, 'hi')
        with self.assertRaises(NotFoundError):
            checking_service.check_segment_answer(999999, 'hi')

        semantic_llm = MagicMock()
        semantic_llm.chat.return_value = '[true]'
        self.assertEqual(checking_service._batch_semantic_check([], llm_client=semantic_llm), [])
        self.assertEqual(
            checking_service._batch_semantic_check([('gonna', 'going to')], llm_client=semantic_llm),
            [True],
        )
        semantic_llm.chat.side_effect = RuntimeError('offline')
        self.assertEqual(
            checking_service._batch_semantic_check([('gonna', 'going to')], llm_client=semantic_llm),
            [False],
        )

        with self.assertRaises(ValidationError):
            video_service.process_youtube_video(self.user, 'bad-url')
        with self.assertRaises(NotFoundError):
            video_service.get_user_progress(self.user, 'nonexistent')
        self.assertEqual(DictationVideo.objects.count(), 1)
        self.assertEqual(DictationAttempt.objects.count(), 2)
