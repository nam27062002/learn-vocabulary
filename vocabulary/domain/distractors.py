"""Pure semantic distractor filtering and multiple-choice option builder."""
from __future__ import annotations

import difflib
import random
from collections.abc import Iterable

from .study_selection import MIN_DISTRACTORS, SIMILARITY_THRESHOLD


def filter_semantic_distractors(
    correct_word: str,
    candidates: Iterable[str],
    *,
    similarity_threshold: float = SIMILARITY_THRESHOLD,
    limit: int = MIN_DISTRACTORS,
) -> list[str]:
    """Filter out distractors that are too similar, share a 3-char prefix, or contain the target."""
    correct_lower = correct_word.lower()
    filtered: list[str] = []

    for candidate in candidates:
        candidate_lower = candidate.lower()
        similarity = difflib.SequenceMatcher(None, correct_lower, candidate_lower).ratio()
        if similarity > similarity_threshold:
            continue
        if correct_lower in candidate_lower or candidate_lower in correct_lower:
            continue
        if len(correct_lower) >= 3 and len(candidate_lower) >= 3 and correct_lower[:3] == candidate_lower[:3]:
            continue

        filtered.append(candidate)
        if len(filtered) >= limit:
            break

    return filtered


def build_mc_options(
    correct_word: str,
    candidates: list[str],
    *,
    option_count: int = 4,
    rng: random.Random | None = None,
) -> list[str]:
    """Construct shuffled multiple-choice options including the correct answer."""
    distractor_target = max(0, option_count - 1)
    filtered = filter_semantic_distractors(correct_word, candidates)
    chosen = filtered[:distractor_target]

    if len(chosen) < distractor_target:
        remaining = [w for w in candidates if w not in chosen and w.lower() != correct_word.lower()]
        chosen.extend(remaining[: distractor_target - len(chosen)])

    options = [correct_word] + chosen
    shuffler = rng if rng is not None else random
    shuffler.shuffle(options)
    return options
