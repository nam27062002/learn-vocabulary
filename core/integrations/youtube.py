"""YouTube subtitles and oEmbed metadata adapter."""
from __future__ import annotations

import logging
from typing import Any

from core.exceptions import ExternalServiceError
from core.http import HttpClient

logger = logging.getLogger(__name__)


def _to_dicts(fetched: Any) -> list[dict[str, Any]]:
    result = []
    for entry in fetched:
        if isinstance(entry, dict):
            result.append(entry)
        else:
            result.append({
                'text': entry.text,
                'start': entry.start,
                'duration': entry.duration,
            })
    return result


class YouTubeClient:
    """Implements TranscriptProvider using youtube-transcript-api and YouTube oEmbed."""

    OEMBED_URL = 'https://www.youtube.com/oembed'

    def __init__(self, http_client: HttpClient | None = None):
        self._http = http_client or HttpClient(default_timeout=5.0, max_retries=1)

    def fetch_subtitles(self, video_id: str) -> tuple[list[dict[str, Any]], str]:
        from youtube_transcript_api import NoTranscriptFound, YouTubeTranscriptApi

        api = YouTubeTranscriptApi()
        transcript_list = api.list(video_id)

        try:
            transcript = transcript_list.find_manually_created_transcript(['en', 'en-US', 'en-GB'])
            return _to_dicts(transcript.fetch()), 'cc'
        except NoTranscriptFound:
            pass

        try:
            transcript = transcript_list.find_generated_transcript(['en', 'en-US', 'en-GB'])
            return _to_dicts(transcript.fetch()), 'auto'
        except NoTranscriptFound:
            pass

        raise ExternalServiceError('No English subtitles found for this video.')

    def fetch_metadata(self, video_id: str) -> tuple[str, str, str]:
        """Fetch (title, thumbnail_url, channel_name) via YouTube oEmbed."""
        try:
            resp = self._http.get(
                self.OEMBED_URL,
                params={'url': f'https://www.youtube.com/watch?v={video_id}', 'format': 'json'},
            )
            data = resp.json()
            return (
                data.get('title', video_id),
                data.get('thumbnail_url', ''),
                data.get('author_name', ''),
            )
        except (ExternalServiceError, ValueError) as exc:
            logger.debug("YouTube oEmbed failed for '%s': %s", video_id, exc)
            return video_id, '', ''
