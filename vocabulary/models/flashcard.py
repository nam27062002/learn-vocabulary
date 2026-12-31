"""Flashcard and Definition aggregate models."""
import os

from django.conf import settings
from django.db import models

from vocabulary.domain.cefr import classify_word, get_level_info
from vocabulary.domain.difficulty import difficulty_label
from vocabulary.domain.statistics import compute_accuracy
from vocabulary.querysets import FlashcardQuerySet

from .deck import Deck


class Flashcard(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='flashcards')
    deck = models.ForeignKey(Deck, on_delete=models.CASCADE, related_name='flashcards', null=True, blank=True)
    word = models.CharField(max_length=255)
    phonetic = models.CharField(max_length=100, blank=True, null=True, help_text="Phonetic transcription (e.g., /rɪˈzɪliənt/)")
    part_of_speech = models.CharField(max_length=50, blank=True, null=True)
    audio_url = models.URLField(max_length=500, blank=True, null=True)
    image = models.ImageField(upload_to='flashcard_images/', blank=True, null=True)
    related_image_url = models.URLField(max_length=500, blank=True, null=True, help_text="Auto-fetched related image URL")
    general_synonyms = models.TextField(blank=True, null=True, help_text="Comma-separated list of general synonyms")
    general_antonyms = models.TextField(blank=True, null=True, help_text="Comma-separated list of general antonyms")
    last_reviewed = models.DateTimeField(blank=True, null=True, help_text="Last time card was reviewed")

    # Difficulty-based system fields
    times_seen_today = models.PositiveIntegerField(default=0, help_text="Number of times seen today (reset daily)")
    last_seen_date = models.DateField(blank=True, null=True, help_text="Last date this card was shown")
    difficulty_score = models.FloatField(default=None, null=True, blank=True, help_text="Difficulty level: 0.0=Again, 0.33=Hard, 0.67=Good, 1.0=Easy")
    total_reviews = models.PositiveIntegerField(default=0, help_text="Total number of times reviewed")
    correct_reviews = models.PositiveIntegerField(default=0, help_text="Number of correct reviews")

    # CEFR level classification
    cefr_level = models.CharField(max_length=2, blank=True, null=True, help_text="CEFR level (A1, A2, B1, B2, C1, C2)")
    cefr_level_auto = models.BooleanField(default=False, help_text="Whether CEFR level was automatically determined")

    example_sentence = models.TextField(blank=True, null=True, help_text="Example sentence showing word in context")
    example_source = models.CharField(max_length=10, blank=True, null=True, help_text="Source: 'cambridge', 'llm', or 'manual'")

    created_at = models.DateTimeField(auto_now_add=True)

    objects = FlashcardQuerySet.as_manager()

    def __str__(self):
        return self.word

    @property
    def difficulty_level(self):
        """Return user-friendly difficulty level based on difficulty_score."""
        return difficulty_label(self.difficulty_score)

    @property
    def accuracy_percentage(self):
        """Return accuracy as a percentage."""
        if self.total_reviews == 0:
            return 0
        return compute_accuracy(self.correct_reviews, self.total_reviews)

    @property
    def cefr_level_info(self):
        """Return CEFR level information including color and description."""
        return get_level_info(self.cefr_level)

    def update_cefr_level(self, save=True):
        """Update CEFR level using pure domain classifier (no service import)."""
        level = classify_word(self.word)
        if level:
            self.cefr_level = level
            self.cefr_level_auto = True
            if save:
                self.save(update_fields=['cefr_level', 'cefr_level_auto'])
            return True
        return False

    def save(self, *args, **kwargs):
        # Remove previous image file when updating with a new image
        if self.pk:
            try:
                old_image = Flashcard.objects.get(pk=self.pk).image
                if old_image and old_image != self.image:
                    if os.path.isfile(old_image.path):
                        os.remove(old_image.path)
            except Flashcard.DoesNotExist:
                pass
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        # Remove image file from disk before deleting record
        if self.image:
            if os.path.isfile(self.image.path):
                os.remove(self.image.path)
        super().delete(*args, **kwargs)

    class Meta:
        ordering = ['word']
        unique_together = ['user', 'word']  # Each user cannot have duplicate words
        indexes = [
            models.Index(fields=['user', 'word']),
            models.Index(fields=['user', 'deck']),
            models.Index(fields=['user', 'last_seen_date']),
            models.Index(fields=['user', 'difficulty_score']),
            models.Index(fields=['user', 'times_seen_today']),
            models.Index(fields=['user', 'created_at']),
            models.Index(fields=['difficulty_score', 'times_seen_today']),
            models.Index(fields=['last_seen_date', 'times_seen_today']),
        ]


class Definition(models.Model):
    flashcard = models.ForeignKey(Flashcard, related_name='definitions', on_delete=models.CASCADE)
    english_definition = models.TextField()
    vietnamese_definition = models.TextField()
    definition_synonyms = models.TextField(blank=True, null=True, help_text="Comma-separated list of synonyms for this definition")
    definition_antonyms = models.TextField(blank=True, null=True, help_text="Comma-separated list of antonyms for this definition")

    class Meta:
        indexes = [
            models.Index(fields=['flashcard']),
        ]

    def __str__(self):
        return f"{self.flashcard.word} - {self.english_definition[:50]}..."
