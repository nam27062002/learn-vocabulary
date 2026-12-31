"""Characterization tests for dictation checker, YouTube segmentation, and views."""
import json
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.urls import reverse

from dictation.domain.checker import compare_transcripts, normalize
from dictation.domain.segmenter import build_segments, extract_video_id
from dictation.models import DictationAttempt, DictationSegment, DictationVideo

User = get_user_model()


class DictationDomainCharacterizationTest(SimpleTestCase):
    def test_extract_video_id_formats(self):
        self.assertEqual(extract_video_id('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
        self.assertEqual(extract_video_id('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10'), 'dQw4w9WgXcQ')
        self.assertEqual(extract_video_id('https://youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
        self.assertEqual(extract_video_id('https://www.youtube.com/embed/dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
        self.assertIsNone(extract_video_id('https://example.com/not-youtube'))

    def test_build_segments_merges_and_flushes_at_sentence_and_max_duration(self):
        entries = [
            {'text': 'Hello <b>world</b>.', 'start': 0.0, 'duration': 5.0},
            {'text': 'Second part', 'start': 5.0, 'duration': 7.0},
            {'text': 'continues here', 'start': 12.0, 'duration': 6.0},
        ]
        segments = build_segments(entries, max_duration=12.0, min_duration=4.0)
        self.assertEqual(len(segments), 2)
        self.assertEqual(segments[0]['transcript'], 'Hello world.')
        self.assertEqual(segments[0]['order'], 1)
        self.assertEqual(segments[1]['transcript'], 'Second part continues here')
        self.assertEqual(segments[1]['order'], 2)

    def test_checker_exact_wrong_proper_noun_and_semantic_mocked(self):
        self.assertEqual(normalize("Hello, world! It's 2026."), ['hello', 'world', 'its', '2026'])

        exact = compare_transcripts('Hello world.', 'hello world')
        self.assertEqual(exact['score'], 1.0)
        self.assertEqual(exact['correct_count'], 2)

        proper = compare_transcripts(
            'We visited London yesterday.',
            'We visited Londan yesterday.',
            semantic_checker=lambda pairs: [False] * len(pairs),
        )
        self.assertEqual(proper['proper_count'], 1)
        self.assertEqual(proper['score'], 1.0)

        sem = compare_transcripts(
            'He is gonna go.',
            'He is going to go.',
            semantic_checker=lambda pairs: [True] * len(pairs),
        )
        self.assertGreaterEqual(sem['semantic_count'], 1)
        self.assertEqual(sem['score'], 1.0)


class DictationViewsCharacterizationTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create(email='dict_user@example.com')

    def setUp(self):
        self.client.force_login(self.user)

    def test_process_video_practice_check_save_and_progress(self):
        fake_entries = [
            {'text': 'Welcome to the show.', 'start': 0.0, 'duration': 5.0},
            {'text': 'Today we learn English.', 'start': 5.0, 'duration': 5.0},
        ]
        with (
            patch('dictation.services.video_service.YouTubeClient.fetch_subtitles', return_value=(fake_entries, 'cc')),
            patch(
                'dictation.services.video_service.YouTubeClient.fetch_metadata',
                return_value=('Test Video', 'https://img/1.jpg', 'Chan'),
            ),
        ):
            resp = self.client.post(
                reverse('dictation_process_video'),
                data=json.dumps({'url': 'https://youtu.be/abc12345678'}),
                content_type='application/json',
            )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body['video_id'], 'abc12345678')
        self.assertEqual(body['segment_count'], 2)
        self.assertFalse(body['already_exists'])

        self.assertEqual(self.client.get(reverse('dictation_list')).status_code, 200)
        self.assertEqual(
            self.client.get(reverse('dictation_practice', kwargs={'video_id': 'abc12345678'})).status_code,
            200,
        )

        seg = DictationSegment.objects.get(video__video_id='abc12345678', order=1)

        with patch('dictation.services.checking_service._batch_semantic_check', return_value=[]):
            chk = self.client.post(
                reverse('dictation_check_answer'),
                data=json.dumps({'segment_id': seg.id, 'user_input': 'Welcome to the show'}),
                content_type='application/json',
            )
        self.assertEqual(chk.status_code, 200)
        self.assertEqual(chk.json()['score'], 1.0)
        self.assertEqual(chk.json()['transcript'], 'Welcome to the show.')

        save = self.client.post(
            reverse('dictation_save_attempt'),
            data=json.dumps({
                'segment_id': seg.id,
                'user_input': 'Welcome to the show',
                'score': 1.0,
                'revealed_answer': False,
            }),
            content_type='application/json',
        )
        self.assertEqual(save.status_code, 200)
        self.assertEqual(DictationAttempt.objects.count(), 1)

        prog = self.client.get(reverse('dictation_progress', kwargs={'video_id': 'abc12345678'}))
        self.assertEqual(prog.status_code, 200)
        self.assertEqual(prog.json()['progress'][str(seg.id)]['score'], 1.0)

        resp2 = self.client.post(
            reverse('dictation_process_video'),
            data=json.dumps({'url': 'https://youtu.be/abc12345678'}),
            content_type='application/json',
        )
        self.assertTrue(resp2.json()['already_exists'])
        self.assertEqual(DictationVideo.objects.count(), 1)
