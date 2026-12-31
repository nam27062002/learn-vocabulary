"""Dictation answer checking use-case combining pure LCS checker with optional LLM check."""
from __future__ import annotations

from typing import Any

from core.exceptions import NotFoundError, ValidationError
from core.integrations.llm import extract_json_array, get_default_llm_client
from core.integrations.ports import LLMClient
from dictation.domain.checker import compare_transcripts
from dictation.models import DictationSegment


def _batch_semantic_check(pairs: list[tuple[str, str]], *, llm_client: LLMClient | None = None) -> list[bool]:
    if not pairs:
        return []

    lines = '\n'.join(f'{i}. reference: "{ref}" | student: "{usr}"' for i, (ref, usr) in enumerate(pairs, 1))
    n = len(pairs)
    prompt = (
        "You are checking a student's spoken English transcription.\n"
        f"There are exactly {n} numbered item(s) below. "
        "For each item, treat the reference and student text as whole phrases and decide "
        "if they are semantically equivalent (e.g. '80°c' = '80 degrees celsius', "
        "'Mr' = 'Mister', 'gonna' = 'going to').\n\n"
        f"{lines}\n\n"
        f"Reply with ONLY a JSON array of exactly {n} boolean(s), "
        f"one per numbered item. Example for {n} item(s): {str([True] * n).lower()}"
    )

    try:
        client = llm_client or get_default_llm_client()
        content = client.chat([{'role': 'user', 'content': prompt}], temperature=0, max_tokens=max(16, n * 8))
        raw = extract_json_array(content)
        if raw:
            if len(raw) == n:
                return [bool(r) for r in raw]
            chunk = len(raw) // n
            if chunk > 0:
                return [any(raw[i * chunk:(i + 1) * chunk]) for i in range(n)]
    except Exception:
        pass
    return [False] * len(pairs)


def check_segment_answer(
    segment_id: int | None,
    user_input: str,
    *,
    llm_client: LLMClient | None = None,
) -> dict[str, Any]:
    if not segment_id:
        raise ValidationError('segment_id is required')
    try:
        segment = DictationSegment.objects.get(id=segment_id)
    except DictationSegment.DoesNotExist as exc:
        raise NotFoundError('Segment not found') from exc

    result = compare_transcripts(
        segment.transcript,
        user_input,
        semantic_checker=lambda pairs: _batch_semantic_check(pairs, llm_client=llm_client),
    )
    result['transcript'] = segment.transcript
    return result
