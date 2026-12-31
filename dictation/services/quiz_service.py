"""Comprehension quiz generation and grading use-cases."""
from __future__ import annotations

import logging
from typing import Any

from django.db import transaction

from core.exceptions import ExternalServiceError, NotFoundError, ServiceUnavailableError, ValidationError
from core.integrations.llm import get_default_llm_client
from core.integrations.ports import LLMClient
from dictation.domain.quiz_parser import grade_quiz_answers, parse_quiz_questions
from dictation.models import DictationVideo, QuizQuestion, UserQuizAttempt, VideoQuiz

logger = logging.getLogger(__name__)

_PROMPT_TEMPLATE = """\
You are an English test designer creating TOEIC Part 4 listening comprehension questions.

Below is the full transcript of an audio recording:
<transcript>
{transcript}
</transcript>

Generate exactly 10 multiple-choice questions based on this transcript.
Rules:
- Each question has 4 options: a, b, c, d
- Exactly one option is correct
- Cover: main ideas, specific details, speaker purpose, and inferences
- Questions must be answerable from the transcript only
- Do NOT copy sentences verbatim as question text

Respond ONLY with a valid JSON array of exactly 10 objects, no prose:
[
  {{
    "order": 1,
    "question": "What is the main topic of the talk?",
    "a": "...",
    "b": "...",
    "c": "...",
    "d": "...",
    "answer": "b"
  }},
  ...
]
"""


def generate_quiz_questions(transcript: str, *, llm_client: LLMClient | None = None) -> list[dict[str, Any]]:
    prompt = _PROMPT_TEMPLATE.format(transcript=transcript[:12000])
    client = llm_client or get_default_llm_client()

    last_error: Exception | None = None
    for _attempt in range(2):
        try:
            content = client.chat([{'role': 'user', 'content': prompt}], temperature=0.3, max_tokens=3000)
            questions = parse_quiz_questions(content)
            if questions:
                return questions
            last_error = ValueError('Model returned unparseable or wrong-count response')
        except ExternalServiceError as exc:
            last_error = RuntimeError(f'LLM unavailable: {exc}')
        except Exception as exc:
            last_error = RuntimeError(f'Unexpected error: {exc}')

    raise last_error or RuntimeError('Failed to generate questions')


def create_quiz_for_video(video_id: str, *, llm_client: LLMClient | None = None) -> dict[str, Any]:
    try:
        video = DictationVideo.objects.get(video_id=video_id, is_processed=True)
    except DictationVideo.DoesNotExist as exc:
        raise NotFoundError('Video not found') from exc

    full_transcript = ' '.join(video.segments.order_by('order').values_list('transcript', flat=True))
    try:
        question_dicts = generate_quiz_questions(full_transcript, llm_client=llm_client)
    except Exception as exc:
        logger.warning('Quiz generation failed for %s: %s', video_id, exc)
        raise ServiceUnavailableError('AI service unavailable, please try again later') from exc

    with transaction.atomic():
        quiz = VideoQuiz.objects.create(video=video)
        QuizQuestion.objects.bulk_create([QuizQuestion(quiz=quiz, **q) for q in question_dicts])

    questions = list(quiz.questions.values('order', 'question_text', 'choice_a', 'choice_b', 'choice_c', 'choice_d'))
    return {'quiz_id': quiz.id, 'questions': questions}


def submit_quiz_answers(user, quiz_id: int, answers: Any) -> dict[str, Any]:
    if not isinstance(answers, dict):
        raise ValidationError('answers must be an object')
    if len(answers) > 20:
        raise ValidationError('Too many answers')

    try:
        quiz = VideoQuiz.objects.get(id=quiz_id)
    except VideoQuiz.DoesNotExist as exc:
        raise NotFoundError('Quiz not found') from exc

    q_pairs = list(quiz.questions.order_by('order').values_list('order', 'correct_choice'))
    try:
        score, correct_count, total, results, sanitized = grade_quiz_answers(q_pairs, answers)
    except ValueError as exc:
        raise ValidationError(str(exc)) from exc

    UserQuizAttempt.objects.create(user=user, quiz=quiz, answers=sanitized, score=score)
    return {
        'score': score,
        'correct_count': correct_count,
        'total': total,
        'results': results,
    }
