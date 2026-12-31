# AS-IS Architecture Audit

**Audit date:** 2026-12-31  
**Branch / HEAD:** `main` (`28d4526c`) — clean working tree (`refactor/main` exists at `7add9ffc`, 1 commit behind `main`)  
**Stack:** Python 3.14, Django 5.2.1, django-allauth 65.10.0, SQLite (`db.sqlite3`, ~770 MB), Django DB Cache (`cache_table`), Tailwind CDN + hand-written CSS, vanilla JS.  
**Baseline verification:** `manage.py check` → 0 issues. `manage.py test` → **90 passed, 0 failed, 0 skipped** in **82.5s** (slow due to unmocked live LLM network call in `tests_word_details_service.py` and real `time.sleep` retry backoffs in audio tests).

---

## 1. Current System Architecture

```mermaid
flowchart TD
    Browser["Browser (Tailwind CDN + Vanilla JS globals + Inline Scripts/Styles)"]

    subgraph Django["Django Project (learn_english_project)"]
        Settings["settings.py (301L)\nLocal + Prod/Render/Cloudflare/FB leftovers"]
        RootURLs["urls.py"]
        WSGIBug["wsgi.py / asgi.py\n(BROKEN: references settings_minimal)"]

        subgraph Vocab["vocabulary/"]
            VViews["views.py (2,795L GOD-FILE)\nPages + 44 APIs + Study Algo + HTTP + ORM"]
            VModels["models.py (507L)\n9 models + legacy SM-2 fields + image IO"]
            VCtx["context_processors.py (472L)\nCustom hybrid i18n (manual_texts)"]
            VAdmin["admin.py (214L)\n(Broken user__username search)"]
            VSignals["signals.py (37L)\nCache invalidation (key mismatch)"]
            VCache["cache_utils.py (274L)\nMostly unused wrapper classes"]
            VStats["statistics_utils.py (303L)\nSession/Daily/Weekly stats + N+1 streak"]
            VServices["Flat Services:\naudio_service (517L)\ncefr_service (390L, import-time cache read)\nword_details_service (245L)\nllm_translator (146L)\nimage_service (119L)\nai_service (116L)\napi_services (56L)"]
        end

        subgraph Dict["dictation/"]
            DViews["views.py (353L)\nPages + 7 APIs + direct oembed HTTP + N+1"]
            DModels["models.py (144L)\n6 models"]
            DServices["checker.py (319L, raw urllib LLM)\nquiz_service.py (130L, raw urllib LLM)\nyoutube_service.py (165L)"]
        end

        subgraph Acc["accounts/"]
            AModels["CustomUser (email-only)"]
            AViews["upload_avatar (47L)"]
            AForms["allauth custom forms (36L)"]
        end
    end

    DB[("SQLite db.sqlite3\n+ cache_table")]
    Ext["External HTTP (Scattered across 10 modules)\nDatabricks LLM (x5 callers, SSL verify disabled)\nCambridge scrape (lxml) | dictionaryapi.dev\nGoogle Translate (googletrans + deep-translator)\nGoogle TTS | Datamuse | LanguageTool | Unsplash\nStable Diffusion WebUI | YouTube API + oEmbed"]

    Browser --> RootURLs
    RootURLs --> VViews & DViews & AViews
    VViews --> VModels & VServices & VStats & VCache
    VViews -->|raw requests.get| Ext
    VServices -->|raw requests / deep-translator| Ext
    DViews --> DModels & DServices
    DViews -->|raw requests.get| Ext
    DServices -->|raw urllib / yt-api| Ext
    VModels --> VServices
    VModels & DModels & AModels --> DB
    VSignals --> VCache
```

### Module Import Graph & Cycles
- **Module-level circular imports:** None currently detected (`0` cycles).
- **Layer violations (inward-dependency breaches):**
  - `vocabulary.models` imports `vocabulary.cefr_service` inside `Flashcard.cefr_level_info` and `Flashcard.update_cefr_level` (domain/model reaching into service layer).
  - `vocabulary.views` makes direct `requests.get` calls (Unsplash, Cambridge audio proxy, Google TTS) and imports `googletrans` / `deep_translator` directly.
  - `dictation.views` makes direct `requests.get` calls (YouTube oEmbed).
  - `vocabulary.cefr_service` instantiates `CEFRLevelClassifier()` at **import time**, querying the Django DB cache on module load.
  - `vocabulary.llm_translator`, `vocabulary.ai_service`, `vocabulary.word_details_service`, `dictation.checker`, and `dictation.quiz_service` each re-implement HTTP calls to `settings.LLM_URL` independently (**5 duplicate LLM clients**, all disabling TLS verification).

---

## 2. Codebase Metrics & Hotspots

### 2.1 Backend Python Hotspots (non-migration files)

