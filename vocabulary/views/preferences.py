"""User preference API views (manual UI language switch)."""
from django.http import JsonResponse
from django.views.decorators.http import require_POST

from core.json_responses import handle_api_errors, parse_json_body


@require_POST
@handle_api_errors()
def api_set_language(request):
    data = parse_json_body(request, allow_empty=True)
    lang = (data.get('language') or '').strip().lower()
    if lang not in ('en', 'vi'):
        return JsonResponse({'success': False, 'error': 'Invalid language'}, status=400)

    request.session['django_language'] = lang
    request.session.save()
    return JsonResponse({'success': True, 'language': lang})
