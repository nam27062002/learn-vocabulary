"""Audio fetching, selection, and proxying use-cases."""
from __future__ import annotations

import logging
import re
from typing import Any
from urllib.parse import unquote, urlparse

from django.core.cache import cache

from core.cache import CacheKeys
from core.exceptions import AppError, ExternalServiceError, NotFoundError, ValidationError
from core.integrations.cambridge import CambridgeClient
from core.integrations.ports import AudioProvider
from core.integrations.tts import GoogleTTSClient
from vocabulary.models import Deck, Flashcard

logger = logging.getLogger(__name__)

ALLOWED_PROXY_HOSTS = {'dictionary.cambridge.org', 'www.dictionary.cambridge.org'}
MAX_PROXY_AUDIO_BYTES = 5_000_000


def fetch_missing_audio_for_deck(
    user,
    deck_id: int | None,
    *,
    audio_provider: AudioProvider | None = None,
) -> dict[str, Any]:
    try:
        deck = Deck.objects.get(id=deck_id, user=user)
    except Deck.DoesNotExist as exc:
        raise NotFoundError('Deck not found') from exc

    missing_cards = list(deck.flashcards.missing_audio())
    if not missing_cards:
        return {
            'success': True,
            'message': 'No cards need audio fetching',
            'updated_count': 0,
            'total_processed': 0,
            'words_processed': [],
        }

    provider = audio_provider or CambridgeClient()
    updated_count = 0
    processed: list[dict[str, Any]] = []

    for card in missing_cards:
        try:
            url = provider.fetch_audio_url(card.word)
            if url:
                card.audio_url = url
                card.save(update_fields=['audio_url'])
                updated_count += 1
                processed.append({'word': card.word, 'found': True, 'url': url})
            else:
                processed.append({'word': card.word, 'found': False, 'url': None})
        except Exception as exc:
            logger.error("Error fetching audio for word '%s': %s", card.word, exc)
            processed.append({'word': card.word, 'found': False, 'error': str(exc)})

    return {
        'success': True,
        'updated_count': updated_count,
        'total_processed': len(processed),
        'words_processed': processed,
    }


def fetch_audio_for_card(
    user,
    card_id: int | None,
    *,
    audio_provider: AudioProvider | None = None,
) -> dict[str, Any]:
    try:
        card = Flashcard.objects.get(id=card_id, user=user)
    except Flashcard.DoesNotExist as exc:
        raise NotFoundError('Flashcard not found') from exc

    provider = audio_provider or CambridgeClient()
    url = provider.fetch_audio_url(card.word)
    if not url:
        return {'success': False, 'error': 'No audio found for this word', 'word': card.word}

    card.audio_url = url
    card.save(update_fields=['audio_url'])
    return {'success': True, 'audio_url': url, 'word': card.word}


def fetch_enhanced_audio_options(
    user,
    card_id: int | None,
    word: str | None,
    *,
    audio_provider: AudioProvider | None = None,
) -> dict[str, Any]:
    if not card_id:
        raise ValidationError('Card ID is required')
    if not word:
        raise ValidationError('Word is required')

    try:
        card = Flashcard.objects.get(id=card_id, user=user)
    except Flashcard.DoesNotExist as exc:
        raise NotFoundError('Flashcard not found') from exc

    provider = audio_provider or CambridgeClient()
    options = provider.fetch_multiple_audio_sources(word)
    serialized = [
        {
            'url': opt.url,
            'label': opt.label,
            'selector_source': opt.selector_source,
            'is_valid': opt.is_valid,
            'error_message': opt.error_message,
        }
        for opt in options
    ]
    return {
        'success': True,
        'word': word,
        'current_audio': card.audio_url or '',
        'audio_options': serialized,
        'total_found': sum(1 for opt in options if opt.is_valid),
    }


def update_card_audio(user, card_id: int | None, audio_url: str | None) -> dict[str, Any]:
    if not card_id:
        raise ValidationError('Card ID is required')
    if not audio_url:
        raise ValidationError('Audio URL is required')
    try:
        card = Flashcard.objects.get(id=card_id, user=user)
    except Flashcard.DoesNotExist as exc:
        raise NotFoundError('Flashcard not found') from exc

    if not audio_url.startswith(('http://', 'https://')):
        raise ValidationError('Invalid audio URL format')

    old_url = card.audio_url
    card.audio_url = audio_url
    card.save(update_fields=['audio_url'])
    return {
        'success': True,
        'card_id': card_id,
        'audio_url': audio_url,
        'word': card.word,
        'old_audio_url': old_url,
    }


def _resolve_tts_word_for_url(user, audio_url: str) -> str:
    card_word = (
        Flashcard.objects.filter(user=user, audio_url=audio_url)
        .values_list('word', flat=True)
        .first()
    )
    if card_word:
        return re.sub(r"[^\w' -]", '', card_word).strip()[:100]

    filename = unquote(audio_url.rstrip('/').split('/')[-1])
    candidate = filename.rsplit('.', 1)[0].split('__')[0]
    if re.fullmatch(r'[A-Za-z][A-Za-z -]*', candidate):
        return candidate.strip()
    return ''


def proxy_audio(
    user,
    audio_url: str,
    *,
    cambridge_client: CambridgeClient | None = None,
    tts_client: GoogleTTSClient | None = None,
) -> tuple[bytes, str]:
    """Fetch audio bytes from Cambridge or Google TTS fallback, caching for 24h."""
    cleaned = (audio_url or '').strip()
    if not cleaned:
        raise ValidationError('Missing audio URL')

    try:
        parsed = urlparse(cleaned)
    except ValueError as exc:
        raise ValidationError('Invalid audio URL') from exc

    if parsed.scheme not in ('http', 'https') or parsed.netloc.lower() not in ALLOWED_PROXY_HOSTS:
        raise ValidationError('Audio host not allowed')

    cache_key = CacheKeys.AUDIO_PROXY.format(url=cleaned)
    cached = cache.get(cache_key)
    if cached:
        return cached

    cambridge = cambridge_client or CambridgeClient()
    tts = tts_client or GoogleTTSClient()

    try:
        content, content_type = cambridge.download_audio_bytes(cleaned)
    except ExternalServiceError as exc:
        logger.warning("Audio proxy: Cambridge fetch failed for '%s': %s", cleaned, exc)
        word = _resolve_tts_word_for_url(user, cleaned)
        if not word:
            raise ExternalServiceError('Failed to fetch audio') from exc
        try:
            content, content_type = tts.synthesize(word)
        except ExternalServiceError as exc2:
            logger.warning("Audio proxy: TTS fallback failed for '%s': %s", word, exc2)
            raise ExternalServiceError('Failed to fetch audio') from exc2

    if len(content) > MAX_PROXY_AUDIO_BYTES:
        raise AppError('Audio file too large', status_code=413)

    cache.set(cache_key, (content, content_type), timeout=86400)
    return content, content_type
