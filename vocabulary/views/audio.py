"""Pronunciation audio fetch, update, and proxy API views."""
from django.contrib.auth.decorators import login_required
from django.http import HttpResponse, JsonResponse
from django.views.decorators.http import require_GET, require_POST

from core.json_responses import handle_api_errors, parse_json_body
from vocabulary.services import audio_service


@login_required
@require_POST
@handle_api_errors()
def api_fetch_missing_audio(request):
    data = parse_json_body(request)
    result = audio_service.fetch_missing_audio_for_deck(request.user, data.get('deck_id'))
    return JsonResponse(result)


@login_required
@require_POST
@handle_api_errors()
def api_fetch_audio_for_card(request):
    data = parse_json_body(request)
    result = audio_service.fetch_audio_for_card(request.user, data.get('card_id'))
    return JsonResponse(result)


@login_required
@require_POST
@handle_api_errors()
def api_fetch_enhanced_audio(request):
    data = parse_json_body(request)
    result = audio_service.fetch_enhanced_audio_options(
        request.user,
        data.get('card_id'),
        data.get('word'),
    )
    return JsonResponse(result)


@login_required
@require_POST
@handle_api_errors()
def api_update_flashcard_audio(request):
    data = parse_json_body(request)
    result = audio_service.update_card_audio(
        request.user,
        data.get('card_id'),
        data.get('audio_url'),
    )
    return JsonResponse(result)


@login_required
@require_GET
@handle_api_errors()
def api_audio_proxy(request):
    content, content_type = audio_service.proxy_audio(request.user, request.GET.get('url', ''))
    response = HttpResponse(content, content_type=content_type)
    response['Content-Disposition'] = 'inline'
    response['Cache-Control'] = 'private, max-age=86400'
    return response
