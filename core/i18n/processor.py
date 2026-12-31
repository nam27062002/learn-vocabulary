"""Template context processor for custom hybrid UI strings (USE_I18N = False)."""
from __future__ import annotations

import json
from typing import Any

from django.utils import translation

from .messages import JS_DEFAULT_TRANSLATIONS, TRANSLATIONS_BY_LANG

_JS_TRANSLATIONS_JSON = json.dumps(JS_DEFAULT_TRANSLATIONS)


def i18n_compatible_translations(request) -> dict[str, Any]:
    """Provide manual_texts, current_language_code, and js_translations_json."""
    current_lang = request.session.get('django_language') or translation.get_language() or 'en'
    texts = TRANSLATIONS_BY_LANG.get(current_lang, TRANSLATIONS_BY_LANG['en'])

    return {
        'manual_texts': texts,
        'current_language_code': current_lang,
        'js_translations_json': _JS_TRANSLATIONS_JSON,
    }
