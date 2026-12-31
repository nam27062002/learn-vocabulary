"""Pure Python unit tests for vocabulary.domain (zero DB, deterministic RNG)."""
import random
from datetime import date

from django.test import SimpleTestCase

from vocabulary.domain.cefr import classify_word, classify_word_fallback, get_level_info
from vocabulary.domain.difficulty import difficulty_label, resolve_difficulty_score
from vocabulary.domain.distractors import build_mc_options, filter_semantic_distractors
from vocabulary.domain.learning_queue import enqueue_card, pop_due_card, remove_card
from vocabulary.domain.statistics import (
    build_daily_chart_series,
    calculate_streak,
    compute_accuracy,
    format_duration_minutes,
)
from vocabulary.domain.study_selection import (
    choose_question_type,
    normalize_question_type,
    pick_difficulty_bucket,
)


class VocabularyDomainTest(SimpleTestCase):
    def test_difficulty_resolution_and_labels(self):
        self.assertEqual(resolve_difficulty_score(correct=False, grade=0), 0.0)
        self.assertEqual(resolve_difficulty_score(correct=True, grade=1), 0.33)
        self.assertEqual(resolve_difficulty_score(correct=True, grade=2), 0.67)
        self.assertEqual(resolve_difficulty_score(correct=True, grade=3), 1.0)
        self.assertEqual(resolve_difficulty_score(correct=True), 0.67)
        self.assertEqual(resolve_difficulty_score(correct=False), 0.0)

        self.assertEqual(difficulty_label(None), 'New')
        self.assertEqual(difficulty_label(0.0), 'Again')
        self.assertEqual(difficulty_label(0.33), 'Hard')
        self.assertEqual(difficulty_label(0.67), 'Good')
        self.assertEqual(difficulty_label(1.0), 'Easy')
        self.assertEqual(difficulty_label(0.5), 'Unknown')

    def test_learning_queue_backoff_pop_and_remove(self):
        q, rep = enqueue_card([], {}, card_id=10, question_type='type', current_index=2)
        self.assertEqual(q[0]['reask_at_index'], 5)  # 2 + min(5, 2 + 1)
        self.assertEqual(rep['10'], 1)

        due_early, q2 = pop_due_card(q, current_index=4)
        self.assertIsNone(due_early)
        self.assertEqual(len(q2), 1)

        due_now, q3 = pop_due_card(q, current_index=5)
        self.assertEqual(due_now, (10, 'type'))
        self.assertEqual(q3, [])

        q4, rep2 = enqueue_card(q, rep, card_id=10, question_type='mc', current_index=5)
        self.assertEqual(q4[-1]['reask_at_index'], 9)  # 5 + min(5, 2 + 2)
        self.assertEqual(rep2['10'], 2)
        self.assertEqual(remove_card(q4, card_id=10), [])

    def test_study_selection_and_question_type(self):
        rng = random.Random(42)
        self.assertIsNone(pick_difficulty_bucket({'again': 0, 'new': 0}, rng=rng))
        self.assertEqual(pick_difficulty_bucket({'again': 0, 'easy': 3}, rng=rng), 'easy')

        self.assertEqual(choose_question_type(has_audio=False, forced_type='dictation'), 'type')
        self.assertEqual(choose_question_type(has_audio=True, forced_type='dictation'), 'dictation')
        # High accuracy eliminates MC completely
        seen = {
            choose_question_type(has_audio=True, session_accuracy=0.9, rng=random.Random(i))
            for i in range(50)
        }
        self.assertNotIn('mc', seen)
        self.assertEqual(normalize_question_type('multiple_choice'), 'mc')
        self.assertEqual(normalize_question_type('input'), 'type')

    def test_distractors_and_mc_options(self):
        filtered = filter_semantic_distractors('apple', ['apples', 'application', 'banana', 'cherry'])
        self.assertEqual(filtered, ['banana', 'cherry'])

        opts = build_mc_options('apple', ['banana', 'cherry', 'mango', 'grape'], rng=random.Random(1))
        self.assertEqual(len(opts), 4)
        self.assertIn('apple', opts)

    def test_cefr_classification_and_metadata(self):
        self.assertEqual(classify_word('resilient', {'C2': {'resilient'}}), 'C2')
        self.assertEqual(classify_word_fallback('cat'), 'A1')
        self.assertEqual(classify_word_fallback('running'), 'A2')
        self.assertEqual(classify_word_fallback('creation'), 'B1')
        self.assertEqual(classify_word_fallback('civilization'), 'B2')
        self.assertEqual(classify_word_fallback('internationalization'), 'C1')
        self.assertEqual(get_level_info('B2')['description'], 'Upper Intermediate')
        self.assertIsNone(get_level_info(None))

    def test_statistics_helpers(self):
        self.assertEqual(compute_accuracy(3, 4), 75.0)
        self.assertEqual(compute_accuracy(0, 0), 0.0)

        today = date(2026, 12, 31)
        dates = [date(2026, 12, 31), date(2026, 12, 30), date(2026, 12, 28)]
        self.assertEqual(calculate_streak(dates, today), 2)

        series = build_daily_chart_series(
            date(2026, 12, 30),
            date(2026, 12, 31),
            {
                date(2026, 12, 31): {
                    'total_study_time_seconds': 300,
                    'total_questions_answered': 10,
                    'accuracy_percentage': 80.0,
                }
            },
        )
        self.assertEqual(series['dates'], ['12/30', '12/31'])
        self.assertEqual(series['study_times'], [0, 5.0])
        self.assertEqual(series['questions_answered'], [0, 10])
        self.assertEqual(format_duration_minutes(3660), '1h 1m')
        self.assertEqual(format_duration_minutes(0), '0m')
