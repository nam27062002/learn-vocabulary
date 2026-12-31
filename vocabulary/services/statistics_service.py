"""Statistics aggregation, streak calculation, and dashboard data use-cases."""
from __future__ import annotations

from datetime import date, datetime, time as dt_time, timedelta
from typing import Any

from django.core.cache import cache
from django.db.models import Avg, Count, Q, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone

from core.cache import CacheKeys, get_timeout
from vocabulary.domain.statistics import build_daily_chart_series, calculate_streak, compute_accuracy
from vocabulary.models import (
    DailyStatistics,
    Deck,
    Flashcard,
    StudySession,
    StudySessionAnswer,
    WeeklyStatistics,
)


def create_study_session(user, study_mode: str = 'deck', deck_ids: list[int] | None = None) -> StudySession:
    session = StudySession.objects.create(user=user, study_mode=study_mode)
    if deck_ids and study_mode == 'deck':
        decks = Deck.objects.filter(id__in=deck_ids, user=user)
        session.decks_studied.set(decks)
    return session


def record_answer(
    session: StudySession,
    flashcard: Flashcard,
    is_correct: bool,
    response_time_seconds: float,
    question_type: str = 'multiple_choice',
    difficulty_after: float | None = None,
    difficulty_before_override: float | None = None,
) -> StudySessionAnswer:
    difficulty_before = (
        difficulty_before_override if difficulty_before_override is not None else flashcard.difficulty_score
    )
    resolved_after = difficulty_after if difficulty_after is not None else flashcard.difficulty_score

    answer = StudySessionAnswer.objects.create(
        session=session,
        flashcard=flashcard,
        is_correct=is_correct,
        response_time_seconds=response_time_seconds,
        question_type=question_type,
        difficulty_before=difficulty_before if difficulty_before is not None else 0.0,
        difficulty_after=resolved_after if resolved_after is not None else 0.0,
    )

    session.total_questions += 1
    if is_correct:
        session.correct_answers += 1
    else:
        session.incorrect_answers += 1

    if session.total_questions == 1:
        session.average_response_time = response_time_seconds
    else:
        total_time = session.average_response_time * (session.total_questions - 1) + response_time_seconds
        session.average_response_time = total_time / session.total_questions

    session.words_studied = (
        StudySessionAnswer.objects.filter(session=session).values('flashcard').distinct().count()
    )
    session.save(update_fields=[
        'total_questions', 'correct_answers', 'incorrect_answers',
        'average_response_time', 'words_studied',
    ])
    return answer


def end_study_session(session: StudySession) -> StudySession:
    session.end_session()
    local_start = timezone.localtime(session.session_start)
    update_daily_statistics(session.user, local_start.date())
    update_weekly_statistics(session.user, local_start.date())
    return session


def update_daily_statistics(user, target_date: date) -> DailyStatistics:
    daily_stat, _created = DailyStatistics.objects.get_or_create(
        user=user,
        date=target_date,
        defaults={
            'is_study_day': False,
            'total_study_time_seconds': 0,
            'total_questions_answered': 0,
            'correct_answers': 0,
            'incorrect_answers': 0,
            'unique_words_studied': 0,
            'study_sessions_count': 0,
            'average_session_duration': 0.0,
            'new_cards_created': 0,
        },
    )

    local_tz = timezone.get_current_timezone()
    day_start = timezone.make_aware(datetime.combine(target_date, dt_time.min), local_tz)
    day_end = timezone.make_aware(datetime.combine(target_date, dt_time.max), local_tz)
    sessions = StudySession.objects.for_user(user).completed().filter(
        session_start__range=(day_start, day_end),
    )

    if sessions.exists():
        # Keep aggregate free of JOINs so Sum/Count are not multiplied by answer rows (Bug B18)
        session_stats = sessions.aggregate(
            total_time=Sum('session_duration_seconds'),
            total_questions=Sum('total_questions'),
            total_correct=Sum('correct_answers'),
            total_incorrect=Sum('incorrect_answers'),
            session_count=Count('id'),
            avg_duration=Avg('session_duration_seconds'),
        )
        unique_words = (
            StudySessionAnswer.objects.filter(session__in=sessions)
            .values('flashcard_id')
            .distinct()
            .count()
        )
        new_cards = Flashcard.objects.for_user(user).filter(created_at__range=(day_start, day_end)).count()

        daily_stat.is_study_day = True
        daily_stat.total_study_time_seconds = session_stats['total_time'] or 0
        daily_stat.total_questions_answered = session_stats['total_questions'] or 0
        daily_stat.correct_answers = session_stats['total_correct'] or 0
        daily_stat.incorrect_answers = session_stats['total_incorrect'] or 0
        daily_stat.unique_words_studied = unique_words
        daily_stat.study_sessions_count = session_stats['session_count'] or 0
        daily_stat.average_session_duration = session_stats['avg_duration'] or 0.0
        daily_stat.new_cards_created = new_cards
        daily_stat.save()

    return daily_stat


