"""Reusable ORM QuerySets for vocabulary aggregates."""
from __future__ import annotations

from django.db import models
from django.db.models import Count, Q


class DeckQuerySet(models.QuerySet):
    def for_user(self, user):
        return self.filter(user=user)

    def with_card_counts(self):
        return self.annotate(card_count=Count('flashcards'))


class FlashcardQuerySet(models.QuerySet):
    def for_user(self, user):
        return self.filter(user=user)

    def with_definitions(self):
        return self.prefetch_related('definitions')

    def with_deck(self):
        return self.select_related('deck')

    def excluding_blacklisted(self, user):
        return self.exclude(blacklisted_by__user=user)

    def missing_audio(self):
        return self.filter(Q(audio_url__isnull=True) | Q(audio_url=''))


class StudySessionQuerySet(models.QuerySet):
    def for_user(self, user):
        return self.filter(user=user)

    def completed(self):
        return self.filter(session_end__isnull=False)

    def incomplete(self):
        return self.filter(session_end__isnull=True)
