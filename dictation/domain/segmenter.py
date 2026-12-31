"""Pure YouTube URL parsing and transcript segmentation rules."""
from __future__ import annotations

import re
from typing import Any

_YT_PATTERNS = (
    r'(?:https?://)?youtu\.be/([A-Za-z0-9_-]{11})',
    r'(?:https?://)?(?:www\.)?youtube\.com/watch\?.*v=([A-Za-z0-9_-]{11})',
    r'(?:https?://)?(?:www\.)?youtube\.com/shorts/([A-Za-z0-9_-]{11})',
    r'(?:https?://)?(?:www\.)?youtube\.com/embed/([A-Za-z0-9_-]{11})',
)


def extract_video_id(url: str) -> str | None:
    """Extract an 11-character YouTube video ID from common URL formats."""
    cleaned = (url or '').strip()
    for pattern in _YT_PATTERNS:
        match = re.match(pattern, cleaned)
        if match:
            return match.group(1)
    return None


def clean_transcript_text(text: str) -> str:
    """Strip HTML tags and normalize internal whitespace."""
    no_tags = re.sub(r'<[^>]+>', '', text)
    return re.sub(r'\s+', ' ', no_tags).strip()


def _ends_sentence(text: str) -> bool:
    stripped = text.rstrip()
    return bool(stripped) and stripped[-1] in '.?!'


def build_segments(
    transcript_entries: list[dict[str, Any]],
    *,
    max_duration: float = 12.0,
    min_duration: float = 4.0,
) -> list[dict[str, Any]]:
    """Merge caption entries into dictation-sized segments."""
    segments: list[dict[str, Any]] = []
    parts: list[str] = []
    start_ts: float | None = None
    end_ts: float = 0.0

    def _flush(order_idx: int) -> None:
        nonlocal parts, start_ts, end_ts
        if not parts or start_ts is None:
            return
        text = ' '.join(parts).strip()
        segments.append({
            'order': order_idx,
            'start_time': round(start_ts, 3),
            'end_time': round(end_ts, 3),
            'transcript': text,
            'word_count': len(text.split()),
        })
        parts = []
        start_ts = None
        end_ts = 0.0

    order = 1
    for entry in transcript_entries:
        text = clean_transcript_text(str(entry.get('text', '')))
        if not text:
            continue
        start = float(entry.get('start', 0))
        end = start + float(entry.get('duration', 0))
        if start_ts is None:
            start_ts = start
        parts.append(text)
        end_ts = end
        duration = end_ts - start_ts

        if duration >= max_duration or (duration >= min_duration and _ends_sentence(text)):
            _flush(order)
            order += 1

    _flush(order)
    return segments