def update_weekly_statistics(user, target_date: date) -> WeeklyStatistics:
    year, week_number, _ = target_date.isocalendar()
    week_start = target_date - timedelta(days=target_date.weekday())

    weekly_stat, _created = WeeklyStatistics.objects.get_or_create(
        user=user,
        year=year,
        week_number=week_number,
        defaults={
            'week_start_date': week_start,
            'total_study_time_seconds': 0,
            'total_questions_answered': 0,
            'correct_answers': 0,
            'incorrect_answers': 0,
            'unique_words_studied': 0,
            'study_sessions_count': 0,
            'study_days_count': 0,
            'new_cards_created': 0,
            'weekly_goal_met': False,
        },
    )

    week_end = week_start + timedelta(days=6)
    daily_stats = DailyStatistics.objects.filter(user=user, date__range=[week_start, week_end])
    if daily_stats.exists():
        week_stats = daily_stats.aggregate(
            total_time=Sum('total_study_time_seconds'),
            total_questions=Sum('total_questions_answered'),
            total_correct=Sum('correct_answers'),
            total_incorrect=Sum('incorrect_answers'),
            total_sessions=Sum('study_sessions_count'),
            study_days=Count('id', filter=Q(is_study_day=True)),
            unique_words=Sum('unique_words_studied'),
            new_cards=Sum('new_cards_created'),
        )
        weekly_stat.total_study_time_seconds = week_stats['total_time'] or 0
        weekly_stat.total_questions_answered = week_stats['total_questions'] or 0
        weekly_stat.correct_answers = week_stats['total_correct'] or 0
        weekly_stat.incorrect_answers = week_stats['total_incorrect'] or 0
        weekly_stat.study_sessions_count = week_stats['total_sessions'] or 0
        weekly_stat.study_days_count = week_stats['study_days'] or 0
        weekly_stat.unique_words_studied = week_stats['unique_words'] or 0
        weekly_stat.new_cards_created = week_stats['new_cards'] or 0
        weekly_stat.weekly_goal_met = (
            weekly_stat.study_days_count >= 5 or weekly_stat.total_questions_answered >= 100
        )
        weekly_stat.save()

    return weekly_stat


def get_study_streak(user, end_date: date | None = None) -> int:
    if end_date is None:
        end_date = timezone.localdate()
    study_dates = DailyStatistics.objects.filter(
        user=user,
        is_study_day=True,
        date__lte=end_date,
    ).values_list('date', flat=True)
    return calculate_streak(study_dates, end_date)


def get_user_statistics_summary(user, days: int = 30) -> dict[str, Any]:
    end_date = timezone.localdate()
    start_date = end_date - timedelta(days=days - 1)

    summary = DailyStatistics.objects.filter(
        user=user, date__range=[start_date, end_date]
    ).aggregate(
        total_study_time=Sum('total_study_time_seconds'),
        total_questions=Sum('total_questions_answered'),
        total_correct=Sum('correct_answers'),
        total_incorrect=Sum('incorrect_answers'),
        total_sessions=Sum('study_sessions_count'),
        study_days=Count('id', filter=Q(is_study_day=True)),
        unique_words=Sum('unique_words_studied'),
        new_cards=Sum('new_cards_created'),
    )

    total_cards = Flashcard.objects.for_user(user).count()
    current_streak = get_study_streak(user)
    study_days_count = summary['study_days'] or 0
    total_q = summary['total_questions'] or 0
    total_correct = summary['total_correct'] or 0
    total_time = summary['total_study_time'] or 0

    return {
        'period_days': days,
        'total_study_time_seconds': total_time,
        'total_study_time_hours': round(total_time / 3600, 1) if total_time > 0 else 0,
        'total_questions_answered': total_q,
        'correct_answers': total_correct,
        'incorrect_answers': summary['total_incorrect'] or 0,
        'accuracy_percentage': compute_accuracy(total_correct, total_q),
        'study_sessions_count': summary['total_sessions'] or 0,
        'study_days_count': study_days_count,
        'unique_words_studied': summary['unique_words'] or 0,
        'new_cards_created': summary['new_cards'] or 0,
        'total_cards': total_cards,
        'current_streak': current_streak,
        'avg_daily_questions': round(total_q / study_days_count, 1) if study_days_count else 0,
        'avg_daily_time_seconds': round(total_time / study_days_count, 1) if study_days_count else 0,
        'consistency_percentage': round((study_days_count / days) * 100, 1),
    }


