"""Deck aggregate model."""
from django.conf import settings
from django.db import models

from vocabulary.querysets import DeckQuerySet


class Deck(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='decks')
    name = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    objects = DeckQuerySet.as_manager()

    def __str__(self):
        return self.name

    class Meta:
        ordering = ['-created_at']
        unique_together = ['user', 'name']
        indexes = [
            models.Index(fields=['user', 'created_at']),
            models.Index(fields=['user', 'name']),
        ]
