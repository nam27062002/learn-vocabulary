# TO-BE Target Architecture

**Deployment scope:** Localhost-only (`127.0.0.1` / `localhost`, SQLite, `runserver` + `start_server.bat`). No public hosting, CDN, horizontal scaling, or multi-instance infrastructure.

---

## 1. Layered Architecture & Dependency Direction

Dependencies point strictly **inward**:

```mermaid
flowchart LR
    subgraph Presentation["Presentation Layer (Thin)"]
        Pages["views/pages/*\nTemplates + ES Modules"]
        APIs["views/api/*\nRequest parsing + JSON shaping"]
        Forms["serializers.py / forms.py"]
    end

    subgraph Application["Application Layer (Orchestration)"]
        Services["services/*\nUse-cases, transactions, caching"]
    end

    subgraph Domain["Domain Layer (Pure Python)"]
        Rules["domain/*\nStudy selection, scoring, CEFR rules,\ndictation LCS/normalization, exceptions"]
        Ports["ports.py (Protocols / ABCs)\nLLMClient, Translator, DictionaryProvider,\nAudioProvider, ImageGenerator, TranscriptProvider"]
    end

    subgraph Infrastructure["Infrastructure Layer (Adapters)"]
        ORM["models/* + querysets.py\nDjango ORM & SQLite"]
        Integrations["integrations/*\nDatabricks LLM, Cambridge, FreeDict,\nGoogle Translate/TTS, Datamuse, SD WebUI, YouTube"]
        Core["core/\nHttpClient, Cache facade, Logging, Exceptions, Config"]
    end

    Presentation --> Application
    Presentation --> Forms
    Application --> Domain
    Application --> ORM
    Application --> Ports
    Infrastructure --> Ports
    Integrations --> Core
    ORM --> Core
```

### Enforced Dependency Rules (verified by automated architecture tests)
1. **`domain/`** has **ZERO** Django, `requests`, `urllib`, or `integrations/` imports — pure Python + stdlib only, trivially unit-testable with deterministic clocks/RNG.
2. **`views/`** (presentation) NEVER imports `requests`, `urllib`, or `integrations/` directly, and contains NO business rules or multi-step ORM chains. Views parse/validate input → call a service → map domain exceptions to HTTP JSON/templates.
3. **`services/`** depends on **ports (Protocols)**, accepting external clients/clock/RNG via constructor or function parameters with sensible defaults wired at the boundary.
4. **`models/`** NEVER imports `services/` or `integrations/`. (Model methods may call pure `domain/` helpers only if trivial, or be moved into `services/`.)
5. **`integrations/`** uses a single shared `core.http.HttpClient` (configured timeouts, retries, structured logging, error translation into `core.exceptions.ExternalServiceError`) — no raw `requests.get`/`urllib.request` scattered across modules.
6. **Zero circular imports** across all local packages.

---

## 2. Target Directory Structure

