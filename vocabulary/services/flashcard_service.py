"""Flashcard CRUD, search, and autocomplete use-cases."""
from __future__ import annotations

from typing import Any

from django.db import transaction

from core.exceptions import NotFoundError, ValidationError
from vocabulary.models import Deck, Definition, Flashcard


def check_word_exists(user, word: str) -> bool:
    cleaned = (word or '').strip()
    return Flashcard.objects.filter(user=user, word__iexact=cleaned).exists()


@transaction.atomic
def save_flashcards_batch(user, deck_id: int | str | None, cards_data: list[dict[str, Any]]) -> list[str]:
    """Create or update a batch of flashcards and their definitions atomically."""
    if not deck_id:
        raise ValidationError('Please select a deck.')
    try:
        deck = Deck.objects.get(id=deck_id, user=user)
    except (Deck.DoesNotExist, ValueError, TypeError) as exc:
        raise NotFoundError('Invalid deck.') from exc

    saved_words: list[str] = []
    for card_data in cards_data:
        word = (card_data.get('word') or '').strip()
        if not word:
            continue

        defaults: dict[str, Any] = {
            'phonetic': card_data.get('phonetic'),
            'part_of_speech': card_data.get('part_of_speech'),
            'audio_url': card_data.get('audio_url'),
            'deck': deck,
            'example_sentence': card_data.get('example_sentence') or None,
            'example_source': card_data.get('example_source') or None,
        }
        cefr = (card_data.get('cefr_level') or '').strip()
        if cefr:
            defaults['cefr_level'] = cefr
            defaults['cefr_level_auto'] = True
        if 'image' in card_data:
            defaults['image'] = card_data['image']

        flashcard, _created = Flashcard.objects.update_or_create(
            user=user,
            word=word,
            defaults=defaults,
        )
        if not flashcard.cefr_level:
            flashcard.update_cefr_level(save=True)

        flashcard.definitions.all().delete()
        Definition.objects.create(
            flashcard=flashcard,
            english_definition=card_data.get('english_definition') or '',
            vietnamese_definition=card_data.get('vietnamese_definition') or '',
        )
        saved_words.append(word)

    return saved_words


@transaction.atomic
def update_flashcard(user, payload: dict[str, Any]) -> Flashcard:
    """Update flashcard metadata and definitions atomically without resetting review stats."""
    card_id = payload.get('card_id')
    if not card_id:
        raise ValidationError('Card ID is required')

    try:
        card = Flashcard.objects.get(id=card_id, user=user)
    except Flashcard.DoesNotExist as exc:
        raise NotFoundError('Flashcard not found') from exc

    new_word = payload.get('word', card.word).strip()
    if not new_word:
        raise ValidationError('Word is required')

    if Flashcard.objects.filter(user=user, word__iexact=new_word).exclude(id=card.id).exists():
        raise ValidationError('A card with this word already exists')

    card.word = new_word
    card.phonetic = payload.get('phonetic', card.phonetic or '').strip()
    card.part_of_speech = payload.get('part_of_speech', card.part_of_speech or '').strip()
    card.audio_url = payload.get('audio_url', card.audio_url or '').strip()
    card.related_image_url = payload.get('related_image_url', card.related_image_url or '').strip()
    card.general_synonyms = payload.get('general_synonyms', card.general_synonyms or '').strip()
    card.general_antonyms = payload.get('general_antonyms', card.general_antonyms or '').strip()
    card.save()

    definitions_data = payload.get('definitions', [])
    if definitions_data:
        card.definitions.all().delete()
        for def_data in definitions_data:
            en_def = (def_data.get('english_definition') or '').strip()
            vi_def = (def_data.get('vietnamese_definition') or '').strip()
            if en_def and vi_def:
                Definition.objects.create(
                    flashcard=card,
                    english_definition=en_def,
                    vietnamese_definition=vi_def,
                    definition_synonyms=(def_data.get('definition_synonyms') or '').strip(),
                    definition_antonyms=(def_data.get('definition_antonyms') or '').strip(),
                )
    return card


def delete_flashcard(user, card_id: int | str | None) -> None:
    if not card_id:
        raise ValidationError('Card ID is required')
    try:
        card = Flashcard.objects.get(id=card_id, user=user)
    except Flashcard.DoesNotExist as exc:
        raise NotFoundError('Flashcard not found') from exc
    card.delete()


def _definition_preview(card: Flashcard, max_len: int) -> str:
    first_def = card.definitions.first()
    if not first_def:
        return ''
    text = first_def.english_definition or first_def.vietnamese_definition or ''
    return text[:max_len]


def search_words_in_decks(user, search_word: str) -> dict[str, Any]:
    cleaned = (search_word or '').strip()
    if not cleaned:
        raise ValidationError('Search word is required')

    matching = list(
        Flashcard.objects.for_user(user)
        .filter(word__icontains=cleaned)
        .with_deck()
        .with_definitions()
        .order_by('word')
    )
    if not matching:
        return {
            'success': True,
            'found': False,
            'message': f'Word "{cleaned}" not found in any of your decks.',
            'results': [],
        }

    deck_results: dict[int | None, dict[str, Any]] = {}
    for card in matching:
        deck_id = card.deck.id if card.deck else None
        deck_name = card.deck.name if card.deck else 'No Deck'
        bucket = deck_results.setdefault(
            deck_id,
            {'deck_id': deck_id, 'deck_name': deck_name, 'words': []},
        )
        bucket['words'].append({
            'id': card.id,
            'word': card.word,
            'phonetic': card.phonetic or '',
            'part_of_speech': card.part_of_speech or '',
            'definition_preview': _definition_preview(card, 100),
            'exact_match': card.word.lower() == cleaned.lower(),
        })

    results = list(deck_results.values())
    for entry in results:
        entry['words'].sort(key=lambda item: (not item['exact_match'], item['word'].lower()))

    return {
        'success': True,
        'found': True,
        'search_word': cleaned,
        'total_matches': len(matching),
        'deck_count': len(results),
        'results': results,
    }


def get_word_autocomplete(user, partial_word: str) -> list[dict[str, Any]]:
    cleaned = (partial_word or '').strip()
    if len(cleaned) < 2:
        return []

    base = Flashcard.objects.for_user(user).with_deck().with_definitions()
    starts = list(base.filter(word__istartswith=cleaned).order_by('word')[:5])
    contains = list(base.filter(word__icontains=cleaned).exclude(word__istartswith=cleaned).order_by('word')[:5])

    suggestions: list[dict[str, Any]] = []
    seen: set[str] = set()
    for card in (starts + contains)[:8]:
        lower = card.word.lower()
        if lower in seen:
            continue
        seen.add(lower)
        first_def = card.definitions.first()
        preview = first_def.english_definition[:50] if first_def and first_def.english_definition else ''
        suggestions.append({
            'word': card.word,
            'phonetic': card.phonetic or '',
            'part_of_speech': card.part_of_speech or '',
            'definition_preview': preview,
            'deck_name': card.deck.name if card.deck else 'No Deck',
            'starts_with': lower.startswith(cleaned.lower()),
        })
    return suggestions
