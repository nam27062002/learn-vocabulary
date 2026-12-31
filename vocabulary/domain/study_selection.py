"""Pure study card bucket selection and question-type weighting rules."""
from __future__ import annotations

import random

MAX_DAILY_REVIEWS = 5
SIMILARITY_THRESHOLD = 0.6
MIN_DISTRACTORS = 10

DIFFICULTY_WEIGHTS: dict[str, int] = {
    'again': 40,
    'hard': 30,
    'good': 20,
    'easy': 10,
    'new': 35,
}

QUESTION_TYPE_MAP: dict[str, str] = {
    'multiple_choice': 'mc',
    'input': 'type',
    'type': 'type',
    'dictation': 'dictation',
}

SESSION_MODE_MAP: dict[str, str] = {
    'random': 'random',
    'favorites': 'favorites',
    'decks': 'deck',
}


def normalize_question_type(raw_type: str) -> str:
    """Normalize frontend question type names to canonical DB values."""
    return QUESTION_TYPE_MAP.get(raw_type, raw_type)


def pick_difficulty_bucket(
    bucket_counts: dict[str, int],
    *,
    weights: dict[str, int] | None = None,
    rng: random.Random | None = None,
) -> str | None:
    """Choose a non-empty difficulty bucket via weighted random selection."""
    active_weights = weights or DIFFICULTY_WEIGHTS
    pool: list[str] = []
    for bucket, weight in active_weights.items():
        if bucket_counts.get(bucket, 0) > 0:
            pool.extend([bucket] * weight)
    if not pool:
        return None
    chooser = rng if rng is not None else random
    return chooser.choice(pool)


def choose_question_type(
    *,
    has_audio: bool,
    session_accuracy: float | None = None,
    forced_type: str | None = None,
    rng: random.Random | None = None,
) -> str:
    """Select question format biasing toward active recall (type/dictation)."""
    if forced_type:
        if forced_type == 'dictation' and not has_audio:
            return 'type'
        return forced_type

    weighted_modes: list[str] = []
    if has_audio:
        weighted_modes.extend(['dictation'] * 3)
    weighted_modes.extend(['type'] * 3)

    if session_accuracy is None:
        weighted_modes.extend(['mc'] * 1)
    elif session_accuracy < 0.6:
        weighted_modes.extend(['mc'] * 3)
    elif session_accuracy < 0.8:
        weighted_modes.extend(['mc'] * 1)

    if not weighted_modes:
        weighted_modes = ['type', 'mc']

    chooser = rng if rng is not None else random
    return chooser.choice(weighted_modes)
