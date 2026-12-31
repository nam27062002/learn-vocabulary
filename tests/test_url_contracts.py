"""URL and API contract snapshot tests.

Verifies every expected URL name resolves to the documented path and checks
authentication boundaries so accidental route drift fails loudly.
"""
from django.test import SimpleTestCase, TestCase
from django.urls import reverse


# Active page routes (name, kwargs, expected_path)
EXPECTED_PAGE_ROUTES = [
    ('home', {}, '/'),
    ('dashboard', {}, '/dashboard/'),
    ('add_flashcard', {}, '/add/'),
    ('deck_list', {}, '/decks/'),
    ('deck_detail', {'deck_id': 1}, '/decks/1/'),
    ('delete_deck', {'deck_id': 1}, '/decks/1/delete/'),
    ('favorites', {}, '/favorites/'),
    ('blacklist', {}, '/blacklist/'),
    ('statistics', {}, '/statistics/'),
    ('study', {}, '/study/'),
    ('dictation_list', {}, '/dictation/'),
    ('dictation_practice', {'video_id': 'abc12345678'}, '/dictation/abc12345678/'),
]

# Active API routes (name, kwargs, expected_path)
EXPECTED_ACTIVE_API_ROUTES = [
    ('suggest_words', {}, '/suggest-words/'),
    ('get_word_details_api', {}, '/word-details/'),
    ('create_deck_api', {}, '/api/create-deck/'),
    ('save_flashcards', {}, '/api/save-flashcards/'),
    ('check_word_exists', {}, '/api/check-word-exists/'),
    ('api_search_word_in_decks', {}, '/api/search-word-in-decks/'),
    ('api_get_word_suggestions', {}, '/api/get-word-suggestions/'),
    ('delete_flashcard', {}, '/api/delete-flashcard/'),
    ('api_update_flashcard', {}, '/api/update-flashcard/'),
    ('api_update_deck_name', {}, '/api/update-deck-name/'),
    ('translate_to_vietnamese', {}, '/api/translate-to-vietnamese/'),
    ('api_audio_proxy', {}, '/api/audio-proxy/'),
    ('api_fetch_missing_audio', {}, '/api/fetch-missing-audio/'),
    ('api_fetch_audio_for_card', {}, '/api/fetch-audio-for-card/'),
    ('api_fetch_enhanced_audio', {}, '/api/fetch-enhanced-audio/'),
    ('api_update_flashcard_audio', {}, '/api/update-flashcard-audio/'),
    ('api_next_question', {}, '/api/study/next-question/'),
    ('api_submit_answer', {}, '/api/study/submit-answer/'),
    ('api_end_study_session', {}, '/api/study/end-session/'),
    ('api_get_incorrect_words_count', {}, '/api/incorrect-words/count/'),
    ('api_list_decks', {}, '/api/decks/'),
    ('api_toggle_favorite', {}, '/api/favorites/toggle/'),
    ('api_get_favorites_count', {}, '/api/favorites/count/'),
    ('api_check_favorite_status', {}, '/api/favorites/check/'),
    ('api_blacklist', {}, '/api/blacklist/'),
    ('api_toggle_blacklist', {}, '/api/blacklist/toggle/'),
    ('api_check_blacklist_status', {}, '/api/blacklist/check/'),
    ('api_set_language', {}, '/api/set-language/'),
    ('api_ai_word_examples', {}, '/api/ai/word-examples/'),
    ('api_vstep_suggestions', {}, '/api/ai/vstep-suggestions/'),
    ('api_generate_word_image', {}, '/api/ai/generate-image/'),
    ('api_save_generated_image', {}, '/api/ai/save-generated-image/'),
    ('dictation_process_video', {}, '/api/dictation/process-video/'),
    ('dictation_check_answer', {}, '/api/dictation/check-answer/'),
    ('dictation_save_attempt', {}, '/api/dictation/save-attempt/'),
    ('dictation_progress', {'video_id': 'abc12345678'}, '/api/dictation/progress/abc12345678/'),
    ('dictation_generate_quiz', {'video_id': 'abc12345678'}, '/api/dictation/quiz/generate/abc12345678/'),
    ('dictation_submit_quiz', {'quiz_id': 1}, '/api/dictation/quiz/submit/1/'),
    ('upload_avatar', {}, '/profile/avatar/'),
]

class URLContractSnapshotTest(SimpleTestCase):
    def test_all_active_page_routes_resolve(self):
        for name, kwargs, expected_path in EXPECTED_PAGE_ROUTES:
            with self.subTest(route=name):
                self.assertEqual(reverse(name, kwargs=kwargs), expected_path)

    def test_all_active_api_routes_resolve(self):
        for name, kwargs, expected_path in EXPECTED_ACTIVE_API_ROUTES:
            with self.subTest(route=name):
                self.assertEqual(reverse(name, kwargs=kwargs), expected_path)


class RouteAuthBoundaryTest(TestCase):
    """Unauthenticated requests to protected pages and APIs must redirect to login."""

    PROTECTED_GET_PATHS = [
        '/dashboard/',
        '/add/',
        '/decks/',
        '/favorites/',
        '/blacklist/',
        '/statistics/',
        '/study/',
        '/dictation/',
        '/api/decks/',
        '/api/favorites/count/',
        '/api/blacklist/',
        '/api/study/next-question/',
        '/api/incorrect-words/count/',
    ]

    def test_protected_routes_require_login(self):
        for path in self.PROTECTED_GET_PATHS:
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 302)
                self.assertIn('/accounts/login/', response['Location'])

    def test_home_redirects_anonymous_to_login(self):
        response = self.client.get('/')
        self.assertEqual(response.status_code, 302)
        self.assertIn('/accounts/login/', response['Location'])