| File | LOC | Max CC | Key Issues |
|---|---:|---:|---|
| `vocabulary/views.py` | 2,795 | **43** (`api_next_question`, 185L) | God-file: 12 page views, 44 APIs, study selection, learning queue, stats formatting, direct HTTP, `print()` debug spam, Vietnamese comments, dead views |
| `vocabulary/audio_service.py` | 517 | 10 (`fetch_audio_url`) | Mixes Cambridge HTML scraping (lxml), rate limiting, caching, and global singletons (`cambridge_audio_fetcher`, `enhanced_cambridge_audio_fetcher`) |
| `vocabulary/models.py` | 507 | — | 9 models in 1 file; 4 legacy SM-2 fields (`ease_factor`, `repetitions`, `interval`, `next_review`); `self.user.username` bug in 4 `__str__` methods; filesystem deletion in `save()`/`delete()`; Vietnamese comments |
| `vocabulary/context_processors.py` | 472 | 3 (453L fn) | Single 453-line function holding hardcoded EN/VI dictionaries |
| `vocabulary/cefr_service.py` | 390 | 12 (`_classify_word_fallback`) | Import-time DB cache read; unused imports (`os`, `json`, `requests`, `settings`); hardcoded sample wordlist |
| `dictation/views.py` | 353 | 12 (`api_process_video`) | Direct `requests.get` for oEmbed; N+1 loop in `api_get_progress`; missing `transaction.atomic()` in `api_process_video` |
| `dictation/checker.py` | 319 | **29** (`compare`, 115L) | Mixes pure LCS alignment with raw `urllib.request` LLM call (disables SSL verification) |
| `vocabulary/statistics_utils.py` | 303 | 17 (`get_user_statistics_summary`) | N+1 query loop in `get_study_streak`; UTC vs local date mismatch (`timezone.now().date()` vs `timezone.localdate()`) |
| `vocabulary/cache_utils.py` | 274 | — | Most wrapper classes (`FlashcardCache`, `StudySessionCache`, `DeckCache`) are imported in `views.py` and never used; key-format mismatch (`:` vs `_`) with `signals.py` |
| `vocabulary/word_details_service.py` | 245 | **21** (`_fetch_from_dictionary_api`) | Duplicates LLM HTTP call; mixes Cambridge + dictionaryapi.dev + translation + example enrichment; Vietnamese error string used for HTTP 404 detection in view |
| `vocabulary/admin.py` | 214 | — | `user__username` in 6 `ModelAdmin.search_fields` (crashes on `CustomUser`); exposes legacy SM-2 fields |
| `vocabulary/management/commands/*` | 1,681 (11 cmds) | **23** (`update_all_cefr_levels`) | Several one-off debug/migration scripts; `load_cefr_wordlist.py` imports unlisted `pandas` |

**Ruff static audit (`F401, F841, B025, B007, B904, B017, B905`):** 62 issues total — **50 unused imports (F401)**, 4 unused variables (F841), 2 duplicate `except` blocks (B025 in `api_update_flashcard_audio`), 2 unused loop variables (B007), 2 `raise` without `from` (B904).

### 2.2 Frontend Hotspots (JS, CSS, Templates)

| File | LOC | Breakdown / Issues |
|---|---:|---|
| `static/css/study.css` | **5,417** | Monolithic stylesheet, 61 `!important`, 25 `@media` blocks, only 12 CSS vars |
| `static/js/study.js` | **4,756** | God-file: 74 functions, 12 `window.*` globals, 12 `fetch()` calls, **191 `console.log` calls** |
| `static/js/deck_detail.js` | **2,468** | 61 functions, 9 `window.*` globals, 10 `fetch()` calls, 61 `console.log` calls |
| `vocabulary/templates/vocabulary/blacklist_management.html` | **2,336** | **1,185L inline `<style>` + 862L inline `<script>`** |
| `vocabulary/templates/vocabulary/deck_detail.html` | **2,152** | **1,425L inline `<style>`** + 60L inline `<script>` + 7 inline `onclick` |
| `vocabulary/templates/vocabulary/add_flashcard.html` | **1,575** | **1,347L inline `<script>`** + 1 inline `onclick` |
| `vocabulary/templates/vocabulary/study.html` | **1,201** | **378L inline `<style>`** + 32L inline `<script>` + 1 inline `onclick` |
| `vocabulary/templates/vocabulary/deck_list.html` | **1,145** | **596L inline `<style>` + 458L inline `<script>`** + 3 inline `onclick` |
| `static/js/dictation.js` | **1,106** | 45 functions, 12 `fetch()` calls |
| `static/css/dictation.css` | **995** | 0 CSS vars |
| `static/css/add_flashcard.css` | **984** | 18 CSS vars |
| `static/css/main.css` | **933** | 0 CSS vars (vars live inline in `base.html`) |
| `static/js/enhanced-audio-manager.js` | **716** | 27 `console.log` calls |
| `vocabulary/templates/vocabulary/enhanced_statistics.html` | **546** | **211L inline `<style>` + 195L inline `<script>`** |
| `vocabulary/templates/vocabulary/favorites.html` | **438** | **240L inline `<style>` + 75L inline `<script>`** + broken `static 'css/deck_detail.css'` (404) |
| `vocabulary/templates/vocabulary/blacklist.html` | **441** | **DEAD TEMPLATE (0 references)**, 242L inline style + 75L inline script |
| `vocabulary/templates/base.html` | **376** | 41L inline `<style>` + 9L inline `<script>`, loads Tailwind CDN |
| `vocabulary/templates/vocabulary/dashboard.html` | **186** | **134L inline `<style>`** |
| `dictation/templates/dictation/video_list.html` | **176** | **78L inline `<script>`** |
| `templates/account/base.html` | **88** | 44L inline `<script>`, loads Tailwind CDN |
| `static/test/*.html` (7 files) | **2,058** | **DEAD throwaway debug HTML pages (0 references)** |

