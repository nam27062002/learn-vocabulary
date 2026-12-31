"""Study session, difficulty update, and question generation use-cases."""
from __future__ import annotations

import logging
import random
from datetime import timedelta
from typing import Any

from django.db import transaction
from django.db.models import Count
from django.utils import timezone

from core.exceptions import NotFoundError
from vocabulary.domain.difficulty import resolve_difficulty_score
from vocabulary.domain.distractors import build_mc_options
from vocabulary.domain.learning_queue import enqueue_card, pop_due_card, remove_card
from vocabulary.domain.study_selection import (
    MAX_DAILY_REVIEWS,
    SESSION_MODE_MAP,
    choose_question_type,
    normalize_question_type,
    pick_difficulty_bucket,
)
from vocabulary.models import (
    FavoriteFlashcard,
    Flashcard,
    IncorrectWordReview,
    StudySession,
    StudySessionAnswer,
)
from vocabulary.services.statistics_service import (
    create_study_session,
    end_study_session,
    record_answer,
)

logger = logging.getLogger(__name__)


def close_stale_sessions(user) -> int:
    """Close any unfinished StudySession records for a user to preserve data."""
    stale = list(StudySession.objects.for_user(user).incomplete())
    for session in stale:
        end_study_session(session)
    return len(stale)


def select_next_card_by_difficulty(
    user,
    deck_ids: list[int] | None = None,
    seen_card_ids: list[int] | None = None,
    *,
    rng: random.Random | None = None,
) -> Flashcard | None:
    """Select one card via weighted difficulty buckets while enforcing MAX_DAILY_REVIEWS."""
    today = timezone.now().date()
    base_qs = Flashcard.objects.for_user(user).excluding_blacklisted(user)
    if deck_ids:
        base_qs = base_qs.filter(deck_id__in=deck_ids)
    if seen_card_ids:
        base_qs = base_qs.exclude(id__in=seen_card_ids)

    base_qs.filter(last_seen_date__lt=today).update(times_seen_today=0)
    available_qs = base_qs.filter(times_seen_today__lt=MAX_DAILY_REVIEWS)

    groups = {
        'again': available_qs.filter(difficulty_score=0.0),
        'hard': available_qs.filter(difficulty_score=0.33),
        'good': available_qs.filter(difficulty_score=0.67),
        'easy': available_qs.filter(difficulty_score=1.0),
        'new': available_qs.filter(difficulty_score__isnull=True),
    }
    counts = {level: qs.count() for level, qs in groups.items()}
    chosen_bucket = pick_difficulty_bucket(counts, rng=rng)
    if not chosen_bucket:
        return base_qs.order_by('?').first()
    return groups[chosen_bucket].order_by('?').first()


def mark_card_shown(card: Flashcard) -> None:
    today = timezone.now().date()
    if card.last_seen_date != today:
        card.times_seen_today = 1
        card.last_seen_date = today
    else:
        card.times_seen_today += 1
    card.save(update_fields=['times_seen_today', 'last_seen_date'])


def update_card_difficulty(card: Flashcard, *, correct: bool, grade: int | None = None) -> float:
    card.total_reviews += 1
    if correct:
        card.correct_reviews += 1
    card.difficulty_score = resolve_difficulty_score(correct=correct, grade=grade)
    card.last_reviewed = timezone.now()
    card.save(update_fields=['total_reviews', 'correct_reviews', 'difficulty_score', 'last_reviewed'])
    return card.difficulty_score


def _get_session_accuracy(user, session_id: int | None) -> float | None:
    if not session_id:
        return None
    try:
        session = StudySession.objects.get(id=session_id, user=user)
    except StudySession.DoesNotExist:
        return None
    if session.total_questions <= 0:
        return None
    return max(0.0, min(1.0, session.correct_answers / session.total_questions))


