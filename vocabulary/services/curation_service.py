"""Favorites and Blacklist curation use-cases."""
from __future__ import annotations

from typing import Any

from django.core.paginator import Paginator
from django.db.models import Q

from core.exceptions import NotFoundError, ValidationError
from vocabulary.models import BlacklistFlashcard, FavoriteFlashcard, Flashcard

VALID_BLACKLIST_SORT_FIELDS = {
    'flashcard__word',
    '-flashcard__word',
    'flashcard__deck__name',
    '-flashcard__deck__name',
    'flashcard__cefr_level',
    '-flashcard__cefr_level',
    'blacklisted_at',
    '-blacklisted_at',
}


def toggle_favorite(user, card_id: int | None) -> dict[str, Any]:
    if not card_id:
        raise ValidationError('Missing card_id')
    try:
        card = Flashcard.objects.get(id=card_id, user=user)
    except Flashcard.DoesNotExist as exc:
        raise NotFoundError('Card not found') from exc

    _fav, created = FavoriteFlashcard.toggle_favorite(user, card)
    return {
        'success': True,
        'is_favorited': created,
        'favorites_count': FavoriteFlashcard.get_user_favorites_count(user),
    }


def get_favorites_count(user) -> int:
    return FavoriteFlashcard.get_user_favorites_count(user)


def check_favorite_status(user, card_ids: list[int]) -> dict[int, bool]:
    if not card_ids:
        raise ValidationError('No card IDs provided')
    favorited = set(
        FavoriteFlashcard.objects.filter(user=user, flashcard_id__in=card_ids)
        .values_list('flashcard_id', flat=True)
    )
    return {cid: cid in favorited for cid in card_ids}


def get_favorites_page(user, page_number: int | str | None, per_page: int = 20) -> dict[str, Any]:
    favorites = FavoriteFlashcard.get_user_favorites(user)
    paginator = Paginator(favorites, per_page)
    return {
        'favorites': paginator.get_page(page_number),
        'total_favorites': paginator.count,
    }


def toggle_blacklist(user, card_id: int | None) -> dict[str, Any]:
    if not card_id:
        raise ValidationError('Card ID is required')
    try:
        card = Flashcard.objects.get(id=card_id, user=user)
    except Flashcard.DoesNotExist as exc:
        raise NotFoundError('Card not found') from exc

    _item, created = BlacklistFlashcard.toggle_blacklist(user, card)
    return {
        'success': True,
        'is_blacklisted': created,
        'blacklist_count': BlacklistFlashcard.get_user_blacklist_count(user),
    }


def check_blacklist_status(user, card_ids: list[int]) -> dict[int, bool]:
    if not card_ids:
        raise ValidationError('No card IDs provided')
    blacklisted = set(
        BlacklistFlashcard.objects.filter(user=user, flashcard_id__in=card_ids)
        .values_list('flashcard_id', flat=True)
    )
    return {cid: cid in blacklisted for cid in card_ids}


def get_all_blacklisted_ids(user) -> list[int]:
    return list(BlacklistFlashcard.objects.filter(user=user).values_list('flashcard_id', flat=True))


def query_blacklist(
    user,
    *,
    search_query: str = '',
    cefr_filter: str = '',
    sort_by: str = '-blacklisted_at',
    page_number: int | str = 1,
    page_size: int = 20,
) -> dict[str, Any]:
    qs = BlacklistFlashcard.objects.filter(user=user).select_related('flashcard', 'flashcard__deck')

    if search_query:
        qs = qs.filter(
            Q(flashcard__word__icontains=search_query) | Q(flashcard__deck__name__icontains=search_query)
        )
    if cefr_filter:
        if cefr_filter == 'N/A':
            qs = qs.filter(Q(flashcard__cefr_level__isnull=True) | Q(flashcard__cefr_level=''))
        else:
            qs = qs.filter(flashcard__cefr_level=cefr_filter)

    if sort_by not in VALID_BLACKLIST_SORT_FIELDS:
        sort_by = '-blacklisted_at'

    paginator = Paginator(qs.order_by(sort_by), page_size)
    page_obj = paginator.get_page(page_number)

    return {
        'items': [
            {
                'id': item.id,
                'flashcard_id': item.flashcard.id,
                'word': item.flashcard.word,
                'deck': item.flashcard.deck.name if item.flashcard.deck else 'N/A',
                'part_of_speech': item.flashcard.part_of_speech or 'N/A',
                'cefr_level': item.flashcard.cefr_level,
                'blacklisted_at': item.blacklisted_at.strftime('%Y-%m-%d %H:%M'),
            }
            for item in page_obj.object_list
        ],
        'pagination': {
            'current_page': page_obj.number,
            'total_pages': paginator.num_pages,
            'has_next': page_obj.has_next(),
            'has_previous': page_obj.has_previous(),
            'total_items': paginator.count,
        },
    }


def bulk_remove_blacklist(user, card_ids: Any) -> int:
    if not isinstance(card_ids, list) or not card_ids:
        raise ValidationError('Invalid or empty card_ids list')
    deleted_count, _ = BlacklistFlashcard.objects.filter(user=user, flashcard_id__in=card_ids).delete()
    return deleted_count
