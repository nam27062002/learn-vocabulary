"""Pure Python unit tests for dictation.domain (zero DB, zero HTTP)."""
import json

from django.test import SimpleTestCase

from dictation.domain.checker import compare_transcripts, get_proper_noun_set, normalize
from dictation.domain.quiz_parser import grade_quiz_answers, parse_quiz_questions
from dictation.domain.segmenter import build_segments, extract_video_id


class DictationDomainTest(SimpleTestCase):
    def test_checker_handles_empty_proper_noun_and_semantic_callback(self):
        self.assertEqual(normalize("Don't stop!"), ['dont', 'stop'])
        self.assertEqual(get_proper_noun_set('Today I met Alice in Paris.'), {'alice', 'paris'})

        self.assertEqual(compare_transcripts('', 'anything')['score'], 1.0)
        self.assertEqual(compare_transcripts('hello world', '')['score'], 0.0)

        res = compare_transcripts(
            'We went to London.',
            'We went to Londan.',
            semantic_checker=lambda pairs: [False] * len(pairs),
        )
        self.assertEqual(res['proper_count'], 1)
        self.assertEqual(res['score'], 1.0)

        sem = compare_transcripts(
            'It is 80c.',
            'It is eighty celsius.',
            semantic_checker=lambda pairs: [True] * len(pairs),
        )
        self.assertEqual(sem['semantic_count'], 1)
        self.assertEqual(sem['score'], 1.0)

    def test_segmenter_video_id_and_flush_rules(self):
        self.assertEqual(extract_video_id('https://youtu.be/12345678901'), '12345678901')
        self.assertIsNone(extract_video_id('invalid'))

        segs = build_segments([
            {'text': '<i>First</i> sentence.', 'start': 0.0, 'duration': 4.5},
            {'text': 'Second part', 'start': 4.5, 'duration': 13.0},
        ])
        self.assertEqual(len(segs), 2)
        self.assertEqual(segs[0]['transcript'], 'First sentence.')

    def test_quiz_parser_and_grader(self):
        payload = json.dumps([
            {'order': i, 'question': f'Q{i}?', 'a': '1', 'b': '2', 'c': '3', 'd': '4', 'answer': 'a'}
            for i in range(1, 11)
        ])
        parsed = parse_quiz_questions(payload)
        self.assertEqual(len(parsed), 10)

        score, correct, total, results, sanitized = grade_quiz_answers(
            [(1, 'a'), (2, 'b')],
            {'1': 'a', '2': 'c'},
        )
        self.assertEqual((score, correct, total), (0.5, 1, 2))
        self.assertEqual(sanitized, {'1': 'a', '2': 'c'})

        with self.assertRaises(ValueError):
            grade_quiz_answers([(1, 'a')], {'1': 'z'})
