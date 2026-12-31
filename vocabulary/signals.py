"""Django signals to handle cache invalidation when models are modified."""
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from core.cache import (
    invalidate_user_favorites_cache,
    invalidate_user_incorrect_words_cache,
    invalidate_user_stats_cache,
    invalidate_user_study_cache,
)

from .models import FavoriteFlashcard, Flashcard, IncorrectWordReview, StudySession


@receiver([post_save, post_delete], sender=Flashcard)
def invalidate_flashcard_cache(sender, instance, **kwargs):
    """Invalidate user's study cache when flashcards are modified."""
    invalidate_user_study_cache(instance.user_id)


@receiver([post_save, post_delete], sender=FavoriteFlashcard)
def invalidate_favorite_cache(sender, instance, **kwargs):
    """Invalidate user's favorite cache when favorites are modified."""
    invalidate_user_favorites_cache(instance.user_id)


@receiver([post_save, post_delete], sender=IncorrectWordReview)
def invalidate_incorrect_words_cache(sender, instance, **kwargs):
    """Invalidate user's incorrect words cache when modified."""
    invalidate_user_incorrect_words_cache(instance.user_id)


@receiver(post_save, sender=StudySession)
def invalidate_stats_cache_on_session_end(sender, instance, created, **kwargs):
    """Clear statistics cache when a study session ends."""
    if not created and instance.session_end is not None:
        invalidate_user_stats_cache(instance.user_id)