def get_statistics_page_data(user, period_raw: str = '30') -> dict[str, Any]:
    try:
        period_days = int(period_raw)
    except (ValueError, TypeError):
        period_days = 30

    stats_summary = get_user_statistics_summary(user, period_days)
    end_date = timezone.localdate()
    start_date = end_date - timedelta(days=period_days - 1)
    daily_stats = DailyStatistics.objects.filter(
        user=user, date__range=[start_date, end_date]
    ).order_by('date')
    stats_by_date = {
        s.date: {
            'total_study_time_seconds': s.total_study_time_seconds,
            'total_questions_answered': s.total_questions_answered,
            'accuracy_percentage': s.accuracy_percentage,
        }
        for s in daily_stats
    }
    chart = build_daily_chart_series(start_date, end_date, stats_by_date)

    deck_data = Deck.objects.for_user(user).with_card_counts().order_by('-card_count')
    recent_sessions = StudySession.objects.for_user(user).completed().order_by('-session_start')[:10]
    weekly_stats = list(WeeklyStatistics.objects.filter(user=user).order_by('-year', '-week_number')[:12])
    weekly_stats.reverse()

    return {
        'period_days': period_days,
        'current_period': period_raw,
        'stats_summary': stats_summary,
        'recent_sessions': recent_sessions,
        'chart': chart,
        'weekly_labels': [f'W{w.week_number}' for w in weekly_stats],
        'weekly_consistency': [w.consistency_percentage for w in weekly_stats],
        'deck_labels': [d.name for d in deck_data],
        'deck_counts': [d.card_count for d in deck_data],
    }


def get_dashboard_data(user) -> dict[str, Any]:
    user_cards = Flashcard.objects.for_user(user)
    cache_key = CacheKeys.DASHBOARD_BASIC_STATS.format(user_id=user.id)
    basic_stats = cache.get(cache_key)
    if basic_stats is None:
        total_cards = user_cards.count()
        recent_cards = user_cards.filter(created_at__gte=timezone.now() - timedelta(days=7)).count()
        basic_stats = {'total_cards': total_cards, 'recent_cards': recent_cards}
        cache.set(cache_key, basic_stats, get_timeout('dashboard_stats', 300))

    total_cards = basic_stats['total_cards']
    recent_cards = basic_stats['recent_cards']
    progress_percentage = min((recent_cards / 50) * 100, 100)
    latest_cards = user_cards.with_definitions().order_by('-created_at')[:6]

    today = timezone.localdate()
    start_day = today - timedelta(days=6)
    local_tz = timezone.get_current_timezone()
    range_start = timezone.make_aware(datetime.combine(start_day, dt_time.min), local_tz)
    counts_by_day = {
        row['day']: row['count']
        for row in (
            user_cards.filter(created_at__gte=range_start)
            .annotate(day=TruncDate('created_at', tzinfo=local_tz))
            .values('day')
            .annotate(count=Count('id'))
        )
    }
    daily_stats = [
        {
            'date': (start_day + timedelta(days=offset)).strftime('%d/%m'),
            'count': counts_by_day.get(start_day + timedelta(days=offset), 0),
        }
        for offset in range(7)
    ]

    due_cards = (
        user_cards.excluding_blacklisted(user)
        .filter(Q(last_seen_date__isnull=True) | ~Q(last_seen_date=today) | Q(times_seen_today__lt=5))
        .count()
    )
    studied_today = (
        DailyStatistics.objects.filter(user=user, date=today)
        .values_list('total_questions_answered', flat=True)
        .first()
        or 0
    )
    study_dates = set(
        DailyStatistics.objects.filter(user=user, is_study_day=True).values_list('date', flat=True)
    )
    current_streak = calculate_streak(study_dates, today)
    decks = list(Deck.objects.for_user(user).order_by('name').values('id', 'name'))

    return {
        'total_cards': total_cards,
        'recent_cards': recent_cards,
        'latest_cards': latest_cards,
        'daily_stats': daily_stats,
        'progress_percentage': progress_percentage,
        'due_cards': due_cards,
        'studied_today': studied_today,
        'current_streak': current_streak,
        'decks': decks,
    }
