"""Regression tests reproducing bugs discovered during Phase 0/1 audit."""
import base64
import random
from datetime import timedelta
from unittest.mock import MagicMock

from django.contrib.admin.sites import AdminSite
from django.contrib.auth import get_user_model
from django.test import Client, TestCase
from django.urls import reverse
from django.utils import timezone

from dictation.models import DictationAttempt, DictationSegment, DictationVideo
from dictation.services import video_service
from vocabulary.admin import DeckAdmin, FlashcardAdmin
from vocabulary.models import DailyStatistics, Deck, Definition, Flashcard, StudySession
from vocabulary.services import enrichment_service, flashcard_service, statistics_service, study_service

User = get_user_model()


class LearningQueueBugB1Test(TestCase):
    def test_due_queued_card_is_served_instead_of_overwritten(self):
        user = User.objects.create(email='b1@example.com')
        deck = Deck.objects.create(user=user, name='D1')
        card = Flashcard.objects.create(user=user, deck=deck, word='resilient')
        Definition.objects.create(flashcard=card, english_definition='strong', vietnamese_definition='kiên cường')

        session_store = {
            'study_q_index': 5,
            'learning_queue': [{'card_id': card.id, 'reask_at_index': 5, 'question_type': 'type'}],
        }
        # Even though card.id is in seen_card_ids, the due queued card must be served!
        payload = study_service.get_next_question(
            user,
            session_store,
            study_mode='decks',
            deck_ids=[deck.id],
            seen_card_ids=[card.id],
            rng=random.Random(1),
        )
        self.assertFalse(payload['done'])
        self.assertEqual(payload['question']['id'], card.id)
        self.assertEqual(payload['question']['type'], 'type')
        self.assertEqual(session_store['learning_queue'], [])


class AdminDeckAndFilenameBugsT72Test(TestCase):
    def test_admin_search_uses_email_and_model_str_shows_email(self):
        user = User.objects.create(email='admin_bug@example.com')
        deck_admin = DeckAdmin(Deck, AdminSite())
        card_admin = FlashcardAdmin(Flashcard, AdminSite())
        self.assertNotIn('user__username', deck_admin.search_fields)
        self.assertNotIn('user__username', card_admin.search_fields)

        session = StudySession.objects.create(user=user)
        self.assertIn('admin_bug@example.com', str(session))

    def test_search_and_autocomplete_handle_deckless_flashcard(self):
        user = User.objects.create(email='deckless@example.com')
        Flashcard.objects.create(user=user, deck=None, word='orphanword')

        res = flashcard_service.search_words_in_decks(user, 'orphan')
        self.assertTrue(res['found'])
        self.assertEqual(res['total_matches'], 1)

        sugs = flashcard_service.get_word_autocomplete(user, 'orp')
        self.assertEqual(len(sugs), 1)
        self.assertEqual(sugs[0]['deck_name'], 'No Deck')

    def test_save_generated_image_sanitizes_unsafe_word_filename(self):
        user = User.objects.create(email='img_safe@example.com')
        card = Flashcard.objects.create(user=user, word='../bad word/name')
        fake_gen = MagicMock()
        fake_gen.generate.return_value = {
            'image_b64': base64.b64encode(b'\x89PNG\r\n\x1a\n').decode(),
            'provider': 'sd_webui',
            'model': 'sdxl',
            'source': 'generated',
        }
        enrichment_service.save_generated_image_for_card(user, card.id, generator=fake_gen)
        card.refresh_from_db()
        self.assertNotIn('..', card.image.name)
        self.assertNotIn(' ', card.image.name)
        card.delete()


class StatsJoinInflationAndNPlusOneT73Test(TestCase):
    def test_daily_stats_not_inflated_by_answer_join_b18(self):
        user = User.objects.create(email='b18@example.com')
        deck = Deck.objects.create(user=user, name='D')
        c1 = Flashcard.objects.create(user=user, deck=deck, word='one')
        c2 = Flashcard.objects.create(user=user, deck=deck, word='two')
        c3 = Flashcard.objects.create(user=user, deck=deck, word='three')

        session = statistics_service.create_study_session(user, 'deck', [deck.id])
        statistics_service.record_answer(session, c1, True, 1.0, 'type', difficulty_after=0.67, difficulty_before_override=0.0)
        statistics_service.record_answer(session, c2, True, 2.0, 'type', difficulty_after=0.67, difficulty_before_override=0.0)
        statistics_service.record_answer(session, c3, False, 3.0, 'mc', difficulty_after=0.0, difficulty_before_override=0.0)
        statistics_service.end_study_session(session)

        today = timezone.localtime(session.session_start).date()
        daily = DailyStatistics.objects.get(user=user, date=today)
        # Must be exact (3 questions, 2 correct, 1 incorrect, 1 session), NOT 3*3=9!
        self.assertEqual(daily.total_questions_answered, 3)
        self.assertEqual(daily.correct_answers, 2)
        self.assertEqual(daily.incorrect_answers, 1)
        self.assertEqual(daily.study_sessions_count, 1)
        self.assertEqual(daily.unique_words_studied, 3)

    def test_streak_uses_single_query_b11(self):
        user = User.objects.create(email='streak_n1@example.com')
        today = timezone.localdate()
        for offset in range(10):
            DailyStatistics.objects.create(
                user=user, date=today - timedelta(days=offset), is_study_day=True
            )
        with self.assertNumQueries(1):
            streak = statistics_service.get_study_streak(user, end_date=today)
        self.assertEqual(streak, 10)

    def test_dictation_progress_uses_constant_queries_b11(self):
        user = User.objects.create(email='dict_n1@example.com')
        video = DictationVideo.objects.create(video_id='vid12345678', title='V', is_processed=True, segment_count=5)
        for i in range(1, 6):
            seg = DictationSegment.objects.create(
                video=video, order=i, start_time=i, end_time=i + 1, transcript='hi', word_count=1
            )
            DictationAttempt.objects.create(user=user, segment=seg, user_input='hi', score=0.5)
            DictationAttempt.objects.create(user=user, segment=seg, user_input='hi', score=1.0)

        with self.assertNumQueries(3):
            progress = video_service.get_user_progress(user, 'vid12345678')
        self.assertEqual(len(progress), 5)
        self.assertTrue(all(v['score'] == 1.0 for v in progress.values()))


class SaveFlashcardsCsrfBugB6Test(TestCase):
    def test_save_flashcards_enforces_csrf(self):
        user = User.objects.create(email='csrf@example.com')
        deck = Deck.objects.create(user=user, name='D')
        client = Client(enforce_csrf_checks=True)
        client.force_login(user)

        resp = client.post(reverse('save_flashcards'), {'deck_id': deck.id})
        self.assertEqual(resp.status_code, 403)



