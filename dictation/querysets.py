"""Reusable ORM QuerySets for dictation aggregates."""
from __future__ import annotations

from django.db import models


class DictationAttemptQuerySet(models.QuerySet):
    def latest_per_segment_for_user(self, user, segment_ids) -> dict[int, dict]:
        """Fetch latest attempt per segment in a single query ordered newest-first."""
        rows = (
            self.filter(user=user, segment_id__in=segment_ids)
            .order_by('segment_id', '-created_at', '-id')
            .values('segment_id', 'score', 'revealed_answer')
        )
        progress: dict[int, dict] = {}
        for row in rows:
            seg_id = row['segment_id']
            if seg_id not in progress:
                progress[seg_id] = {
                    'score': row['score'],
                    'revealed': row['revealed_answer'],
                }
        return progress
