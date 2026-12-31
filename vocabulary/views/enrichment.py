"""Word lookup, suggestions, translation, AI, and image-generation API views."""
from django.contrib.auth.decorators import login_required
from django.http import JsonResponse
from django.views.decorators.http import require_GET, require_POST

from core.json_responses import handle_api_errors, parse_json_body
from vocabulary.services import enrichment_service


@login_required
def suggest_words(request):
    suggestions = enrichment_service.suggest_words(request.GET.get('q', ''))
    return JsonResponse(suggestions, safe=False)


@login_required
@handle_api_errors(include_success=False)
def get_word_details_api(request):
    details = enrichment_service.lookup_word_details(request.GET.get('word', ''))
    return JsonResponse(details, safe=False)


@login_required
@require_GET
@handle_api_errors(include_success=False)
def translate_to_vietnamese(request):
    translated = enrichment_service.translate_text(request.GET.get('text', ''))
    return JsonResponse({'translated_text': translated})


@login_required
@require_GET
@handle_api_errors()
def api_ai_word_examples(request):
    word = request.GET.get('word', '').strip()
    sentences = enrichment_service.get_ai_word_examples(word)
    return JsonResponse({'success': True, 'word': word, 'sentences': sentences})


@login_required
@require_POST
@handle_api_errors()
def api_vstep_suggestions(request):
    words = enrichment_service.get_user_vstep_suggestions(request.user)
    return JsonResponse({'success': True, 'words': words})


@login_required
@handle_api_errors()
def api_generate_word_image(request):
    word = request.GET.get('word', '')
    definition = request.GET.get('definition', '').strip()
    result = enrichment_service.generate_word_image(word, definition)
    if result:
        return JsonResponse({'success': True, **result})
    return JsonResponse({'success': False, 'error': 'Image generation failed'}, status=500)


@login_required
@require_POST
@handle_api_errors()
def api_save_generated_image(request):
    data = parse_json_body(request)
    result = enrichment_service.save_generated_image_for_card(request.user, data.get('flashcard_id'))
    if not result:
        return JsonResponse({'success': False, 'error': 'Image generation failed'})
    return JsonResponse(result)
