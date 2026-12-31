"""Flashcard pages and CRUD / search API views."""
from django.contrib.auth.decorators import login_required
from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.http import require_GET, require_POST

from core.exceptions import AppError, NotFoundError
from core.json_responses import handle_api_errors, parse_json_body
from vocabulary.models import Deck
from vocabulary.serializers import parse_multipart_flashcards, serialize_flashcard_detail
from vocabulary.services import flashcard_service


@login_required
def add_flashcard_view(request):
    decks = Deck.objects.for_user(request.user)
    return render(request, 'vocabulary/add_flashcard.html', {'decks': decks})


@login_required
@require_POST
@handle_api_errors()
def save_flashcards(request):
    cards_data = parse_multipart_flashcards(request.POST, request.FILES)
    saved_words = flashcard_service.save_flashcards_batch(
        request.user,
        request.POST.get('deck_id'),
        cards_data,
    )
    if not saved_words:
        return JsonResponse({'success': False, 'error': 'No valid flashcard data received.'})
    return JsonResponse({'success': True, 'saved': saved_words})


@login_required
@require_GET
def check_word_exists(request):
    exists = flashcard_service.check_word_exists(request.user, request.GET.get('word', ''))
    return JsonResponse({'exists': exists})


@login_required
@require_GET
@handle_api_errors()
def api_search_word_in_decks(request):
    result = flashcard_service.search_words_in_decks(request.user, request.GET.get('word', ''))
    return JsonResponse(result)


@login_required
@require_GET
@handle_api_errors()
def api_get_word_suggestions(request):
    suggestions = flashcard_service.get_word_autocomplete(request.user, request.GET.get('partial', ''))
    return JsonResponse({'success': True, 'suggestions': suggestions})


@login_required
@require_POST
def delete_flashcard(request):
    try:
        if request.content_type == 'application/json':
            card_id = parse_json_body(request).get('id')
        else:
            card_id = request.POST.get('id')
        flashcard_service.delete_flashcard(request.user, card_id)
        return JsonResponse({'success': True})
    except NotFoundError:
        return JsonResponse({'success': False, 'error': 'Flashcard not found'})
    except AppError as exc:
        return JsonResponse({'success': False, 'error': exc.message})


@login_required
@require_POST
@handle_api_errors()
def api_update_flashcard(request):
    data = parse_json_body(request)
    card = flashcard_service.update_flashcard(request.user, data)
    return JsonResponse({'success': True, 'card': serialize_flashcard_detail(card)})
