"""Favorites and Blacklist pages and API views."""
from django.contrib.auth.decorators import login_required
from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.http import require_GET, require_POST

from core.json_responses import handle_api_errors, parse_json_body
from vocabulary.serializers import parse_int_list
from vocabulary.services import curation_service


@login_required
def favorites_page(request):
    context = curation_service.get_favorites_page(request.user, request.GET.get('page'))
    return render(request, 'vocabulary/favorites.html', context)


@login_required
@require_POST
@handle_api_errors()
def api_toggle_favorite(request):
    data = parse_json_body(request)
    return JsonResponse(curation_service.toggle_favorite(request.user, data.get('card_id')))


@login_required
@require_GET
@handle_api_errors()
def api_get_favorites_count(request):
    return JsonResponse({'success': True, 'count': curation_service.get_favorites_count(request.user)})


@login_required
@require_GET
@handle_api_errors()
def api_check_favorite_status(request):
    card_ids = parse_int_list(request.GET.getlist('card_ids[]'))
    status = curation_service.check_favorite_status(request.user, card_ids)
    return JsonResponse({'success': True, 'favorites': status})


@login_required
def blacklist_page(request):
    return render(request, 'vocabulary/blacklist_management.html')


@login_required
@require_POST
@handle_api_errors()
def api_toggle_blacklist(request):
    data = parse_json_body(request)
    return JsonResponse(curation_service.toggle_blacklist(request.user, data.get('card_id')))


@login_required
@require_GET
@handle_api_errors()
def api_check_blacklist_status(request):
    card_ids = parse_int_list(request.GET.getlist('card_ids[]'))
    status = curation_service.check_blacklist_status(request.user, card_ids)
    return JsonResponse({'success': True, 'blacklists': status})


@login_required
@handle_api_errors()
def api_blacklist(request):
    if request.method == 'GET':
        if request.GET.get('all_ids', '').lower() == 'true':
            return JsonResponse({
                'success': True,
                'all_ids': curation_service.get_all_blacklisted_ids(request.user),
            })
        result = curation_service.query_blacklist(
            request.user,
            search_query=request.GET.get('q', ''),
            cefr_filter=request.GET.get('cefr_level', ''),
            sort_by=request.GET.get('sort', '-blacklisted_at'),
            page_number=request.GET.get('page', 1),
            page_size=int(request.GET.get('page_size', 20)),
        )
        return JsonResponse(result)

    if request.method == 'POST':
        data = parse_json_body(request)
        deleted_count = curation_service.bulk_remove_blacklist(request.user, data.get('card_ids', []))
        return JsonResponse({'success': True, 'message': f'{deleted_count} words removed from blacklist.'})

    return JsonResponse({'error': 'Invalid request method'}, status=405)
