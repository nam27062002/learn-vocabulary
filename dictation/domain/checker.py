"""Pure LCS-based word-level dictation answer checker (no Django or HTTP imports)."""
from __future__ import annotations

import re
from collections.abc import Callable
from difflib import SequenceMatcher
from typing import Any

_STRIP_PUNCT = re.compile(r"[.,!?;:'\"\-\(\)\[\]]")

SemanticChecker = Callable[[list[tuple[str, str]]], list[bool]]


def normalize(text: str) -> list[str]:
    """Lowercase, strip punctuation, and split into non-empty tokens."""
    cleaned = _STRIP_PUNCT.sub('', text.lower())
    return [w for w in cleaned.split() if w]


def get_proper_noun_set(reference_raw: str) -> set[str]:
    """Return lowercased tokens that appear mid-sentence capitalized (likely proper nouns)."""
    proper: set[str] = set()
    sentence_start = True

    for word in reference_raw.split():
        alpha_only = re.sub(r"[^a-zA-Z']", '', word)
        if not alpha_only:
            if re.search(r'[.?!]', word):
                sentence_start = True
            continue

        if not sentence_start and alpha_only[0].isupper() and alpha_only.lower() != 'i':
            proper.add(alpha_only.lower())

        sentence_start = bool(re.search(r'[.?!]["\']?$', word))

    return proper


def _is_similar(a: str, b: str, threshold: float = 0.72) -> bool:
    return bool(a and b) and SequenceMatcher(None, a, b).ratio() >= threshold


def _lcs_table(ref: list[str], user: list[str]) -> list[list[int]]:
    m, n = len(ref), len(user)
    dp = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            if ref[i - 1] == user[j - 1]:
                dp[i][j] = dp[i - 1][j - 1] + 1
            else:
                dp[i][j] = max(dp[i - 1][j], dp[i][j - 1])
    return dp


def _backtrack(dp: list[list[int]], ref: list[str], user: list[str]) -> list[tuple[str | None, str | None]]:
    alignment: list[tuple[str | None, str | None]] = []
    i, j = len(ref), len(user)
    while i > 0 or j > 0:
        if i > 0 and j > 0 and ref[i - 1] == user[j - 1]:
            alignment.append((ref[i - 1], user[j - 1]))
            i -= 1
            j -= 1
        elif j > 0 and (i == 0 or dp[i][j - 1] >= dp[i - 1][j]):
            alignment.append((None, user[j - 1]))
            j -= 1
        else:
            alignment.append((ref[i - 1], None))
            i -= 1
    alignment.reverse()
    return alignment


def _build_raw_tokens(
    alignment: list[tuple[str | None, str | None]],
    proper_set: set[str],
) -> tuple[list[dict[str, Any]], int]:
    raw: list[dict[str, Any]] = []
    correct_count = 0
    for ref_w, user_w in alignment:
        if ref_w is not None and user_w is not None:
            raw.append({'word': ref_w, 'status': 'correct', 'user_word': user_w, 'is_proper': ref_w in proper_set})
            correct_count += 1
        elif ref_w is None:
            raw.append({'word': user_w, 'status': 'extra', 'user_word': user_w, 'is_proper': False})
        else:
            raw.append({'word': ref_w, 'status': 'missing', 'user_word': None, 'is_proper': ref_w in proper_set})
    return raw, correct_count


def _merge_substitutions(raw: list[dict[str, Any]]) -> list[dict[str, Any]]:
    merged: list[dict[str, Any]] = []
    i = 0
    while i < len(raw):
        cur = raw[i]
        nxt = raw[i + 1] if i + 1 < len(raw) else None
        if cur['status'] == 'missing' and nxt and nxt['status'] == 'extra':
            merged.append({'word': cur['word'], 'status': 'wrong', 'user_word': nxt['user_word'], 'is_proper': cur['is_proper']})
            i += 2
        elif cur['status'] == 'extra' and nxt and nxt['status'] == 'missing':
            merged.append({'word': nxt['word'], 'status': 'wrong', 'user_word': cur['user_word'], 'is_proper': nxt['is_proper']})
            i += 2
        else:
            merged.append(cur)
            i += 1
    return merged


def _apply_proper_noun_leniency(tokens: list[dict[str, Any]]) -> int:
    proper_count = 0
    for tok in tokens:
        if tok['status'] == 'wrong' and tok['is_proper'] and tok['user_word'] and _is_similar(tok['word'], tok['user_word']):
            tok['status'] = 'proper'
            proper_count += 1
    return proper_count


def collect_wrong_spans(tokens: list[dict[str, Any]]) -> list[tuple[int, int, str, str]]:
    """Find contiguous non-correct blocks having both reference and student words."""
    spans: list[tuple[int, int, str, str]] = []
    i = 0
    while i < len(tokens):
        if tokens[i]['status'] in ('correct', 'proper'):
            i += 1
            continue
        j = i
        while j < len(tokens) and tokens[j]['status'] not in ('correct', 'proper'):
            j += 1
        ref_words = [t['word'] for t in tokens[i:j] if t['status'] in ('wrong', 'missing')]
        user_words = [t['user_word'] for t in tokens[i:j] if t['user_word'] is not None]
        if ref_words and user_words:
            spans.append((i, j, ' '.join(ref_words), ' '.join(user_words)))
        i = j
    return spans


def compare_transcripts(
    reference: str,
    user_input: str,
    *,
    semantic_checker: SemanticChecker | None = None,
) -> dict[str, Any]:
    """Compare student dictation input against reference transcript."""
    ref_words = normalize(reference)
    user_words = normalize(user_input)
    proper_set = get_proper_noun_set(reference)

    if not ref_words:
        return {'score': 1.0, 'correct_count': 0, 'total_count': 0, 'proper_count': 0, 'semantic_count': 0, 'tokens': []}

    if not user_words:
        tokens = [{'word': w, 'status': 'missing', 'user_word': None, 'is_proper': w in proper_set} for w in ref_words]
        return {'score': 0.0, 'correct_count': 0, 'total_count': len(ref_words), 'proper_count': 0, 'semantic_count': 0, 'tokens': tokens}

    alignment = _backtrack(_lcs_table(ref_words, user_words), ref_words, user_words)
    raw, correct_count = _build_raw_tokens(alignment, proper_set)
    merged = _merge_substitutions(raw)

    proper_count = _apply_proper_noun_leniency(merged)
    correct_count += proper_count

    semantic_count = 0
    spans = collect_wrong_spans(merged)
    if spans and semantic_checker is not None:
        pairs = [(ref_p, usr_p) for _, _, ref_p, usr_p in spans]
        for (start, end, _, _), is_equiv in zip(spans, semantic_checker(pairs), strict=False):
            if is_equiv:
                ref_in_span = sum(1 for t in merged[start:end] if t['status'] in ('wrong', 'missing'))
                for tok in merged[start:end]:
                    tok['status'] = 'semantic'
                correct_count += ref_in_span
                semantic_count += ref_in_span

    return {
        'score': round(correct_count / len(ref_words), 4),
        'correct_count': correct_count,
        'total_count': len(ref_words),
        'proper_count': proper_count,
        'semantic_count': semantic_count,
        'tokens': merged,
    }
