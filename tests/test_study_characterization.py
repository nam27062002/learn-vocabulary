"""Characterization tests for the vocabulary study flow and selection algorithm.

These tests assert current observable behavior with deterministic randomness
and zero network calls so subsequent domain/service extractions are safe.
"""
import json
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from vocabulary.models import (
    BlacklistFlashcard,
    DailyStatistics,
    Deck,
    Definition,
    FavoriteFlashcard,
    Flashcard,
    IncorrectWordReview,
    StudySession,
    StudySessionAnswer,
    WeeklyStatistics,
)
from vocabulary.views import (
    SPACED_REPETITION_CONFIG,
    _filter_semantic_distractors,
    _get_next_card_enhanced,
    _update_card_difficulty,
)

User = get_user_model()


class StudySelectionCharacterizationTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create(email='study_user@example.com')
        cls.other_user = User.objects.create(email='other_study@example.com')
        cls.deck_a = Deck.objects.create(user=cls.user, name='Deck A')
        cls.deck_b = Deck.objects.create(user=cls.user, name='Deck B')

    def _make_card(self, word, deck=None, **kwargs):
        card = Flashcard.objects.create(
            user=self.user,
            deck=deck or self.deck_a,
            word=word,
            **kwargs,
        )
        Definition.objects.create(
            flashcard=card,
            english_definition=f'Meaning of {word}',
            vietnamese_definition=f'Nghia cua {word}',
        )
        return card

    def test_get_next_card_filters_by_deck_blacklist_and_seen(self):
        c1 = self._make_card('alpha', deck=self.deck_a)
        c2 = self._make_card('bravo', deck=self.deck_a)
        c3 = self._make_card('charlie', deck=self.deck_b)
        BlacklistFlashcard.objects.create(user=self.user, flashcard=c2)

        selected = _get_next_card_enhanced(self.user, deck_ids=[self.deck_a.id])
        self.assertEqual(selected.id, c1.id)

        # Excluding c1 leaves no eligible cards in deck_a
        none_left = _get_next_card_enhanced(
            self.user, deck_ids=[self.deck_a.id], seen_card_ids=[c1.id]
        )
        self.assertIsNone(none_left)

        # Deck B still returns charlie
        selected_b = _get_next_card_enhanced(self.user, deck_ids=[self.deck_b.id])
        self.assertEqual(selected_b.id, c3.id)

    def test_get_next_card_resets_daily_counter_from_yesterday(self):
        yesterday = timezone.now().date() - timedelta(days=1)
        card = self._make_card(
            'delta',
            times_seen_today=SPACED_REPETITION_CONFIG['MAX_DAILY_REVIEWS'],
            last_seen_date=yesterday,
        )
        selected = _get_next_card_enhanced(self.user, deck_ids=[self.deck_a.id])
        self.assertEqual(selected.id, card.id)
        card.refresh_from_db()
        self.assertEqual(card.times_seen_today, 0)

    def test_update_card_difficulty_grades_and_default_mapping(self):
        card = self._make_card('echo')

        _update_card_difficulty(card, correct=False, grade=0)
        self.assertEqual(card.difficulty_score, 0.0)
        self.assertEqual(card.difficulty_level, 'Again')
        self.assertEqual(card.total_reviews, 1)
        self.assertEqual(card.correct_reviews, 0)

        _update_card_difficulty(card, correct=True, grade=1)
        self.assertEqual(card.difficulty_score, 0.33)
        self.assertEqual(card.difficulty_level, 'Hard')

        _update_card_difficulty(card, correct=True, grade=2)
        self.assertEqual(card.difficulty_score, 0.67)
        self.assertEqual(card.difficulty_level, 'Good')

        _update_card_difficulty(card, correct=True, grade=3)
        self.assertEqual(card.difficulty_score, 1.0)
        self.assertEqual(card.difficulty_level, 'Easy')

        # Default mapping without explicit grade
        _update_card_difficulty(card, correct=True)
        self.assertEqual(card.difficulty_score, 0.67)
        _update_card_difficulty(card, correct=False)
        self.assertEqual(card.difficulty_score, 0.0)

    def test_filter_semantic_distractors_excludes_similar_prefix_and_substring(self):
        candidates = [
            'apple',       # same word
            'apples',      # substring & prefix
            'application', # same 3-char prefix 'app'
            'banana',      # valid
            'cherry',      # valid
            'dragonfruit', # valid
        ]
        result = _filter_semantic_distractors('apple', candidates)
        self.assertEqual(result, ['banana', 'cherry', 'dragonfruit'])


class StudyEndpointsCharacterizationTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create(email='study_api@example.com')
        cls.other_user = User.objects.create(email='study_other@example.com')
        cls.deck = Deck.objects.create(user=cls.user, name='Core Deck')
        cls.other_deck = Deck.objects.create(user=cls.other_user, name='Other Deck')

    def setUp(self):
        self.client.force_login(self.user)
        self.cards = []
        for idx, (word, cefr, audio) in enumerate([
            ('resilient', 'C1', 'https://dictionary.cambridge.org/a.mp3'),
            ('ubiquitous', 'C1', ''),
            ('meticulous', 'C2', 'https://dictionary.cambridge.org/b.mp3'),
            ('pragmatic', 'B2', ''),
        ]):
            card = Flashcard.objects.create(
                user=self.user,
                deck=self.deck,
                word=word,
                cefr_level=cefr,
                audio_url=audio,
            )
            Definition.objects.create(
                flashcard=card,
                english_definition=f'Def for {word}',
                vietnamese_definition=f'Nghia {idx}',
            )
            self.cards.append(card)

    def test_study_page_renders_and_closes_stale_sessions(self):
        stale = StudySession.objects.create(user=self.user, study_mode='deck')
        resp = self.client.get(reverse('study'))
        self.assertEqual(resp.status_code, 200)
        stale.refresh_from_db()
        self.assertIsNotNone(stale.session_end)

    def test_api_next_question_post_deck_mode_and_payload_shape(self):
        with patch('random.choice', side_effect=lambda seq: seq[0]):
            resp = self.client.post(
                reverse('api_next_question'),
                data=json.dumps({'study_mode': 'decks', 'deck_ids': [self.deck.id], 'seen_card_ids': []}),
                content_type='application/json',
            )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertFalse(body['done'])
        q = body['question']
        self.assertIn(q['type'], ('mc', 'type', 'dictation'))
        for key in ('id', 'word', 'phonetic', 'part_of_speech', 'audio_url', 'definitions', 'cefr_level', 'example_sentence'):
            self.assertIn(key, q)
        self.assertIsNotNone(self.client.session.get('current_study_session_id'))

    def test_api_next_question_random_mode_cefr_filter(self):
        resp = self.client.post(
            reverse('api_next_question'),
            data=json.dumps({'study_mode': 'random', 'cefr_levels': ['B2'], 'seen_card_ids': []}),
            content_type='application/json',
        )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertFalse(body['done'])
        self.assertEqual(body['question']['word'], 'pragmatic')

    def test_api_next_question_favorites_mode(self):
        FavoriteFlashcard.objects.create(user=self.user, flashcard=self.cards[1])
        resp = self.client.post(
            reverse('api_next_question'),
            data=json.dumps({'study_mode': 'favorites', 'seen_card_ids': []}),
            content_type='application/json',
        )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()['question']['word'], 'ubiquitous')

    def test_api_next_question_review_mode_empty_and_populated(self):
        resp_empty = self.client.post(
            reverse('api_next_question'),
            data=json.dumps({'study_mode': 'review', 'seen_card_ids': []}),
            content_type='application/json',
        )
        self.assertEqual(resp_empty.status_code, 200)
        self.assertTrue(resp_empty.json()['done'])
        self.assertTrue(resp_empty.json()['session_completed'])

        IncorrectWordReview.objects.create(
            user=self.user, flashcard=self.cards[0], question_type='type'
        )
        resp = self.client.post(
            reverse('api_next_question'),
            data=json.dumps({'study_mode': 'review', 'seen_card_ids': []}),
            content_type='application/json',
        )
        body = resp.json()
        self.assertFalse(body['done'])
        self.assertEqual(body['question']['word'], 'resilient')
        self.assertEqual(body['question']['type'], 'type')

    def test_api_submit_answer_and_end_session_flow(self):
        # Start a session via next-question
        self.client.post(
            reverse('api_next_question'),
            data=json.dumps({'study_mode': 'decks', 'deck_ids': [self.deck.id]}),
            content_type='application/json',
        )
        card = self.cards[0]

        # Submit wrong answer -> creates IncorrectWordReview and StudySessionAnswer
        resp_wrong = self.client.post(
            reverse('api_submit_answer'),
            data=json.dumps({
                'card_id': card.id,
                'correct': False,
                'response_time': 2.5,
                'question_type': 'type',
                'grade': 0,
            }),
            content_type='application/json',
        )
        self.assertEqual(resp_wrong.status_code, 200)
        self.assertTrue(resp_wrong.json()['success'])
        self.assertEqual(StudySessionAnswer.objects.count(), 1)
        review = IncorrectWordReview.objects.get(user=self.user, flashcard=card, question_type='type')
        self.assertFalse(review.is_resolved)

        # Duplicate submission within 5s is prevented
        resp_dup = self.client.post(
            reverse('api_submit_answer'),
            data=json.dumps({
                'card_id': card.id,
                'correct': True,
                'response_time': 1.0,
                'question_type': 'type',
            }),
            content_type='application/json',
        )
        self.assertTrue(resp_dup.json().get('duplicate_prevented'))
        self.assertEqual(StudySessionAnswer.objects.count(), 1)

        # End session updates DailyStatistics & WeeklyStatistics
        resp_end = self.client.post(reverse('api_end_study_session'))
        self.assertEqual(resp_end.status_code, 200)
        summary = resp_end.json()['session_summary']
        self.assertEqual(summary['total_questions'], 1)
        self.assertEqual(summary['incorrect_answers'], 1)
        self.assertTrue(DailyStatistics.objects.filter(user=self.user, is_study_day=True).exists())
        self.assertTrue(WeeklyStatistics.objects.filter(user=self.user).exists())

    def test_api_submit_answer_rejects_other_users_card(self):
        other_card = Flashcard.objects.create(
            user=self.other_user, deck=self.other_deck, word='secret'
        )
        resp = self.client.post(
            reverse('api_submit_answer'),
            data=json.dumps({'card_id': other_card.id, 'correct': True}),
            content_type='application/json',
        )
        self.assertEqual(resp.status_code, 404)
