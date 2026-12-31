"""Page URL routes for the vocabulary app."""
from django.urls import path

from vocabulary.views.curation import blacklist_page, favorites_page
from vocabulary.views.dashboard import dashboard, home_redirect
from vocabulary.views.decks import deck_detail, deck_list, delete_deck
from vocabulary.views.enrichment import get_word_details_api, suggest_words
from vocabulary.views.flashcards import add_flashcard_view
from vocabulary.views.statistics import statistics_view
from vocabulary.views.study import study_page

urlpatterns = [
    path('', home_redirect, name='home'),
    path('dashboard/', dashboard, name='dashboard'),
    path('add/', add_flashcard_view, name='add_flashcard'),
    path('suggest-words/', suggest_words, name='suggest_words'),
    path('word-details/', get_word_details_api, name='get_word_details_api'),
    path('decks/', deck_list, name='deck_list'),
    path('decks/<int:deck_id>/', deck_detail, name='deck_detail'),
    path('decks/<int:deck_id>/delete/', delete_deck, name='delete_deck'),
    path('favorites/', favorites_page, name='favorites'),
    path('blacklist/', blacklist_page, name='blacklist'),
    path('statistics/', statistics_view, name='statistics'),
    path('study/', study_page, name='study'),
]
