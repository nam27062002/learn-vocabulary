"""Pure in-session learning queue rules for spacing missed cards."""
from __future__ import annotations

from typing import Any


def enqueue_card(
    queue: list[dict[str, Any]],
    repeats: dict[str, int],
    *,
    card_id: int,
    question_type: str,
    current_index: int,
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    """Schedule a missed card to re-appear with capped linear backoff (3, 4, 5...)."""
    card_key = str(card_id)
    next_repeats = int(repeats.get(card_key, 0)) + 1
    spacing = min(5, 2 + next_repeats)
    reask_at = current_index + spacing

    new_queue = list(queue)
    new_queue.append({
        'card_id': card_id,
        'reask_at_index': reask_at,
        'question_type': question_type,
    })
    new_repeats = dict(repeats)
    new_repeats[card_key] = next_repeats
    return new_queue, new_repeats


def pop_due_card(
    queue: list[dict[str, Any]],
    *,
    current_index: int,
) -> tuple[tuple[int, str | None] | None, list[dict[str, Any]]]:
    """Pop the first queued card whose reask_at_index <= current_index."""
    if not queue:
        return None, []
    new_queue = list(queue)
    for idx, item in enumerate(new_queue):
        if int(item.get('reask_at_index', 0)) <= current_index:
            due = new_queue.pop(idx)
            return (due.get('card_id'), due.get('question_type')), new_queue
    return None, new_queue


def remove_card(queue: list[dict[str, Any]], *, card_id: int) -> list[dict[str, Any]]:
    """Remove all pending queue entries for a card answered correctly."""
    if not queue:
        return []
    return [item for item in queue if item.get('card_id') != card_id]
