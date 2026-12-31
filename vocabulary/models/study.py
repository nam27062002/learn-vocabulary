"""Study session, answer tracking, and incorrect-word review models."""
from django.conf import settings
from django.db import models
from django.utils import timezone

from vocabulary.domain.statistics import compute_accuracy
from vocabulary.querysets import StudySessionQuerySet

from .deck import Deck
from .flashcard import Flashcard


class StudySession(models.Model):
    """Track individual study sessions with comprehensive metrics."""

    STUDY_MODE_CHOICES = [
        ('deck', 'Deck Study'),
        ('random', 'Random Study'),
        ('favorites', 'Favorites Study'),
        ('spaced_repetition', 'Spaced Repetition'),
    ]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='study_sessions')
    session_start = models.DateTimeField(auto_now_add=True)
    session_end = models.DateTimeField(null=True, blank=True)
    study_mode = models.CharField(max_length=20, choices=STUDY_MODE_CHOICES, default='deck')
    decks_studied = models.ManyToManyField(Deck, blank=True, help_text="Decks included in this session")

    total_questions = models.PositiveIntegerField(default=0)
    correct_answers = models.PositiveIntegerField(default=0)
    incorrect_answers = models.PositiveIntegerField(default=0)
    session_duration_seconds = models.PositiveIntegerField(default=0, help_text="Total session duration in seconds")

    words_studied = models.PositiveIntegerField(default=0, help_text="Unique words encountered in this session")
    average_response_time = models.FloatField(default=0.0, help_text="Average time per question in seconds")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = StudySessionQuerySet.as_manager()

    class Meta:
        ordering = ['-session_start']
        indexes = [
            models.Index(fields=['user', 'session_start']),
            models.Index(fields=['user', 'study_mode']),
        ]

    def __str__(self):
        return f"{self.user.email} - {self.get_study_mode_display()} - {self.session_start.strftime('%Y-%m-%d %H:%M')}"

    @property
    def accuracy_percentage(self):
        if self.total_questions == 0:
            return 0
        return compute_accuracy(self.correct_answers, self.total_questions)

    @property
    def duration_formatted(self):
        if self.session_duration_seconds == 0:
            return "0m 0s"
        minutes = self.session_duration_seconds // 60
        seconds = self.session_duration_seconds % 60
        return f"{minutes}m {seconds}s" if minutes > 0 else f"{seconds}s"

    def end_session(self):
        """Mark session as ended and calculate duration."""
        if not self.session_end:
            self.session_end = timezone.now()
            self.session_duration_seconds = int((self.session_end - self.session_start).total_seconds())
            self.save(update_fields=['session_end', 'session_duration_seconds'])


class StudySessionAnswer(models.Model):
    """Track individual answers within study sessions."""

    session = models.ForeignKey(StudySession, on_delete=models.CASCADE, related_name='answers')
    flashcard = models.ForeignKey(Flashcard, on_delete=models.CASCADE)

    is_correct = models.BooleanField()
    response_time_seconds = models.FloatField(help_text="Time taken to answer in seconds")
    question_type = models.CharField(max_length=20, default='multiple_choice', help_text="Type of question (mc, input, etc.)")

    difficulty_before = models.FloatField(help_text="Card difficulty before this answer")
    difficulty_after = models.FloatField(help_text="Card difficulty after this answer")

    answered_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['answered_at']
        indexes = [
            models.Index(fields=['session', 'answered_at']),
            models.Index(fields=['flashcard', 'is_correct']),
        ]

    def __str__(self):
        status = "✓" if self.is_correct else "✗"
        return f"{status} {self.flashcard.word} - {self.response_time_seconds:.1f}s"


class IncorrectWordReview(models.Model):
    """Track words that users answered incorrectly for review purposes."""

    QUESTION_TYPE_CHOICES = [
        ('mc', 'Multiple Choice'),
        ('type', 'Input Mode'),
        ('dictation', 'Dictation Mode'),
    ]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='incorrect_words')
    flashcard = models.ForeignKey(Flashcard, on_delete=models.CASCADE, related_name='incorrect_reviews')
    question_type = models.CharField(max_length=10, choices=QUESTION_TYPE_CHOICES)
    error_count = models.PositiveIntegerField(default=1, help_text="Number of times answered incorrectly in this question type")
    first_error_date = models.DateTimeField(auto_now_add=True)
    last_error_date = models.DateTimeField(auto_now=True)
    is_resolved = models.BooleanField(default=False, help_text="True when answered correctly in this question type")
    resolved_date = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = ['user', 'flashcard', 'question_type']
        ordering = ['-last_error_date']
        indexes = [
            models.Index(fields=['user', 'is_resolved']),
            models.Index(fields=['user', 'question_type', 'is_resolved']),
        ]

    def __str__(self):
        return f"{self.user.email} - {self.flashcard.word} ({self.get_question_type_display()})"

    def mark_resolved(self):
        self.is_resolved = True
        self.resolved_date = timezone.now()
        self.save()

    def add_error(self):
        self.error_count += 1
        self.last_error_date = timezone.now()
        if self.is_resolved:
            self.is_resolved = False
            self.resolved_date = None
        self.save()
