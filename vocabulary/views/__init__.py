"""Vocabulary views package — thin per-domain modules re-exported for compatibility."""
from vocabulary.domain.distractors import filter_semantic_distractors as _filter_semantic_distractors
from vocabulary.domain.study_selection import (
    DIFFICULTY_WEIGHTS,
    MAX_DAILY_REVIEWS,
    MIN_DISTRACTORS,
    SIMILARITY_THRESHOLD,
)
from vocabulary.services.study_service import (
    select_next_card_by_difficulty as _get_next_card_enhanced,
)
from vocabulary.services.study_service import (
    update_card_difficulty as _update_card_difficulty,
)

from .audio import (
    api_audio_proxy,
    api_fetch_audio_for_card,
    api_fetch_enhanced_audio,
    api_fetch_missing_audio,
    api_update_flashcard_audio,
)
from .curation import (
    api_blacklist,
    api_check_blacklist_status,
    api_check_favorite_status,
    api_get_favorites_count,
    api_toggle_blacklist,
    api_toggle_favorite,
    blacklist_page,
    favorites_page,
)
from .dashboard import dashboard, home_redirect
from .decks import (
    api_list_decks,
    api_update_deck_name,
    create_deck_api,
    deck_detail,
    deck_list,
    delete_deck,
)
from .enrichment import (
    api_ai_word_examples,
    api_generate_word_image,
    api_save_generated_image,
    api_vstep_suggestions,
    get_word_details_api,
    suggest_words,
    translate_to_vietnamese,
)
from .flashcards import (
    add_flashcard_view,
    api_get_word_suggestions,
    api_search_word_in_decks,
    api_update_flashcard,
    check_word_exists,
    delete_flashcard,
    save_flashcards,
)
from .preferences import api_set_language
from .statistics import statistics_view
from .study import (
    api_end_study_session,
    api_get_incorrect_words_count,
    api_next_question,
    api_submit_answer,
    study_page,
)

SPACED_REPETITION_CONFIG = {
    'MAX_DAILY_REVIEWS': MAX_DAILY_REVIEWS,
    'SIMILARITY_THRESHOLD': SIMILARITY_THRESHOLD,
    'MIN_DISTRACTORS': MIN_DISTRACTORS,
    'DIFFICULTY_WEIGHTS': DIFFICULTY_WEIGHTS,
}

__all__ = [
    'SPACED_REPETITION_CONFIG',
    '_filter_semantic_distractors',
    '_get_next_card_enhanced',
    '_update_card_difficulty',
    'add_flashcard_view',
    'api_ai_word_examples',
    'api_audio_proxy',
    'api_blacklist',
    'api_check_blacklist_status',
    'api_check_favorite_status',
    'api_end_study_session',
    'api_fetch_audio_for_card',
    'api_fetch_enhanced_audio',
    'api_fetch_missing_audio',
    'api_generate_word_image',
    'api_get_favorites_count',
    'api_get_incorrect_words_count',
    'api_get_word_suggestions',
    'api_list_decks',
    'api_next_question',
    'api_save_generated_image',
    'api_search_word_in_decks',
    'api_set_language',
    'api_submit_answer',
    'api_toggle_blacklist',
    'api_toggle_favorite',
    'api_update_deck_name',
    'api_update_flashcard',
    'api_update_flashcard_audio',
    'api_vstep_suggestions',
    'blacklist_page',
    'check_word_exists',
    'create_deck_api',
    'dashboard',
    'deck_detail',
    'deck_list',
    'delete_deck',
    'delete_flashcard',
    'favorites_page',
    'get_word_details_api',
    'home_redirect',
    'save_flashcards',
    'statistics_view',
    'study_page',
    'suggest_words',
    'translate_to_vietnamese',
]
