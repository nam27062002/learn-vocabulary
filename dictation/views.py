"""Thin HTTP views for dictation pages and API endpoints."""
import json

from django.contrib.auth.decorators import login_required
from django.http import Http404, JsonResponse
from django.shortcuts import render
from django.views.decorators.http import require_GET, require_POST

from core.exceptions import NotFoundError
from core.json_responses import handle_api_errors, parse_json_body
from dictation.services import checking_service, quiz_service, video_service


@login_required
def video_list(request):
    videos = video_service.list_processed_videos()
    return render(request, 'dictation/video_list.html', {'videos': videos})


@login_required
def practice(request, video_id):
    try:
        video, segments = video_service.get_video_practice_data(video_id)
    except NotFoundError as exc:
        raise Http404(exc.message) from exc
    return render(request, 'dictation/practice.html', {
        'video': video,
        'segments_json': json.dumps(segments),
    })


@login_required
@require_POST
@handle_api_errors(include_success=False)
def api_process_video(request):
    data = parse_json_body(request)
    payload, status = video_service.process_youtube_video(
        request.user,
        data.get('url', ''),
        confirm_long=bool(data.get('confirm_long', False)),
    )
    return JsonResponse(payload, status=status)


@login_required
@require_POST
@handle_api_errors(include_success=False)
def api_check_answer(request):
    data = parse_json_body(request)
    result = checking_service.check_segment_answer(
        data.get('segment_id'),
        data.get('user_input', ''),
    )
    return JsonResponse(result)


@login_required
@require_POST
@handle_api_errors(include_success=False)
def api_save_attempt(request):
    data = parse_json_body(request)
    result = video_service.save_attempt(
        request.user,
        segment_id=data.get('segment_id'),
        user_input=data.get('user_input', ''),
        score=data.get('score'),
        revealed=bool(data.get('revealed_answer', False)),
    )
    return JsonResponse(result)


@login_required
@require_GET
@handle_api_errors(include_success=False)
def api_get_progress(request, video_id):
    progress = video_service.get_user_progress(request.user, video_id)
    return JsonResponse({'progress': progress})


@login_required
@require_POST
@handle_api_errors(include_success=False)
def api_generate_quiz(request, video_id):
    result = quiz_service.create_quiz_for_video(video_id)
    return JsonResponse(result)


@login_required
@require_POST
@handle_api_errors(include_success=False)
def api_submit_quiz(request, quiz_id):
    data = parse_json_body(request)
    result = quiz_service.submit_quiz_answers(request.user, quiz_id, data.get('answers'))
    return JsonResponse(result)