def _select_card_for_mode(
    user,
    *,
    study_mode: str,
    deck_ids: list[int],
    seen_card_ids: list[int],
    cefr_levels: list[str],
    rng: random.Random | None,
) -> tuple[Flashcard | None, str | None, bool]:
    """Return (card, forced_question_type, session_completed)."""
    if study_mode == 'random':
        qs = Flashcard.objects.for_user(user).excluding_blacklisted(user)
        if seen_card_ids:
            qs = qs.exclude(id__in=seen_card_ids)
        if cefr_levels:
            qs = qs.filter(cefr_level__in=cefr_levels)
        return qs.order_by('?').first(), None, False

    if study_mode == 'favorites':
        fav_qs = FavoriteFlashcard.objects.filter(user=user).select_related('flashcard')
        if seen_card_ids:
            fav_qs = fav_qs.exclude(flashcard_id__in=seen_card_ids)
        fav_qs = fav_qs.exclude(flashcard__blacklisted_by__user=user)
        fav = fav_qs.order_by('?').first()
        return (fav.flashcard if fav else None), None, False

    if study_mode == 'review':
        incorrect_qs = IncorrectWordReview.objects.filter(user=user, is_resolved=False)
        if not incorrect_qs.exists():
            return None, None, True
        unseen = incorrect_qs.exclude(flashcard_id__in=seen_card_ids)
        if not unseen.exists():
            unseen = incorrect_qs
        item = unseen.select_related('flashcard').order_by('?').first()
        return (item.flashcard, item.question_type, False) if item else (None, None, False)

    return select_next_card_by_difficulty(
        user, deck_ids=deck_ids, seen_card_ids=seen_card_ids, rng=rng
    ), None, False


def _build_question_payload(
    user,
    card: Flashcard,
    mode: str,
    *,
    rng: random.Random | None,
) -> dict[str, Any]:
    defs = list(card.definitions.values('english_definition', 'vietnamese_definition'))
    question: dict[str, Any] = {
        'id': card.id,
        'word': card.word,
        'phonetic': card.phonetic,
        'part_of_speech': card.part_of_speech,
        'image_url': card.image.url if card.image else card.related_image_url,
        'audio_url': card.audio_url,
        'definitions': defs,
        'cefr_level': card.cefr_level,
        'example_sentence': card.example_sentence or '',
        'type': mode,
    }
    if mode == 'mc':
        candidates = list(
            Flashcard.objects.for_user(user)
            .exclude(word=card.word)
            .order_by('?')
            .values_list('word', flat=True)[:50]
        )
        question['options'] = build_mc_options(card.word, candidates, rng=rng)
    else:
        question['answer'] = card.word
    return {'done': False, 'question': question}


def get_next_question(
    user,
    session_store,
    *,
    study_mode: str = 'decks',
    deck_ids: list[int] | None = None,
    seen_card_ids: list[int] | None = None,
    cefr_levels: list[str] | None = None,
    rng: random.Random | None = None,
) -> dict[str, Any]:
    """Select the next study question and update session tracking state."""
    deck_ids = deck_ids or []
    seen_card_ids = seen_card_ids or []
    cefr_levels = cefr_levels or []

    if not session_store.get('current_study_session_id'):
        session_mode = SESSION_MODE_MAP.get(study_mode, 'deck')
        session = create_study_session(user, session_mode, deck_ids if session_mode == 'deck' else None)
        session_store['current_study_session_id'] = session.id

    study_index = int(session_store.get('study_q_index', 0))
    due, new_queue = pop_due_card(session_store.get('learning_queue', []), current_index=study_index)
    card: Flashcard | None = None
    forced_type: str | None = None
    completed = False

    if due is not None:
        session_store['learning_queue'] = new_queue
        queued_card_id, queued_qtype = due
        card = Flashcard.objects.filter(id=queued_card_id, user=user).first()
        if card is not None:
            forced_type = queued_qtype

    if card is None:
        card, forced_type, completed = _select_card_for_mode(
            user,
            study_mode=study_mode,
            deck_ids=deck_ids,
            seen_card_ids=seen_card_ids,
            cefr_levels=cefr_levels,
            rng=rng,
        )
    if completed:
        return {'done': True, 'session_completed': True}
    if not card:
        return {'done': True}

    mark_card_shown(card)
    has_audio = bool(card.audio_url and card.audio_url.strip())
    accuracy = _get_session_accuracy(user, session_store.get('current_study_session_id'))
    mode = choose_question_type(
        has_audio=has_audio,
        session_accuracy=accuracy,
        forced_type=forced_type,
        rng=rng,
    )

    payload = _build_question_payload(user, card, mode, rng=rng)
    session_store['study_q_index'] = study_index + 1
    return payload


