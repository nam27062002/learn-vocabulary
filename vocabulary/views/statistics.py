"""Statistics page view."""
import json

from django.contrib.auth.decorators import login_required
from django.shortcuts import render

from vocabulary.services import statistics_service

PERIOD_OPTIONS = [
    {'value': '7', 'label': 'Last 7 days'},
    {'value': '30', 'label': 'Last 30 days'},
    {'value': '90', 'label': 'Last 3 months'},
    {'value': '365', 'label': 'Last year'},
]


@login_required
def statistics_view(request):
    period = request.GET.get('period', '30')
    data = statistics_service.get_statistics_page_data(request.user, period)
    chart = data['chart']

    context = {
        'period_days': data['period_days'],
        'stats_summary': data['stats_summary'],
        'recent_sessions': data['recent_sessions'],
        'chart_dates': json.dumps(chart['dates']),
        'study_times': json.dumps(chart['study_times']),
        'questions_answered': json.dumps(chart['questions_answered']),
        'accuracy_rates': json.dumps(chart['accuracy_rates']),
        'weekly_labels': json.dumps(data['weekly_labels']),
        'weekly_consistency': json.dumps(data['weekly_consistency']),
        'deck_labels': json.dumps(data['deck_labels']),
        'deck_counts': json.dumps(data['deck_counts']),
        'period_options': PERIOD_OPTIONS,
        'current_period': data['current_period'],
    }
    return render(request, 'vocabulary/enhanced_statistics.html', context)