Total inline `<style>` across active templates: **~4,421 lines**. Total inline `<script>` across active templates: **~3,174 lines**.

---

## 3. System Mapping Summary

### 3.1 Apps, Models & Database
- **`accounts`** (1 model): `CustomUser` (email as `USERNAME_FIELD`, `username = None`, `avatar` ImageField).
- **`vocabulary`** (9 models): `Deck`, `Flashcard`, `Definition`, `StudySession`, `StudySessionAnswer`, `DailyStatistics`, `WeeklyStatistics`, `IncorrectWordReview`, `FavoriteFlashcard`, `BlacklistFlashcard` *(actually 10 models including `Definition`)*.
- **`dictation`** (6 models): `DictationVideo`, `DictationSegment`, `DictationAttempt`, `VideoQuiz`, `QuizQuestion`, `UserQuizAttempt`.
- **Database:** SQLite `db.sqlite3` (~770 MB) + `cache_table` for `DatabaseCache`.

### 3.2 URL Surface (64 routes total)
- **Pages (14):** `/` (`home`), `/dashboard/`, `/add/`, `/decks/`, `/decks/<id>/`, `/decks/<id>/delete/`, `/favorites/`, `/blacklist/`, `/statistics/`, `/study/`, `/dictation/`, `/dictation/<video_id>/`, plus 2 debug routes (`/test-statistics/`, `/debug-study/`).
- **Vocabulary APIs (44):** Deck/flashcard CRUD (10), word lookup/suggest/translate/image (5), audio proxy & fetch (5), study loop (5), statistics (2), incorrect words (3), favorites (3), blacklist (4), CEFR (2), language toggle (1), AI examples/VSTEP/image-gen (4). *(Note: 13 of these endpoints have 0 callers in templates/JS; see `DELETION_AUDIT.md`.)*
- **Dictation APIs (7):** process video, segments (0 callers), check answer, save attempt, progress, quiz generate, quiz submit.
- **Accounts / Auth:** `/profile/avatar/`, `/accounts/*` (allauth), `/admin/`.

### 3.3 Middleware, Signals, Context Processors, Caches
- **Middleware:** Standard Django stack + `allauth.account.middleware.AccountMiddleware`. (`LocaleMiddleware` is disabled; `USE_I18N = False`.)
- **Context Processors:** `vocabulary.context_processors.i18n_compatible_translations` injects `manual_texts`, `current_language`, `available_languages` (and JSON helpers) based on `request.session['django_language']`.
- **Signals (`vocabulary/signals.py`):** `post_save`/`post_delete` on `Flashcard`, `FavoriteFlashcard`, `IncorrectWordReview`, `StudySession`.
- **Cache (`DatabaseCache`):** Used for dashboard basic stats, `api_statistics_data`, Cambridge word scrape (24h), LLM translation (7d), AI word examples (24h), VSTEP suggestions (1h), SD generated images (7d), audio proxy (24h), CEFR wordlist (7d).

### 3.4 External Integrations (10 distinct endpoints/libraries)
1. **Databricks LLM** (`settings.LLM_URL`): called from 5 separate places (`ai_service`, `llm_translator`, `word_details_service`, `dictation/checker`, `dictation/quiz_service`).
2. **Cambridge Dictionary** (HTML scrape via `lxml` + MP3 proxy in `views.py`).
3. **Free Dictionary API** (`api.dictionaryapi.dev` fallback in `word_details_service.py`).
4. **Google Translate** (`deep_translator.GoogleTranslator` in `llm_translator.py` & `views.py`, plus legacy `googletrans.Translator` in unused `translate_word_to_vietnamese`).
5. **Google Translate TTS** (`translate.google.com/translate_tts` fallback in `api_audio_proxy`).
6. **Datamuse API** (`api.datamuse.com/sug` in `api_services.py`, no timeout).
7. **LanguageTool API** (`api.languagetool.org/v2/check` in `api_services.py`, unused, no timeout).
8. **Unsplash API** (`api.unsplash.com` / `source.unsplash.com` in unused `get_related_image`).
9. **Local Stable Diffusion WebUI** (`settings.SD_WEBUI_URL` in `image_service.py`).
10. **YouTube** (`youtube-transcript-api` in `dictation/youtube_service.py` + `youtube.com/oembed` in `dictation/views.py`).

