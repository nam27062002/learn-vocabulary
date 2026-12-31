"""Deck management use-cases."""
from __future__ import annotations

from typing import Any

from core.exceptions import ConflictError, NotFoundError, ValidationError
from vocabulary.models import Deck, Flashcard


def list_user_decks(user) -> list[dict[str, Any]]:
    return list(Deck.objects.for_user(user).order_by('-created_at').values('id', 'name'))


def list_decks_with_counts(user):
    return Deck.objects.for_user(user).with_card_counts().order_by('-created_at')


def get_deck_detail_context(user, deck_id: int) -> dict[str, Any]:
    try:
        deck = Deck.objects.get(id=deck_id, user=user)
    except Deck.DoesNotExist as exc:
        raise NotFoundError('Deck not found') from exc

    flashcards = Flashcard.objects.filter(deck=deck).with_definitions()
    user_decks = Deck.objects.for_user(user).order_by('id')
    previous_deck = user_decks.filter(id__lt=deck_id).order_by('-id').first()
    next_deck = user_decks.filter(id__gt=deck_id).order_by('id').first()
    total_decks = user_decks.count()
    deck_position = user_decks.filter(id__lte=deck_id).count()

    return {
        'deck': deck,
        'flashcards': flashcards,
        'previous_deck': previous_deck,
        'next_deck': next_deck,
        'deck_position': deck_position,
        'total_decks': total_decks,
        'has_navigation': total_decks > 1,
    }


def create_deck(user, name: str) -> Deck:
    cleaned = (name or '').strip()
    if not cleaned:
        raise ValidationError('Deck name cannot be empty.')
    if Deck.objects.filter(user=user, name__iexact=cleaned).exists():
        raise ConflictError('A deck with this name already exists.')
    return Deck.objects.create(user=user, name=cleaned)


def rename_deck(user, deck_id: int, new_name: str) -> Deck:
    cleaned = (new_name or '').strip()
    if not cleaned:
        raise ValidationError('Deck name is required')
    try:
        deck = Deck.objects.get(id=deck_id, user=user)
    except Deck.DoesNotExist as exc:
        raise NotFoundError('Deck not found') from exc

    if Deck.objects.filter(user=user, name__iexact=cleaned).exclude(id=deck.id).exists():
        raise ValidationError('A deck with this name already exists')

    deck.name = cleaned
    deck.save(update_fields=['name'])
    return deck


def delete_deck(user, deck_id: int) -> str:
    try:
        deck = Deck.objects.get(id=deck_id, user=user)
    except Deck.DoesNotExist as exc:
        raise NotFoundError('Deck not found or you do not have permission to delete it.') from exc

    deck_name = deck.name
    deck.delete()
    return deck_name
