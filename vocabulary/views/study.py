"""Study page and interactive study session API views."""
from django.contrib.auth.decorators import login_required
from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.http import require_GET, require_POST

from core.json_responses import handle_api_errors, parse_json_body
from vocabulary.models import Deck, Flashcard
from vocabulary.serializers import parse_int_list
from vocabulary.services import study_service


@login_required
def study_page(request):
    study_service.close_stale_sessions(request.user)
    decks = Deck.objects.for_user(request.user).with_card_counts()
    total_words = Flashcard.objects.for_user(request.user).count()
    return render(request, 'vocabulary/study.html', {
        'decks': decks,
        'total_words_available': total_words,
        'initial_mode': request.GET.get('mode', ''),
        'initial_deck': request.GET.get('deck', ''),
        'auto_start': request.GET.get('autostart', ''),
    })


@login_required
@handle_api_errors(include_success=False)
def api_next_question(request):
    if request.method == 'GET':
        deck_ids = parse_int_list(request.GET.getlist('deck_ids[]'))
        study_mode = request.GET.get('study_mode', 'decks')
        seen_card_ids = parse_int_list(request.GET.getlist('seen_card_ids[]'))
        cefr_levels = request.GET.getlist('cefr_levels[]')
    elif request.method == 'POST':
        data = parse_json_body(request)
        deck_ids = parse_int_list(data.get('deck_ids', []))
        study_mode = data.get('study_mode', 'decks')
        seen_card_ids = parse_int_list(data.get('seen_card_ids', []))
        cefr_levels = data.get('cefr_levels', [])
    else:
        return JsonResponse({'error': 'Method not allowed'}, status=405)

    payload = study_service.get_next_question(
        request.user,
        request.session,
        study_mode=study_mode,
        deck_ids=deck_ids,
        seen_card_ids=seen_card_ids,
        cefr_levels=cefr_levels,
    )
    return JsonResponse(payload)


@login_required
@require_POST
@handle_api_errors()
def api_submit_answer(request):
    data = parse_json_body(request)
    result = study_service.submit_answer(
        request.user,
        request.session,
        card_id=data.get('card_id'),
        correct=bool(data.get('correct')),
        response_time=float(data.get('response_time', 0) or 0),
        question_type=data.get('question_type', 'multiple_choice'),
        grade=data.get('grade'),
    )
    return JsonResponse(result)


@login_required
@require_POST
def api_end_study_session(request):
    summary = study_service.end_active_session(request.user, request.session)
    if summary is None:
        return JsonResponse({'success': False, 'error': 'No active session found'})
    return JsonResponse({'success': True, 'session_summary': summary})


@login_required
@require_GET
@handle_api_errors()
def api_get_incorrect_words_count(request):
    counts = study_service.get_incorrect_words_counts(request.user)
    return JsonResponse({'success': True, 'counts': counts})