---

## 4. Concrete Bugs & Tech Debt Discovered During Audit

| # | Severity | Location | Finding |
|---|---|---|---|
| B1 | **High** | `vocabulary/views.py:396-446` (`api_next_question`) | **Learning queue discarded:** `_pop_due_queued_card()` sets `card`, then the `if/elif/else` on `study_mode` unconditionally overwrites `card`, so due queued cards are never served! |
| B2 | **High** | `vocabulary/views.py:739` (`api_word_performance`) | **ORM crash + inverted labels:** `.values(..., 'accuracy_percentage')` raises `FieldError` (it is a `@property`, not a DB column); difficulty labels also invert Easy/Hard (`<= 0.3` called Easy, when `0.0` is Again). |
| B3 | **High** | `vocabulary/admin.py` (6 classes) & `vocabulary/models.py` (4 `__str__`) | **`CustomUser.username` bug:** `search_fields` uses `user__username` (crashes admin search with `FieldError`); 4 `__str__` methods print `None` via `self.user.username`. |
| B4 | **Medium** | `vocabulary/views.py:1134, 1245` (`api_search_word_in_decks`, `api_get_word_suggestions`) | **Nullable FK crash:** accesses `card.deck.id` / `card.deck.name` without checking `if card.deck:` (`Flashcard.deck` is nullable). |
| B5 | **Medium** | `vocabulary/views.py:2749` (`debug_study_template`) | **Unauthenticated debug view** exposed at `/debug-study/` without `@login_required`. |
| B6 | **Medium** | `vocabulary/views.py:920` (`save_flashcards`) | Unnecessary `@csrf_exempt` even though callers already send `X-CSRFToken`. |
| B7 | **Medium** | `learn_english_project/wsgi.py` & `asgi.py` | Both reference nonexistent `learn_english_project.settings_minimal`. |
| B8 | **Medium** | `vocabulary/views.py:1871, 1938` | `UnboundLocalError`: `logger` is imported inside inner `try`, referenced in outer `except`. |
| B9 | **Medium** | `vocabulary/views.py:2028-2031` | Duplicate unreachable `except json.JSONDecodeError` / `except Exception` (Ruff B025). |
| B10 | **Medium** | `vocabulary/views.py` (`save_flashcards`, `api_update_flashcard`) & `dictation/views.py` (`api_process_video`) | Multi-write operations (delete+recreate definitions, create video+segments) lack `transaction.atomic()`. |
| B11 | **Medium** | `dictation/views.py:258` (`api_get_progress`), `vocabulary/statistics_utils.py:224` (`get_study_streak`), `vocabulary/views.py:821` (`dashboard`) | **N+1 query loops:** per-segment DB query in progress endpoint; per-day DB query in streak loop; 7 separate `count()` queries + naive `datetime.now()` in dashboard. |
| B12 | **Medium** | `vocabulary/signals.py` vs `vocabulary/cache_utils.py` & `views.py` | **Cache key mismatch:** `CacheKeys` uses colons (`user:1:favorites`), signals use underscores (`user_1_favorites`), and `api_statistics_data` key is never invalidated on session end. |
| B13 | **Medium** | `vocabulary/ai_service.py:67` | Uses Python's salted `hash()` for `vstep_suggestions` cache key (non-deterministic across restarts). |
| B14 | **Medium** | `vocabulary/templates/vocabulary/favorites.html:6` | Loads missing `static 'css/deck_detail.css'` (404 on every page view). |
| B15 | **Low** | `vocabulary/views.py:2727` (`api_save_generated_image`) | Uses unsanitized `f'{card.word}.png'` as filename (unsafe for words with spaces/slashes). |
| B16 | **Low** | `vocabulary/tests_word_details_service.py:44` | Unmocked `_generate_example_llm` triggers live HTTP POST to Databricks during `manage.py test`. |
| B17 | **Low** | `vocabulary/models.py`, `vocabulary/views.py`, `accounts/management/commands/delete_user.py` | Vietnamese comments violating rule 2 (English comments only); `print(..., file=sys.stderr)` debug spam in `views.py`. |
| B18 | **Low** | `learn_english_project/settings.py:283` | Broken Facebook OAuth placeholder (`'LOCALE_FUNC': 'path.to.callable'`). |