def submit_answer(
    user,
    session_store,
    *,
    card_id: int,
    correct: bool,
    response_time: float = 0.0,
    question_type: str = 'multiple_choice',
    grade: int | None = None,
) -> dict[str, Any]:
    """Record a study answer, update card difficulty, incorrect reviews, and learning queue."""
    try:
        card = Flashcard.objects.get(id=card_id, user=user)
    except Flashcard.DoesNotExist as exc:
        raise NotFoundError('Card not found') from exc

    mapped_type = normalize_question_type(question_type)

    with transaction.atomic():
        old_difficulty = card.difficulty_score
        new_difficulty = update_card_difficulty(card, correct=correct, grade=grade)

        session_id = session_store.get('current_study_session_id')
        if session_id:
            try:
                session = StudySession.objects.get(id=session_id, user=user)
                recent_cutoff = timezone.now() - timedelta(seconds=5)
                if StudySessionAnswer.objects.filter(
                    session=session, flashcard=card, answered_at__gte=recent_cutoff
                ).exists():
                    return {'success': True, 'duplicate_prevented': True}
                record_answer(
                    session,
                    card,
                    correct,
                    response_time,
                    question_type,
                    difficulty_after=new_difficulty,
                    difficulty_before_override=old_difficulty,
                )
            except StudySession.DoesNotExist:
                pass

        if not correct:
            review, created = IncorrectWordReview.objects.get_or_create(
                user=user,
                flashcard=card,
                question_type=mapped_type,
                defaults={'error_count': 1},
            )
            if not created:
                review.add_error()
        else:
            IncorrectWordReview.objects.filter(
                user=user, flashcard=card, question_type=mapped_type, is_resolved=False
            ).update(is_resolved=True, resolved_date=timezone.now())

    # Update in-session learning queue outside DB transaction
    queue = session_store.get('learning_queue', [])
    if not correct:
        new_q, new_rep = enqueue_card(
            queue,
            session_store.get('lq_repeats', {}),
            card_id=card.id,
            question_type=mapped_type,
            current_index=int(session_store.get('study_q_index', 0)),
        )
        session_store['learning_queue'] = new_q
        session_store['lq_repeats'] = new_rep
    else:
        session_store['learning_queue'] = remove_card(queue, card_id=card.id)

    return {'success': True}


def end_active_session(user, session_store) -> dict[str, Any] | None:
    """End active session stored in Django session and clear transient keys."""
    session_id = session_store.get('current_study_session_id')
    if not session_id:
        return None
    try:
        session = StudySession.objects.get(id=session_id, user=user)
    except StudySession.DoesNotExist:
        return None

    end_study_session(session)
    for key in ('current_study_session_id', 'session_start_time', 'learning_queue', 'lq_repeats', 'study_q_index'):
        session_store.pop(key, None)

    return {
        'total_questions': session.total_questions,
        'correct_answers': session.correct_answers,
        'incorrect_answers': session.incorrect_answers,
        'accuracy_percentage': session.accuracy_percentage,
        'duration_formatted': session.duration_formatted,
        'words_studied': session.words_studied,
    }


def get_incorrect_words_counts(user) -> dict[str, int]:
    """Count unresolved incorrect words grouped by question type."""
    counts = {'total': 0, 'mc': 0, 'type': 0, 'dictation': 0}
    rows = (
        IncorrectWordReview.objects.filter(user=user, is_resolved=False)
        .values('question_type')
        .annotate(count=Count('id'))
    )
    for item in rows:
        qtype = item['question_type']
        counts[qtype] = item['count']
        counts['total'] += item['count']
    return counts
