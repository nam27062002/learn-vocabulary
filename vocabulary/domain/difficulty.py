"""Pure 4-level difficulty scoring rules replacing legacy SM-2."""
from __future__ import annotations

DIFFICULTY_SCORE_BY_GRADE: dict[int, float] = {
    0: 0.0,   # Again
    1: 0.33,  # Hard
    2: 0.67,  # Good
    3: 1.0,   # Easy
}

SCORE_TO_LABEL: dict[float, str] = {
    0.0: 'Again',
    0.33: 'Hard',
    0.67: 'Good',
    1.0: 'Easy',
}


def resolve_difficulty_score(*, correct: bool, grade: int | None = None) -> float:
    """Compute the new difficulty_score from explicit grade (0-3) or correctness."""
    if grade is not None:
        return DIFFICULTY_SCORE_BY_GRADE.get(grade, 0.0)
    return DIFFICULTY_SCORE_BY_GRADE[2 if correct else 0]


def difficulty_label(score: float | None) -> str:
    """Map stored difficulty_score to its display label."""
    if score is None:
        return 'New'
    return SCORE_TO_LABEL.get(score, 'Unknown')
