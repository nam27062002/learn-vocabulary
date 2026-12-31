# CLAUDE.md

Architecture and workflow guide for agents and developers working on this localhost-only Django 5.2 application.
Project rules live in [AGENTS.md](AGENTS.md); detailed contribution checklists live in [docs/architecture/CONTRIBUTING_ARCH.md](docs/architecture/CONTRIBUTING_ARCH.md).

## Commands (Windows PowerShell — always use project venv)

```powershell
# Run localhost dev server (or double-click start_server.bat)
& .\.venv\Scripts\python.exe manage.py runserver 8000

# System & migration checks
& .\.venv\Scripts\python.exe manage.py check
& .\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run
& .\.venv\Scripts\python.exe manage.py migrate

# Lint & full test suite (100% offline — all network calls mocked)
& .\.venv\Scripts\ruff.exe check .
& .\.venv\Scripts\python.exe manage.py test

# Run targeted tests
& .\.venv\Scripts\python.exe manage.py test tests.unit
& .\.venv\Scripts\python.exe manage.py test tests.test_architecture tests.test_url_contracts

# Create DB cache table on a fresh SQLite setup
& .\.venv\Scripts\python.exe manage.py createcachetable
```

## Environment Setup (`.env` — never commit or print values)

Loaded via `python-decouple` in the single localhost settings module [learn_english_project/settings.py](learn_english_project/settings.py):

```
SECRET_KEY=
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1
SITE_ID=1
EMAIL_HOST_USER=
EMAIL_HOST_PASSWORD=
DEFAULT_FROM_EMAIL=
SERVER_EMAIL=
GOOGLE_OAUTH_CLIENT_ID=
GOOGLE_OAUTH_CLIENT_SECRET=
DATABRICKS_HOST=
DATABRICKS_TOKEN=
DATABRICKS_MODEL_ENDPOINT=databricks-claude-haiku-4-5
LLM_VERIFY_SSL=True
SD_WEBUI_URL=http://127.0.0.1:7860
```

- **Localhost only**: SQLite (`db.sqlite3`) is the database of record; static files are served directly by `runserver`.
- **Stable Diffusion WebUI** (optional): run AUTOMATIC1111 locally with `--api`; image generation fails gracefully when stopped.

## Layered Architecture

Dependencies point strictly inward (`views -> services -> domain -> ports <- integrations`), verified by [tests/test_architecture.py](tests/test_architecture.py):

- **`core/`** — Cross-cutting infrastructure:
  - `exceptions.py` (typed domain/service exceptions), `http.py` (`HttpClient`), `json_responses.py` (`@json_endpoint`, `json_ok`/`json_error`), `cache.py` (unified `CacheKeys` + helpers).
  - `i18n/` (`messages.py`, `processor.py`) — Custom hybrid EN/VI translation system (`USE_I18N = False`). Re-exported at `vocabulary.context_processors.i18n_compatible_translations`.
  - `integrations/` (`ports.py`, `llm.py`, `cambridge.py`, `dictionary_api.py`, `datamuse.py`, `translation.py`, `tts.py`, `sd_webui.py`, `youtube.py`) — All external APIs behind `Protocol` interfaces.
- **`vocabulary/`** — Core learning app:
  - `models/` — Split by aggregate (`deck.py`, `flashcard.py`, `study.py`, `statistics.py`, `curation.py`; re-exported in `__init__.py`). Legacy SM-2 fields (`ease_factor`, `interval`, `repetitions`, `next_review`) were removed in migration `0020_remove_legacy_sm2_fields`.
  - `querysets.py` — Custom managers/QuerySets (including `excluding_blacklisted` and deck/user scoping).
  - `domain/` — Pure Python (0 Django/HTTP imports): `difficulty.py`, `learning_queue.py`, `study_selection.py`, `distractors.py`, `cefr.py`, `statistics.py`.
  - `services/` — Application use-cases with DI & `transaction.atomic()`: `deck_service.py`, `flashcard_service.py`, `study_service.py`, `statistics_service.py`, `curation_service.py`, `enrichment_service.py`, `audio_service.py`.
  - `views/` — Thin domain view modules (`dashboard.py`, `decks.py`, `flashcards.py`, `study.py`, `statistics.py`, `curation.py`, `enrichment.py`, `audio.py`, `preferences.py`) + `serializers.py`.
  - `urls/` — Split into `pages.py` and `api.py` (re-exported via `vocabulary/urls/__init__.py` and `vocabulary/api_urls.py`).
  - `management/commands/` — Active CLI commands: `fix_statistics`, `generate_all_images`, `populate_examples`, `update_all_cefr_levels`.
- **`dictation/`** — YouTube listening dictation & AI comprehension quiz:
  - `domain/` (`checker.py`, `segmenter.py`, `quiz_parser.py`) — Pure Python.
  - `services/` (`video_service.py`, `checking_service.py`, `quiz_service.py`) — Orchestration with `transaction.atomic()`.
  - `querysets.py`, `models.py`, thin `views.py`, `urls.py`, `api_urls.py`.
- **`accounts/`** — Email-only `CustomUser` (no `username`), django-allauth Google OAuth + email login, profile & avatar management (`cleanup_avatars`, `delete_user`).

## Frontend Organization

- **Templates**: Zero inline `<style>`, zero inline `<script>` > 20 lines, zero inline `onclick`. Shared navbar lives in `vocabulary/templates/partials/_navbar.html`. Server values are passed via `data-*` attributes or `<script type="application/json">`.
- **JavaScript (`static/js/`)**: Native ES modules (< 500 lines/file):
  - `core/` (`api.js`, `dom.js`, `i18n-bootstrap.js`)
  - `components/audio-modal/` (`ui.js`, `index.js`)
  - `pages/study/` (12 modules), `pages/deck_detail/` (6 modules), `pages/add_flashcard/` (5 modules), `pages/dictation/` (4 modules), `pages/blacklist/` (3 modules), plus `auth.js`, `deck_list.js`, `dictation-list.js`, `favorites.js`, `statistics.js`.
- **CSS (`static/css/`)**: Single offline design system (`tokens.css`, `base/`, `components/`, `pages/`; 0 external UI CDNs, 0 raw colors outside `tokens.css`, 0 gradients/blur). Living style guide at `/dev/styleguide/` (`DEBUG=True`). Audit gate: `.\scripts\ui_audit.ps1`.

## Key Constraints

- **i18n**: `USE_I18N = False`. Never add `{% trans %}` or `LocaleMiddleware`.
- **Study System**: Difficulty-weighted random selection (Again 40%, New 35%, Hard 30%, Good 20%, Easy 10%, `MAX_DAILY_REVIEWS = 5`) + in-session learning queue.
- **Tests**: `tests/unit/` (fast, no DB), `tests/test_*` (integration, characterization, URL contracts, bug regressions, architecture contracts), plus app tests in `vocabulary/tests*.py`. All network calls must be mocked.