```text
learn-vocabulary/
├── learn_english_project/
│   ├── settings.py              # Single clean localhost settings module (SQLite, DB cache, logging)
│   ├── urls.py                  # Root URL routing
│   ├── wsgi.py / asgi.py        # Fixed to reference learn_english_project.settings
│   └── __init__.py
│
├── core/                        # Cross-cutting infrastructure (non-app shared utilities)
│   ├── __init__.py
│   ├── exceptions.py            # DomainError, NotFoundError, ValidationError, ConflictError, ExternalServiceError
│   ├── http.py                  # Shared HttpClient (timeouts, retries, session, logging)
│   ├── cache.py                 # Unified CacheKeys + cache helpers (single naming convention)
│   ├── json_responses.py        # Shared API error/JSON parsing helpers
│   ├── i18n/                    # Relocated custom hybrid translation data (en.py, vi.py, processor.py)
│   └── integrations/            # Shared external infrastructure adapters behind Protocols
│       ├── ports.py             # LLMClient, Translator, DictionaryProvider, AudioProvider, ImageGenerator
│       ├── llm.py               # Single Databricks / OpenAI-compatible LLMClient (replaces 5 copies)
│       ├── translation.py       # DeepTranslatorAdapter + LLMTranslatorAdapter
│       ├── cambridge.py         # Cambridge scraper & audio fetcher (lxml)
│       ├── dictionary_api.py    # dictionaryapi.dev fallback provider
│       ├── datamuse.py          # Datamuse word suggestions
│       ├── tts.py               # Google Translate TTS fallback
│       ├── sd_webui.py          # Local AUTOMATIC1111 Stable Diffusion client
│       └── youtube.py           # YouTube transcript + oEmbed client
│
├── accounts/                    # Custom email-only User + allauth forms + avatar upload
│   ├── models.py
│   ├── forms.py / mixins.py
│   ├── views.py / urls.py / admin.py
│   └── management/commands/     # cleanup_avatars, delete_user (English comments)
│
├── vocabulary/                  # Core vocabulary bounded context
│   ├── models/                  # Split by aggregate; __init__.py re-exports all models (zero table renames!)
│   │   ├── __init__.py
│   │   ├── deck.py              # Deck
│   │   ├── flashcard.py         # Flashcard, Definition (legacy SM-2 fields removed via migration)
│   │   ├── study.py             # StudySession, StudySessionAnswer, IncorrectWordReview
│   │   ├── statistics.py        # DailyStatistics, WeeklyStatistics
│   │   └── curation.py          # FavoriteFlashcard, BlacklistFlashcard
│   ├── querysets.py             # Reusable ORM QuerySets/Managers (with select_related/prefetch_related)
│   ├── domain/                  # Pure Python (NO Django imports)
│   │   ├── study_selection.py   # Difficulty weights, pool selection, question-mode strategy
│   │   ├── learning_queue.py    # Pure queue state transitions & backoff spacing
│   │   ├── difficulty.py        # 4-level difficulty scoring & label mapping
│   │   ├── distractors.py       # Semantic distractor filtering
│   │   ├── cefr.py              # CEFR lookup, fallback heuristics, level metadata
│   │   └── statistics.py        # Pure streak, consistency, chart-series builders
│   ├── services/                # Application use-cases (transactions, orchestration, caching)
│   │   ├── deck_service.py
│   │   ├── flashcard_service.py
│   │   ├── study_service.py
│   │   ├── statistics_service.py
│   │   ├── curation_service.py  # Favorites & Blacklist
│   │   ├── enrichment_service.py# Word details, Cambridge+Fallback, examples, VSTEP, images
│   │   └── audio_service.py     # Audio fetch & proxy orchestration
│   ├── serializers.py           # Input validation + JSON payload shaping
│   ├── views/                   # Thin HTTP layer (< 250L per file)
│   │   ├── __init__.py          # Compatibility re-exports during strangler migration
│   │   ├── dashboard.py
│   │   ├── decks.py
│   │   ├── flashcards.py
│   │   ├── study.py
│   │   ├── statistics.py
│   │   ├── curation.py          # Favorites & Blacklist pages + APIs
│   │   ├── enrichment.py        # Lookup, suggest, translate, AI, images
│   │   ├── audio.py             # Audio proxy & fetch APIs
│   │   └── preferences.py       # api_set_language
│   ├── urls/                    # Split by domain; vocabulary/urls.py & api_urls.py compose them
│   ├── signals.py               # Unified cache invalidation
│   ├── admin.py                 # Fixed user__email search, removed legacy fields
│   ├── context_processors.py    # Thin re-export of core.i18n.processor.i18n_compatible_translations
│   ├── management/commands/     # Cleaned, active operational commands only
│   └── templates/vocabulary/
│       ├── pages/ (or flat)     # Zero <style>, zero inline <script> > 20L, data-* attributes
│       └── partials/            # Shared navbar, pagination, card-editor, audio-modal, cefr-badge
│
├── dictation/                   # YouTube Dictation & Comprehension Quiz bounded context
│   ├── models.py
│   ├── querysets.py             # Single-query latest-attempt progress (fixes N+1)
│   ├── domain/
│   │   ├── checker.py           # Pure LCS alignment, normalization, proper-noun fuzzy matching
│   │   ├── segmenter.py         # Pure transcript segmentation & video_id extraction
│   │   └── quiz_parser.py       # Pure JSON extraction & validation for 10-question quiz
│   ├── services/
│   │   ├── video_service.py     # Video processing (atomic), progress, attempts
│   │   ├── checking_service.py  # Combines pure checker + injected LLMClient semantic pass
│   │   └── quiz_service.py      # Quiz generation (injected LLMClient) + grading
│   ├── views.py                 # Thin views (< 200L)
│   ├── urls.py / api_urls.py
│   └── templates/dictation/
│
├── static/
│   ├── css/
│   │   ├── tokens.css           # Design tokens (light/dark CSS variables — extracted from base.html)
│   │   ├── base.css             # Layout & global styles
│   │   ├── components/          # navbar, cards, modals, notifications, badges, audio-modal
│   │   └── pages/               # dashboard, deck_list, deck_detail, add_flashcard, favorites,
│   │                            # blacklist, statistics, dictation, auth, study/ (split <= 800L each)
│   └── js/
│       ├── core/
│       │   ├── api.js           # Shared fetch wrapper with CSRF, JSON parsing, error normalization
│       │   ├── audio.js         # Audio proxy URL builder & playback helper
│       │   ├── dom.js           # Safe DOM / escaping / data-* config readers
│       │   └── notifications.js # Toast / modal notifications
│       ├── components/          # dictionary-utils.js, ai-examples.js, enhanced-audio-manager.js
│       └── pages/               # Native ES modules (< 500L each):
│           ├── study/           # index.js, state.js, api.js, mc.js, typing.js, dictation.js,
│           │                    # flashcard.js, audio.js, timer.js, stats.js
│           ├── deck_detail/     # index.js, editor.js, bulk-audio.js, image-gen.js, filters.js
│           ├── add_flashcard/   # index.js, card-form.js, quick-add.js, lookup.js, vstep.js
│           ├── blacklist/       # index.js, table.js, actions.js
│           ├── deck_list.js     # Extracted from deck_list.html
│           ├── favorites.js     # Extracted from favorites.html
│           ├── statistics.js    # Extracted from enhanced_statistics.html
│           └── dictation/       # list.js, practice.js, player.js, quiz.js
│
├── tests/                       # Mirrors package layout (zero live network, deterministic)
│   ├── test_architecture.py     # Layering & import-cycle enforcement tests
│   ├── test_url_contracts.py    # URL reverse() + API route snapshot
│   ├── unit/                    # Pure domain & service tests (no DB where possible)
│   ├── integration/             # DB / ORM / migration / view contract tests
│   └── ...                      # Existing top-level feature test files kept/expanded
│
└── docs/
    ├── INDEX.md
    └── architecture/
        ├── AS_IS.md
        ├── TO_BE.md
        ├── DELETION_AUDIT.md
        ├── BREAKING_CHANGES.md
        └── CONTRIBUTING_ARCH.md
```

