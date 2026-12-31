"""AI-powered vocabulary helpers (word examples & VSTEP suggestions)."""
from __future__ import annotations

import hashlib

from django.core.cache import cache

from core.cache import CacheKeys
from core.integrations.llm import (
    extract_json_array,
    extract_lines_fallback,
    get_default_llm_client,
)
from core.integrations.ports import LLMClient


def get_word_examples(word: str, *, llm_client: LLMClient | None = None) -> list[str]:
    """Return 5 example sentences for `word` via the configured LLM, cached 24h."""
    cache_key = CacheKeys.AI_WORD_EXAMPLES.format(word=word.lower())
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    prompt = (
        f'Give me exactly 5 natural English example sentences that use the word "{word}". '
        f'Each sentence should clearly show the meaning of "{word}" in context. '
        f'Return only a JSON array of 5 strings, no explanation. '
        f'Example format: ["Sentence 1.", "Sentence 2.", "Sentence 3.", "Sentence 4.", "Sentence 5."]'
    )

    client = llm_client or get_default_llm_client()
    content = client.chat(
        [{'role': 'user', 'content': prompt}],
        temperature=0.7,
        max_tokens=600,
    )

    parsed = extract_json_array(content)
    if parsed is not None:
        sentences = [s for s in parsed if isinstance(s, str)][:5]
    else:
        sentences = extract_lines_fallback(content)[:5]

    cache.set(cache_key, sentences, timeout=60 * 60 * 24)
    return sentences


def get_vstep_suggestions(
    existing_words: list[str],
    *,
    llm_client: LLMClient | None = None,
) -> list[str]:
    """Return 20 VSTEP exam vocabulary words excluding words the user already knows."""
    existing_lower = {w.lower() for w in existing_words}
    digest = hashlib.sha256('\n'.join(sorted(existing_lower)).encode('utf-8')).hexdigest()[:16]
    cache_key = CacheKeys.VSTEP_SUGGESTIONS.format(words_hash=digest)

    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    exclusion_text = ', '.join(existing_words[:500]) if existing_words else 'none'
    prompt = (
        'You are a VSTEP exam preparation expert. '
        'Give me exactly 40 English vocabulary words that are most commonly tested '
        'in VSTEP exams (levels B1 to C1).\n\n'
        'Rules:\n'
        '- Prioritize words by frequency of appearance in VSTEP exams (most common first)\n'
        '- Focus on academic and general English words used across Reading, Listening, Writing sections\n'
        '- Do NOT include any of these words the user already knows: '
        f'{exclusion_text}\n'
        '- Return ONLY a JSON array of 40 strings, no explanation\n'
        '- Example: ["phenomenon", "substantial", "prevalent"]'
    )

    client = llm_client or get_default_llm_client()
    content = client.chat(
        [{'role': 'user', 'content': prompt}],
        temperature=0.7,
        max_tokens=800,
    )

    parsed = extract_json_array(content)
    if parsed is not None:
        words = [w for w in parsed if isinstance(w, str)]
    else:
        words = extract_lines_fallback(content)

    result = [w for w in words if w.lower() not in existing_lower][:20]
    cache.set(cache_key, result, timeout=60 * 60)
    return result
