"""Root URL configuration for the Learn Vocabulary project."""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from vocabulary.views.styleguide import styleguide_view

urlpatterns = [
    path('admin/', admin.site.urls),
    path('accounts/', include('allauth.urls')),
    path('profile/', include('accounts.urls')),

    # JSON API endpoints
    path('', include('vocabulary.api_urls')),
    path('', include('dictation.api_urls')),

    # Page routes
    path('', include('vocabulary.urls')),
    path('', include('dictation.urls')),
]

if settings.DEBUG:
    urlpatterns += [path('dev/styleguide/', styleguide_view, name='dev_styleguide')]
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
