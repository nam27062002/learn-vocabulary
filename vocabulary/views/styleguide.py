"""Dev-only living style guide view (mounted only when settings.DEBUG is True)."""
from django.http import Http404
from django.conf import settings
from django.shortcuts import render


def styleguide_view(request):
    if not settings.DEBUG:
        raise Http404
    return render(request, 'vocabulary/styleguide.html')
