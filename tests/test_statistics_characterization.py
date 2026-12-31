"""Characterization tests for statistics aggregation, streak, dashboard, and statistics page."""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from vocabulary.models import DailyStatistics, Deck, Flashcard, WeeklyStatistics
from vocabulary.services.statistics_service import (
    create_study_session,
    end_study_session,
    get_study_streak,
    get_user_statistics_summary,
    record_answer,
)

User = get_user_model()


class StatisticsCharacterizationTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create(email='stats_user@example.com')
        cls.deck = Deck.objects.create(user=cls.user, name='Stats Deck')
        cls.card1 = Flashcard.objects.create(user=cls.user, deck=cls.deck, word='alpha')
        cls.card2 = Flashcard.objects.create(user=cls.user, deck=cls.deck, word='beta')

    def setUp(self):
        self.client.force_login(self.user)

    def test_session_end_populates_daily_and_weekly_stats(self):
        session = create_study_session(self.user, study_mode='deck', deck_ids=[self.deck.id])
        record_answer(session, self.card1, True, 2.0, 'type', difficulty_after=0.67, difficulty_before_override=0.0)
        record_answer(session, self.card2, False, 4.0, 'mc', difficulty_after=0.0, difficulty_before_override=0.33)
        end_study_session(session)

        today = timezone.localtime(session.session_start).date()
        daily = DailyStatistics.objects.get(user=self.user, date=today)
        self.assertTrue(daily.is_study_day)
        self.assertEqual(daily.total_questions_answered, 2)
        self.assertEqual(daily.correct_answers, 1)
        self.assertEqual(daily.incorrect_answers, 1)
        self.assertEqual(daily.study_sessions_count, 1)
        self.assertEqual(daily.unique_words_studied, 2)
        self.assertEqual(daily.accuracy_percentage, 50.0)

        year, week_num, _ = today.isocalendar()
        weekly = WeeklyStatistics.objects.get(user=self.user, year=year, week_number=week_num)
        self.assertEqual(weekly.total_questions_answered, 2)
        self.assertEqual(weekly.study_days_count, 1)

    def test_get_study_streak_counts_consecutive_study_days(self):
        today = timezone.now().date()
        for offset in (0, 1, 2):
            DailyStatistics.objects.create(
                user=self.user,
                date=today - timedelta(days=offset),
                is_study_day=True,
                total_questions_answered=5,
            )
        # Gap on day 3, then study on day 4 should not extend streak
        DailyStatistics.objects.create(
            user=self.user,
            date=today - timedelta(days=4),
            is_study_day=True,
            total_questions_answered=5,
        )
        self.assertEqual(get_study_streak(self.user, end_date=today), 3)

    def test_get_user_statistics_summary_and_statistics_page(self):
        today = timezone.now().date()
        DailyStatistics.objects.create(
            user=self.user,
            date=today,
            is_study_day=True,
            total_study_time_seconds=600,
            total_questions_answered=10,
            correct_answers=8,
            incorrect_answers=2,
            unique_words_studied=5,
            study_sessions_count=1,
        )
        summary = get_user_statistics_summary(self.user, days=30)
        self.assertEqual(summary['total_questions_answered'], 10)
        self.assertEqual(summary['accuracy_percentage'], 80.0)
        self.assertEqual(summary['total_cards'], 2)
        self.assertEqual(summary['current_streak'], 1)

        resp = self.client.get(reverse('statistics') + '?period=7')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.context['period_days'], 7)

    def test_dashboard_page_renders_counts(self):
        resp = self.client.get(reverse('dashboard'))
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.context['total_cards'], 2)
        self.assertEqual(len(resp.context['daily_stats']), 7)
