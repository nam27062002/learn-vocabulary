"""Pure parsing and grading rules for 10-question comprehension quizzes."""
from __future__ import annotations

import json
from collections.abc import Iterable, Mapping
from typing import Any

VALID_CHOICES = {'a', 'b', 'c', 'd'}


def parse_quiz_questions(content: str) -> list[dict[str, Any]]:
    """Extract and validate a JSON array of 10 quiz questions from LLM output."""
    if not content:
        return []
    start = content.find('[')
    end = content.rfind(']') + 1
    if start < 0 or end <= start:
        return []
    try:
        raw = json.loads(content[start:end])
    except json.JSONDecodeError:
        return []
    if not isinstance(raw, list) or len(raw) != 10:
        return []

    questions: list[dict[str, Any]] = []
    for item in raw:
        try:
            correct = str(item['answer']).lower().strip()
            if correct not in VALID_CHOICES:
                return []
            questions.append({
                'order': int(item['order']),
                'question_text': str(item['question']),
                'choice_a': str(item['a'])[:500],
                'choice_b': str(item['b'])[:500],
                'choice_c': str(item['c'])[:500],
                'choice_d': str(item['d'])[:500],
                'correct_choice': correct,
            })
        except (KeyError, TypeError, ValueError):
            return []

    if sorted(q['order'] for q in questions) != list(range(1, 11)):
        return []
    return questions


def grade_quiz_answers(
    questions: Iterable[tuple[int, str]],
    answers: Mapping[str, Any],
) -> tuple[float, int, int, list[dict[str, Any]], dict[str, str]]:
    """Grade user answers against (order, correct_choice) pairs.

    Raises ValueError if any provided choice is outside {'a', 'b', 'c', 'd', ''}.
    """
    allowed = VALID_CHOICES | {''}
    correct_count = 0
    results: list[dict[str, Any]] = []
    sanitized: dict[str, str] = {}

    q_list = list(questions)
    for order, correct_choice in q_list:
        raw_choice = str(answers.get(str(order), '')).lower().strip()
        if raw_choice not in allowed:
            raise ValueError(f'Invalid choice "{raw_choice}" for question {order}')
        is_correct = raw_choice == correct_choice
        if is_correct:
            correct_count += 1
        sanitized[str(order)] = raw_choice
        results.append({
            'order': order,
            'correct_choice': correct_choice,
            'user_choice': raw_choice or None,
            'correct': is_correct,
        })

    total = len(q_list)
    score = round(correct_count / total, 4) if total else 1.0
    return score, correct_count, total, results, sanitized
