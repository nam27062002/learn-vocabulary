"""Pure statistics calculation helpers (streak, accuracy, duration, chart series)."""
from __future__ import annotations

from collections.abc import Iterable, Mapping
from datetime import date, timedelta
from typing import Any


def compute_accuracy(correct: int, total: int) -> float:
    """Compute rounded accuracy percentage (0.0 - 100.0)."""
    if total <= 0:
        return 0.0
    return round((correct / total) * 100, 1)


def calculate_streak(study_dates: Iterable[date], end_date: date) -> int:
    """Count consecutive study days ending on `end_date`."""
    date_set = set(study_dates)
    streak = 0
    cursor = end_date
    while cursor in date_set:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def build_daily_chart_series(
    start_date: date,
    end_date: date,
    stats_by_date: Mapping[date, Mapping[str, Any]],
) -> dict[str, list[Any]]:
    """Fill every date in [start_date, end_date] with chart arrays (zeros on missing days)."""
    dates: list[str] = []
    study_times: list[float] = []
    questions_answered: list[int] = []
    accuracy_rates: list[float] = []

    cursor = start_date
    while cursor <= end_date:
        dates.append(cursor.strftime('%m/%d'))
        row = stats_by_date.get(cursor)
        if row:
            study_times.append(round(row.get('total_study_time_seconds', 0) / 60, 1))
            questions_answered.append(int(row.get('total_questions_answered', 0)))
            accuracy_rates.append(float(row.get('accuracy_percentage', 0)))
        else:
            study_times.append(0)
            questions_answered.append(0)
            accuracy_rates.append(0)
        cursor += timedelta(days=1)

    return {
        'dates': dates,
        'study_times': study_times,
        'questions_answered': questions_answered,
        'accuracy_rates': accuracy_rates,
    }


def format_duration_minutes(seconds: int, *, zero_label: str = '0m') -> str:
    if seconds <= 0:
        return zero_label
    hours = seconds // 3600
    minutes = (seconds % 3600) // 60
    return f'{hours}h {minutes}m' if hours > 0 else f'{minutes}m'