---

## 3. Architectural Decision Records (ADRs)

### ADR-001: Keep 3 Django Apps (`vocabulary`, `dictation`, `accounts`) + Add Plain Python `core/` Package
- **Decision:** Keep the existing 3 Django apps and modularize `vocabulary` internally (`models/`, `domain/`, `services/`, `views/`, `urls/`), rather than splitting `vocabulary` into 4 separate Django apps (`decks`, `study`, `statistics`, `enrichment`). Put shared non-model infrastructure in `core/`.
- **Rationale:** Splitting a Django app with 10 interrelated models on a live 770 MB SQLite database forces cross-app `db_table` pinning or risky table-rename/ContentType migrations for zero user benefit. Internal subpackages give identical modularity, clean dependency boundaries, and zero DB migration risk.
- **Consequences:** `vocabulary/models/__init__.py` re-exports all model classes so Django's app registry and all migrations stay 100% intact.

### ADR-002: Single Localhost Settings Module & SQLite Database of Record
- **Decision:** Collapse `learn_english_project/settings.py` into a single localhost-oriented configuration. Remove all Render/PostgreSQL/WhiteNoise/Gunicorn/production-only settings and broken `settings_minimal` references. Add structured Python `logging` configuration (console handler, configurable log level) and replace all `print()` debug statements.
- **Rationale:** App runs strictly on `127.0.0.1` / `localhost`. `django.contrib.staticfiles` with `runserver` serves static files directly without `collectstatic` or WhiteNoise.

