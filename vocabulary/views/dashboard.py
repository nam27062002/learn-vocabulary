"""Dashboard and root redirect views."""
from django.contrib.auth.decorators import login_required
from django.shortcuts import redirect, render

from vocabulary.services import statistics_service


def home_redirect(request):
    if request.user.is_authenticated:
        return redirect('dashboard')
    return redirect('account_login')


@login_required
def dashboard(request):
    context = statistics_service.get_dashboard_data(request.user)
    return render(request, 'vocabulary/dashboard.html', context)
