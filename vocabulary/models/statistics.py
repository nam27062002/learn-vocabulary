"""Daily and weekly aggregated statistics models."""
from django.conf import settings
from django.db import models

from vocabulary.domain.statistics import compute_accuracy, format_duration_minutes


class DailyStatistics(models.Model):
    """Aggregate daily statistics for users."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='daily_stats')
    date = models.DateField()

    total_study_time_seconds = models.PositiveIntegerField(default=0)
    total_questions_answered = models.PositiveIntegerField(default=0)
    correct_answers = models.PositiveIntegerField(default=0)
    incorrect_answers = models.PositiveIntegerField(default=0)
    unique_words_studied = models.PositiveIntegerField(default=0)

    study_sessions_count = models.PositiveIntegerField(default=0)
    average_session_duration = models.FloatField(default=0.0, help_text="Average session duration in seconds")
    new_cards_created = models.PositiveIntegerField(default=0)
    is_study_day = models.BooleanField(default=False, help_text="True if user studied on this day")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ['user', 'date']
        ordering = ['-date']
        indexes = [
            models.Index(fields=['user', 'date']),
            models.Index(fields=['user', 'is_study_day']),
        ]

    def __str__(self):
        return f"{self.user.email} - {self.date} - {self.total_questions_answered} questions"

    @property
    def accuracy_percentage(self):
        if self.total_questions_answered == 0:
            return 0
        return compute_accuracy(self.correct_answers, self.total_questions_answered)

    @property
    def study_time_formatted(self):
        return format_duration_minutes(self.total_study_time_seconds, zero_label='0m')


class WeeklyStatistics(models.Model):
    """Aggregate weekly statistics for users."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='weekly_stats')
    year = models.PositiveIntegerField()
    week_number = models.PositiveIntegerField(help_text="ISO week number (1-53)")
    week_start_date = models.DateField()

    total_study_time_seconds = models.PositiveIntegerField(default=0)
    total_questions_answered = models.PositiveIntegerField(default=0)
    correct_answers = models.PositiveIntegerField(default=0)
    incorrect_answers = models.PositiveIntegerField(default=0)
    unique_words_studied = models.PositiveIntegerField(default=0)

    study_sessions_count = models.PositiveIntegerField(default=0)
    study_days_count = models.PositiveIntegerField(default=0, help_text="Number of days studied this week")
    new_cards_created = models.PositiveIntegerField(default=0)
    weekly_goal_met = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ['user', 'year', 'week_number']
        ordering = ['-year', '-week_number']
        indexes = [
            models.Index(fields=['user', 'year', 'week_number']),
            models.Index(fields=['user', 'week_start_date']),
        ]

    def __str__(self):
        return f"{self.user.email} - Week {self.week_number}/{self.year} - {self.total_questions_answered} questions"

    @property
    def accuracy_percentage(self):
        if self.total_questions_answered == 0:
            return 0
        return compute_accuracy(self.correct_answers, self.total_questions_answered)

    @property
    def study_time_formatted(self):
        return format_duration_minutes(self.total_study_time_seconds, zero_label='0h')

    @property
    def consistency_percentage(self):
        return round((self.study_days_count / 7) * 100, 1)
