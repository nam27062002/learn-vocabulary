"""Unified cache key registry and invalidation helpers."""
from __future__ import annotations

from django.conf import settings
from django.core.cache import cache
from django.utils import timezone

DEFAULT_CACHE_TIMEOUTS = {
    'flashcard_list': 600,
    'study_session': 300,
    'user_statistics': 1800,
    'deck_info': 900,
    'api_response': 120,
    'incorrect_words': 300,
    'favorites': 600,
    'dashboard_stats': 300,
    'generated_image': 60 * 60 * 24 * 7,
}


def get_timeout(name: str, default: int = 300) -> int:
    timeouts = getattr(settings, 'CACHE_TIMEOUTS', DEFAULT_CACHE_TIMEOUTS)
    return timeouts.get(name, DEFAULT_CACHE_TIMEOUTS.get(name, default))


class CacheKeys:
    """Single source of truth for cache key templates."""

    DASHBOARD_BASIC_STATS = "user:{user_id}:dashboard_basic_stats"
    USER_FAVORITES = "user:{user_id}:favorites"
    USER_INCORRECT_WORDS = "user:{user_id}:incorrect_words"
    USER_STATISTICS = "user:{user_id}:stats:{period}:{date}"
    CAMBRIDGE_WORD = "cambridge_word:{word}"
    LLM_TRANSLATION = "llm_translation:{word}:{def_hash}"
    AI_WORD_EXAMPLES = "ai_word_examples:{word}"
    VSTEP_SUGGESTIONS = "vstep_suggestions:{words_hash}"
    AI_WORD_IMAGE = "ai_word_image:{word}"
    AUDIO_PROXY = "audio_proxy_v2:{url}"
    CEFR_WORDLIST = "cefr_wordlist_data"


def invalidate_user_study_cache(user_id: int) -> None:
    """Invalidate study and dashboard caches when a user's flashcards change."""
    cache.delete_many([
        CacheKeys.DASHBOARD_BASIC_STATS.format(user_id=user_id),
        CacheKeys.USER_FAVORITES.format(user_id=user_id),
        CacheKeys.USER_INCORRECT_WORDS.format(user_id=user_id),
        # Legacy key cleanup for backward compatibility with existing entries
        f"user_{user_id}_dashboard_basic_stats",
        f"user_{user_id}_favorites",
        f"user_{user_id}_incorrect_words",
    ])


def invalidate_user_favorites_cache(user_id: int) -> None:
    cache.delete_many([
        CacheKeys.USER_FAVORITES.format(user_id=user_id),
        f"user_{user_id}_favorites",
    ])


def invalidate_user_incorrect_words_cache(user_id: int) -> None:
    cache.delete_many([
        CacheKeys.USER_INCORRECT_WORDS.format(user_id=user_id),
        f"user_{user_id}_incorrect_words",
    ])


def invalidate_user_stats_cache(user_id: int) -> None:
    today_str = timezone.localdate().isoformat()
    keys = [
        CacheKeys.USER_STATISTICS.format(user_id=user_id, period=period, date=today_str)
        for period in ('7', '30', '90', '365')
    ]
    cache.delete_many(keys)
