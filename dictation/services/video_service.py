"""Dictation video processing, attempt saving, and progress query use-cases."""
from __future__ import annotations

import logging
from typing import Any

from django.db import transaction

from core.exceptions import ExternalServiceError, NotFoundError, ValidationError
from core.integrations.ports import TranscriptProvider
from core.integrations.youtube import YouTubeClient
from dictation.domain.segmenter import build_segments, extract_video_id
from dictation.models import DictationAttempt, DictationSegment, DictationVideo

logger = logging.getLogger(__name__)

LONG_VIDEO_THRESHOLD_SECONDS = 1800


def list_processed_videos():
    return DictationVideo.objects.filter(is_processed=True).select_related('added_by')


def get_video_practice_data(video_id: str) -> tuple[DictationVideo, list[dict[str, Any]]]:
    try:
        video = DictationVideo.objects.get(video_id=video_id, is_processed=True)
    except DictationVideo.DoesNotExist as exc:
        raise NotFoundError('Video not found') from exc

    segments = list(video.segments.values('id', 'order', 'start_time', 'end_time', 'word_count'))
    return video, segments


def process_youtube_video(
    user,
    url: str,
    *,
    confirm_long: bool = False,
    transcript_provider: TranscriptProvider | None = None,
) -> tuple[dict[str, Any], int]:
    cleaned_url = (url or '').strip()
    if not cleaned_url:
        raise ValidationError('URL is required')

    video_id = extract_video_id(cleaned_url)
    if not video_id:
        raise ValidationError('Could not parse YouTube video ID from URL')

    existing = DictationVideo.objects.filter(video_id=video_id, is_processed=True).first()
    if existing:
        return {
            'video_id': existing.video_id,
            'title': existing.title,
            'segment_count': existing.segment_count,
            'already_exists': True,
        }, 200

    provider = transcript_provider or YouTubeClient()
    try:
        entries, source = provider.fetch_subtitles(video_id)
    except (ExternalServiceError, Exception) as exc:
        logger.warning('Subtitle fetch failed for %s: %s', video_id, exc)
        return {'error': str(exc)}, 422

    total_duration = sum(float(e.get('duration', 0)) for e in entries)
    if total_duration > LONG_VIDEO_THRESHOLD_SECONDS and not confirm_long:
        minutes = int(total_duration // 60)
        return {
            'warning': (
                f'This video is {minutes} minutes long and will generate many segments. '
                f'Re-submit with confirm_long=true to proceed.'
            ),
            'duration_seconds': int(total_duration),
        }, 200

    segment_dicts = build_segments(entries)
    if not segment_dicts:
        return {'error': 'No segments could be extracted from subtitles'}, 422

    title, thumbnail, channel = provider.fetch_metadata(video_id)

    with transaction.atomic():
        video_obj, _ = DictationVideo.objects.get_or_create(
            video_id=video_id,
            defaults={
                'title': title,
                'thumbnail_url': thumbnail,
                'channel_name': channel,
                'duration_seconds': int(total_duration) if total_duration else None,
                'subtitle_source': source,
                'added_by': user,
                'segment_count': len(segment_dicts),
                'is_processed': True,
            },
        )
        DictationSegment.objects.bulk_create(
            [
                DictationSegment(
                    video=video_obj,
                    order=s['order'],
                    start_time=s['start_time'],
                    end_time=s['end_time'],
                    transcript=s['transcript'],
                    word_count=s['word_count'],
                )
                for s in segment_dicts
            ],
            ignore_conflicts=True,
        )
        video_obj.segment_count = len(segment_dicts)
        video_obj.is_processed = True
        video_obj.save(update_fields=['segment_count', 'is_processed'])

    return {
        'video_id': video_obj.video_id,
        'title': video_obj.title,
        'thumbnail_url': video_obj.thumbnail_url,
        'channel_name': video_obj.channel_name,
        'segment_count': len(segment_dicts),
        'subtitle_source': source,
        'already_exists': False,
    }, 200


def save_attempt(
    user,
    *,
    segment_id: int | None,
    user_input: str,
    score: float | None,
    revealed: bool = False,
) -> dict[str, Any]:
    if segment_id is None or score is None:
        raise ValidationError('segment_id and score are required')
    try:
        segment = DictationSegment.objects.get(id=segment_id)
    except DictationSegment.DoesNotExist as exc:
        raise NotFoundError('Segment not found') from exc

    attempt = DictationAttempt.objects.create(
        user=user,
        segment=segment,
        user_input=user_input,
        score=float(score),
        revealed_answer=bool(revealed),
    )
    return {'id': attempt.id, 'score': attempt.score}


def get_user_progress(user, video_id: str) -> dict[int, dict[str, Any]]:
    try:
        video = DictationVideo.objects.get(video_id=video_id, is_processed=True)
    except DictationVideo.DoesNotExist as exc:
        raise NotFoundError('Video not found') from exc

    segment_ids = list(video.segments.values_list('id', flat=True))
    return DictationAttempt.objects.latest_per_segment_for_user(user, segment_ids)
