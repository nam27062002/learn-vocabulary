"""Deck pages and deck management API views."""
from django.contrib.auth.decorators import login_required
from django.http import JsonResponse
from django.shortcuts import redirect, render
from django.views.decorators.http import require_GET, require_POST

from core.exceptions import NotFoundError
from core.json_responses import handle_api_errors, parse_json_body
from vocabulary.services import deck_service


@login_required
def deck_list(request):
    decks = deck_service.list_decks_with_counts(request.user)
    return render(request, 'vocabulary/deck_list.html', {'decks': decks})


@login_required
def deck_detail(request, deck_id):
    try:
        context = deck_service.get_deck_detail_context(request.user, deck_id)
    except NotFoundError:
        return redirect('deck_list')
    return render(request, 'vocabulary/deck_detail.html', context)


@login_required
@require_POST
def delete_deck(request, deck_id):
    is_ajax = request.headers.get('X-Requested-With') == 'XMLHttpRequest'
    try:
        deck_name = deck_service.delete_deck(request.user, deck_id)
        if is_ajax:
            return JsonResponse({
                'success': True,
                'message': f'Deck "{deck_name}" has been deleted successfully.',
            })
        return redirect('deck_list')
    except NotFoundError as exc:
        if is_ajax:
            return JsonResponse({'success': False, 'error': exc.message}, status=404)
        return redirect('deck_list')


@login_required
@require_GET
def api_list_decks(request):
    return JsonResponse({'decks': deck_service.list_user_decks(request.user)})


@login_required
@require_POST
@handle_api_errors()
def create_deck_api(request):
    data = parse_json_body(request)
    deck = deck_service.create_deck(request.user, data.get('name', ''))
    return JsonResponse({'success': True, 'deck': {'id': deck.id, 'name': deck.name}})


@login_required
@require_POST
@handle_api_errors()
def api_update_deck_name(request):
    data = parse_json_body(request)
    deck = deck_service.rename_deck(request.user, data.get('deck_id'), data.get('name', ''))
    return JsonResponse({'success': True, 'deck': {'id': deck.id, 'name': deck.name}})