### ADR-003: Unified `core/integrations/` Behind `typing.Protocol` Ports
- **Decision:** Consolidate all 5 raw Databricks LLM callers into one `DatabricksLLMClient` implementing `LLMClient` protocol; wrap every external API behind a small Protocol + shared `core.http.HttpClient`.
- **Rationale:** Eliminates 5× duplicated SSL/auth/timeout boilerplate, enforces explicit timeouts everywhere (fixing hanging Datamuse calls), makes every external call trivially fake-able in tests, and satisfies OCP/DIP (swapping LLM or image provider = one new adapter class).
- **Note on SSL verification:** Make TLS verification configurable via `LLM_VERIFY_SSL` (default `True`, configurable to `False` in `.env` if the corporate/Databricks proxy requires it) instead of hardcoding `verify=False` and silencing global `urllib3` warnings.

### ADR-004: Remove Legacy SM-2 Fields via Tested Migration
- **Decision:** Remove unused `Flashcard.ease_factor` and `Flashcard.interval` (and optionally `repetitions` and `next_review` pending Gate A confirmation) via a reviewed Django migration tested on a full copy of `db.sqlite3`.
- **Rationale:** The app switched to a 4-level difficulty system in migration `0012`. `_update_card_difficulty` currently writes dummy constants to these fields on every review, and `admin.py` exposes dead fields. Removing them shrinks schema noise and prevents future code from depending on them.

### ADR-005: Native ES Modules (`<script type="module">`) — No JS Bundler/Framework
- **Decision:** Split frontend JS (`study.js`, `deck_detail.js`, `add_flashcard.html`, `blacklist_management.html`, `dictation.js`, etc.) into native browser ES modules using `<script type="module">` and a shared `static/js/core/api.js` client. Pass Django template data strictly via `data-*` attributes or `<script type="application/json">` blocks (`json_script`).
- **Rationale:** Modern browsers support ES modules natively over localhost `runserver` with zero build step, zero Node/npm toolchain required, instant edits, and strict module scoping (eliminating `window.*` pollution and inline `onclick`).

### ADR-006: CSS Design Tokens + Modular Stylesheets; Keep Tailwind CDN (Propose Build Only)
- **Decision:** Extract inline `<style>` (~4,421 lines) into `static/css/tokens.css`, `components/`, and `pages/` (splitting `study.css` into focused stylesheets ≤ 800 lines each). Keep Tailwind CDN as-is during the refactor.
- **Rationale:** Replacing Tailwind CDN with a Tailwind CLI/PostCSS build introduces an external build step (Node/standalone binary) and changes `start_server.bat` workflow. Per instructions, Tailwind build migration is proposed as a future option in Gate A / `REFACTOR_FINDINGS.md`, not introduced without approval.

### ADR-007: Preserve Custom Hybrid i18n Contract
- **Decision:** Keep `USE_I18N = False`, never add `{% trans %}` or `LocaleMiddleware`. Move the 453-line translation dictionary out of `vocabulary/context_processors.py` into clean data modules (`core/i18n/en.py`, `core/i18n/vi.py`, `core/i18n/processor.py`), while keeping `vocabulary.context_processors.i18n_compatible_translations` as a thin re-export with identical template context keys (`manual_texts`, `current_language`, etc.).

---

## 4. Coding & Quality Standards (Target State)
- **File size caps:** Python ≤ 400 lines (hard cap 600, documented exceptions only); JS ≤ 500 lines; CSS ≤ 800 lines; templates: 0 `<style>`, 0 inline `<script>` > 20 lines, 0 inline `onclick`.
- **Complexity cap:** Cyclomatic complexity ≤ 10 per function (documented exceptions only), functions ≤ ~40 lines.
- **Error handling:** Raise typed `core.exceptions.*` in domain/services; catch and map to HTTP status codes in views only. Zero bare `except:`, zero `print()` in application code.
- **Testing:** ≥ 85% coverage on `domain/` + `services/`; 0 live network calls in test suite; deterministic clock & RNG injection.
- **Linting:** `ruff check` (rules `E`, `F`, `W`, `I`, `B`, `UP`, `SIM` incrementally tightened) + automated layering contract test (`tests/test_architecture.py`).
