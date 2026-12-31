"""JSON API URL routes for the vocabulary app, grouped by domain."""
from django.urls import path

from vocabulary.views.audio import (
    api_audio_proxy,
    api_fetch_audio_for_card,
    api_fetch_enhanced_audio,
    api_fetch_missing_audio,
    api_update_flashcard_audio,
)
from vocabulary.views.curation import (
    api_blacklist,
    api_check_blacklist_status,
    api_check_favorite_status,
    api_get_favorites_count,
    api_toggle_blacklist,
    api_toggle_favorite,
)
from vocabulary.views.decks import (
    api_list_decks,
    api_update_deck_name,
    create_deck_api,
)
from vocabulary.views.enrichment import (
    api_ai_word_examples,
    api_generate_word_image,
    api_save_generated_image,
    api_vstep_suggestions,
    translate_to_vietnamese,
)
from vocabulary.views.flashcards import (
    api_get_word_suggestions,
    api_search_word_in_decks,
    api_update_flashcard,
    check_word_exists,
    delete_flashcard,
    save_flashcards,
)
from vocabulary.views.preferences import api_set_language
from vocabulary.views.study import (
    api_end_study_session,
    api_get_incorrect_words_count,
    api_next_question,
    api_submit_answer,
)

urlpatterns = [
    # Decks & flashcards
    path('api/create-deck/', create_deck_api, name='create_deck_api'),
    path('api/update-deck-name/', api_update_deck_name, name='api_update_deck_name'),
    path('api/decks/', api_list_decks, name='api_list_decks'),
    path('api/save-flashcards/', save_flashcards, name='save_flashcards'),
    path('api/check-word-exists/', check_word_exists, name='check_word_exists'),
    path('api/search-word-in-decks/', api_search_word_in_decks, name='api_search_word_in_decks'),
    path('api/get-word-suggestions/', api_get_word_suggestions, name='api_get_word_suggestions'),
    path('api/delete-flashcard/', delete_flashcard, name='delete_flashcard'),
    path('api/update-flashcard/', api_update_flashcard, name='api_update_flashcard'),

    # Audio
    path('api/audio-proxy/', api_audio_proxy, name='api_audio_proxy'),
    path('api/fetch-missing-audio/', api_fetch_missing_audio, name='api_fetch_missing_audio'),
    path('api/fetch-audio-for-card/', api_fetch_audio_for_card, name='api_fetch_audio_for_card'),
    path('api/fetch-enhanced-audio/', api_fetch_enhanced_audio, name='api_fetch_enhanced_audio'),
    path('api/update-flashcard-audio/', api_update_flashcard_audio, name='api_update_flashcard_audio'),

    # Study
    path('api/study/next-question/', api_next_question, name='api_next_question'),
    path('api/study/submit-answer/', api_submit_answer, name='api_submit_answer'),
    path('api/study/end-session/', api_end_study_session, name='api_end_study_session'),
    path('api/incorrect-words/count/', api_get_incorrect_words_count, name='api_get_incorrect_words_count'),

    # Curation (favorites & blacklist)
    path('api/favorites/toggle/', api_toggle_favorite, name='api_toggle_favorite'),
    path('api/favorites/count/', api_get_favorites_count, name='api_get_favorites_count'),
    path('api/favorites/check/', api_check_favorite_status, name='api_check_favorite_status'),
    path('api/blacklist/', api_blacklist, name='api_blacklist'),
    path('api/blacklist/toggle/', api_toggle_blacklist, name='api_toggle_blacklist'),
    path('api/blacklist/check/', api_check_blacklist_status, name='api_check_blacklist_status'),

    # Enrichment, translation & AI
    path('api/translate-to-vietnamese/', translate_to_vietnamese, name='translate_to_vietnamese'),
    path('api/ai/word-examples/', api_ai_word_examples, name='api_ai_word_examples'),
    path('api/ai/vstep-suggestions/', api_vstep_suggestions, name='api_vstep_suggestions'),
    path('api/ai/generate-image/', api_generate_word_image, name='api_generate_word_image'),
    path('api/ai/save-generated-image/', api_save_generated_image, name='api_save_generated_image'),

    # Preferences
    path('api/set-language/', api_set_language, name='api_set_language'),
]
