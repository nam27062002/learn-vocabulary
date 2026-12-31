"""User curation models (favorites and blacklist)."""
from django.conf import settings
from django.db import models

from .flashcard import Flashcard


class FavoriteFlashcard(models.Model):
    """Track user's favorite flashcards for focused study."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='favorite_flashcards')
    flashcard = models.ForeignKey(Flashcard, on_delete=models.CASCADE, related_name='favorited_by')
    favorited_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ['user', 'flashcard']
        ordering = ['-favorited_at']
        indexes = [
            models.Index(fields=['user', 'favorited_at']),
            models.Index(fields=['user', 'flashcard']),
        ]

    def __str__(self):
        return f"{self.user.email} - {self.flashcard.word} (favorited)"

    @classmethod
    def is_favorited(cls, user, flashcard):
        return cls.objects.filter(user=user, flashcard=flashcard).exists()

    @classmethod
    def get_user_favorites_count(cls, user):
        return cls.objects.filter(user=user).count()

    @classmethod
    def get_user_favorites(cls, user):
        return cls.objects.filter(user=user).select_related('flashcard')

    @classmethod
    def toggle_favorite(cls, user, flashcard):
        favorite, created = cls.objects.get_or_create(user=user, flashcard=flashcard)
        if not created:
            favorite.delete()
            return None, False
        return favorite, True


class BlacklistFlashcard(models.Model):
    """Track user's blacklisted flashcards to exclude from study sessions."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='blacklisted_flashcards')
    flashcard = models.ForeignKey(Flashcard, on_delete=models.CASCADE, related_name='blacklisted_by')
    blacklisted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ['user', 'flashcard']
        ordering = ['-blacklisted_at']
        indexes = [
            models.Index(fields=['user', 'blacklisted_at']),
            models.Index(fields=['user', 'flashcard']),
        ]

    def __str__(self):
        return f"{self.user.email} - {self.flashcard.word} (blacklisted)"

    @classmethod
    def is_blacklisted(cls, user, flashcard):
        return cls.objects.filter(user=user, flashcard=flashcard).exists()

    @classmethod
    def get_user_blacklist_count(cls, user):
        return cls.objects.filter(user=user).count()

    @classmethod
    def get_user_blacklist(cls, user):
        return cls.objects.filter(user=user).select_related('flashcard')

    @classmethod
    def toggle_blacklist(cls, user, flashcard):
        blacklist, created = cls.objects.get_or_create(user=user, flashcard=flashcard)
        if not created:
            blacklist.delete()
            return None, False
        return blacklist, True
