# Architectural Refactor Plan — Learn Vocabulary

> **Goal:** Transform the organically grown Django codebase into a clean, SOLID, layered, localhost-focused architecture (`presentation → services → domain → ports ← integrations`), removing dead weight and fixing real bugs discovered in audit while preserving user-facing functionality and user data (`db.sqlite3`, `media/`).
>
> **Companion docs:** [AS_IS.md](docs/architecture/AS_IS.md) · [TO_BE.md](docs/architecture/TO_BE.md) · [DELETION_AUDIT.md](docs/architecture/DELETION_AUDIT.md) · [REFACTOR_LOG.md](REFACTOR_LOG.md)

---

## Completed Historical Tiles (Prior Phase 0)
- [x] `chore:` Initial `refactor/main` branch & ruff minimal gate (2026-10-19)
- [x] `test:` Fixed 5 stale tests (baseline now 90/90 passing on `main`)
- [x] `audit:` Phase 0 full architectural audit (`AS_IS.md`, `TO_BE.md`, `DELETION_AUDIT.md`, updated `REFACTOR_PLAN.md`)

---

## Safety Prerequisites (Before Tile 1.1)
1. Create/switch to dedicated branch `refactor/architecture` from current `main` (`28d4526c`) and create checkpoint tag `checkpoint/pre-refactor`.
2. Copy `db.sqlite3` outside the repo to `..\learn-vocabulary-backups\db.sqlite3.<date>` (verify byte size matches; never modify/commit live `db.sqlite3`).
3. Create `docs/architecture/BREAKING_CHANGES.md` (empty template) and `REFACTOR_FINDINGS.md`.

---

## Phase 1 — Safety Net & Tooling (Before Moving Risky Code)

| ID | Type | Scope | Files Touched | Risk | Verification | Rollback |
|---|---|---|---|---|---|---|
| **T1.1** | `fix:` | Eliminate live network call & real `time.sleep` in existing tests (`tests_word_details_service.py`, `tests_cambridge_scraper.py`, `tests_enhanced_audio.py`) so test suite runs offline & fast (< 10s). | `vocabulary/tests_word_details_service.py`, `vocabulary/tests_cambridge_scraper.py`, `vocabulary/tests_enhanced_audio.py` | L | `manage.py test` (all 90 pass, < 15s, 0 network warnings) | `git checkout -- <files>` |
| **T1.2** | `test:` | Add URL & API contract snapshot test (`tests/test_url_contracts.py`) verifying every `reverse()` name, URL path, and auth requirement. | `tests/test_url_contracts.py` | L | `manage.py test tests.test_url_contracts` | Delete file |
| **T1.3** | `test:` | Add characterization tests for study selection (`_get_next_card_enhanced`, `api_next_question` across deck/random/favorites/review modes, `api_submit_answer`, `api_end_study_session`, learning queue, difficulty updates) with deterministic RNG. | `tests/test_study_characterization.py` | L | `manage.py test tests.test_study_characterization` | Delete file |
| **T1.4** | `test:` | Add characterization tests for daily/weekly statistics, streak, dashboard, deck CRUD, flashcard CRUD/search/autocomplete, favorites, blacklist, dictation checking/progress/video processing, audio fallback chain, and user ownership isolation (IDOR checks). | `tests/test_statistics_characterization.py`, `tests/test_vocabulary_api_characterization.py`, `tests/test_dictation_characterization.py` | L | `manage.py test` (all green) | Delete files |
| **T1.5** | `chore:` | Add dev tooling (`coverage` pinned in `requirements-dev.txt`), tighten `ruff.toml` (`E, F, W, I, B, UP` scoped cleanly), and add `tests/test_architecture.py` (import-cycle & layering contract enforcement). Record Gate B baseline coverage. | `requirements-dev.txt`, `ruff.toml`, `tests/test_architecture.py` | L | `ruff check`, `manage.py test`, coverage report | `git checkout` |

**Gate B:** Report baseline test count + coverage; proceed automatically if all green.

---

## Phase 2 — High-Confidence Dead-Weight Purge & Localhost Config

*(Remove dead code first so later refactoring touches strictly live code.)*

| ID | Type | Scope | Files Touched | Risk | Verification | Rollback |
|---|---|---|---|---|---|---|
| **T2.1** | `remove:` | Delete `deploy/`, `static/test/*.html` (7 files), `static/audio/README_backup.md`, dead templates `vocabulary/templates/vocabulary/blacklist.html` and `statistics.html`, and broken `css/deck_detail.css` link in `favorites.html`. | Deleted files + `favorites.html` | L | `manage.py check`, `manage.py test` | `git checkout` |
| **T2.2** | `remove:` | Delete dead debug routes (`test-statistics/`, `debug-study/`, `api/test-update-flashcard/`) and unreachable/unused Python functions (`flashcard_list`, `_build_difficulty_groups_cached`, `check_word_spelling_with_languagetool`, `get_cambridge_british_audio`, `fetch_audio_for_words`, duplicate `except` blocks). | `vocabulary/views.py`, `vocabulary/urls.py`, `vocabulary/api_urls.py`, `vocabulary/api_services.py`, `vocabulary/word_details_service.py`, `vocabulary/audio_service.py`, `tests/test_url_contracts.py` | L | `manage.py check`, `manage.py test`, `ruff check` | `git checkout` |
| **T2.3** | `breaking:` | *(Pending Gate A M2 approval)* Remove confirmed unused API endpoints (0 callers) and drop `googletrans` + Unsplash code; update `test_url_contracts.py` and log in `BREAKING_CHANGES.md`. | `vocabulary/views.py`, `vocabulary/api_urls.py`, `dictation/views.py`, `dictation/api_urls.py`, `docs/architecture/BREAKING_CHANGES.md`, `tests/test_url_contracts.py` | L | `manage.py check`, `manage.py test` | `git checkout` |
| **T2.4** | `refactor:` | Simplify `learn_english_project/settings.py` for localhost-only: remove commented PostgreSQL block, `ENABLE_DEBUG`, prod/hosting leftovers (and Cloudflare/Facebook if approved in M3/M4), add structured `LOGGING`, fix `wsgi.py`/`asgi.py` (`settings_minimal` → `settings`), remove redundant `STATIC_ROOT` url serve, update `.gitignore` & `start_server.bat` check. | `learn_english_project/settings.py`, `urls.py`, `wsgi.py`, `asgi.py`, `.gitignore` | L | `manage.py check`, `manage.py test` | `git checkout` |
| **T2.5** | `remove:` | Clean & pin `requirements.txt` (drop `gunicorn`, `whitenoise`, `dj-database-url`, `psycopg2`, transitive pins, and `googletrans` if M2 approved; pin `python-decouple`, `lxml`, `Pillow` exact versions with group comments). Clean 50 unused imports (`F401`) and Vietnamese comments in Python files. | `requirements.txt`, touched `.py` files | L | `pip check`, `ruff check`, `manage.py test` | `git checkout` |

---

## Phase 3 — Core Infrastructure & External Integrations Behind Ports

| ID | Type | Scope | Files Touched | Risk | Verification | Rollback |
|---|---|---|---|---|---|---|
| **T3.1** | `refactor:` | Create `core/` package: `core/exceptions.py` (typed domain/service exceptions), `core/http.py` (shared `HttpClient` with timeouts, retries, logging), `core/json_responses.py` (JSON parsing & error mapping), and `core/cache.py` (unified `CacheKeys` fixing colon/underscore mismatch). | `core/*`, `vocabulary/signals.py`, `vocabulary/cache_utils.py` (shim) | L | `manage.py check`, `manage.py test`, unit tests for `core/` | `git checkout` |
| **T3.2** | `refactor:` | Relocate custom hybrid i18n data into `core/i18n/{en,vi,processor}.py`; keep `vocabulary/context_processors.py` as thin re-export (exact same template contract, `USE_I18N = False`). | `core/i18n/*`, `vocabulary/context_processors.py` | L | `manage.py test`, smoke check `manual_texts` in EN & VI | `git checkout` |
| **T3.3** | `refactor:` | Create `core/integrations/ports.py` + unified `core/integrations/llm.py` (`DatabricksLLMClient`) replacing all 5 duplicated LLM HTTP callers (`ai_service`, `llm_translator`, `word_details_service`, `dictation/checker`, `dictation/quiz_service`). Configurable `LLM_VERIFY_SSL`, SHA-256 cache key for VSTEP. | `core/integrations/ports.py`, `core/integrations/llm.py`, 5 caller modules | M | `manage.py test`, new unit tests for `DatabricksLLMClient` | `git checkout` |
| **T3.4** | `refactor:` | Move remaining external providers behind ports in `core/integrations/`: `cambridge.py`, `dictionary_api.py`, `translation.py`, `tts.py`, `datamuse.py` (adds timeout!), `sd_webui.py`, `youtube.py` (adds oEmbed!). Keep compatibility shims in old modules until Phase 4/6 callers migrate. | `core/integrations/*`, old service modules as thin shims | M | `manage.py test`, integration adapter unit tests | `git checkout` |

---

## Phase 4 — Pure Domain Extraction (Zero Django Imports)

| ID | Type | Scope | Files Touched | Risk | Verification | Rollback |
|---|---|---|---|---|---|---|
| **T4.1** | `refactor:` | Extract pure `vocabulary/domain/`: `difficulty.py`, `study_selection.py` (Strategy-based mode & question-type selection), `learning_queue.py`, `distractors.py`, `cefr.py` (no import-time DB cache read!), `statistics.py` (streak & chart-series calculation). Add fast pure-Python unit tests (target ≥ 95% coverage on `domain/`). | `vocabulary/domain/*`, `tests/unit/test_vocabulary_domain.py`, `tests/test_architecture.py` | M | `manage.py test`, architecture test verifies 0 Django imports in `domain/` | `git checkout` |
| **T4.2** | `refactor:` | Extract pure `dictation/domain/`: `checker.py` (LCS alignment, normalization, proper-noun fuzzy match — no HTTP), `segmenter.py`, `quiz_parser.py`. Add fast pure-Python unit tests. | `dictation/domain/*`, `tests/unit/test_dictation_domain.py` | L | `manage.py test`, architecture test verifies 0 Django/HTTP imports | `git checkout` |

---

## Phase 5 — Application Services, Models Split, QuerySets & Schema Cleanup

| ID | Type | Scope | Files Touched | Risk | Verification | Rollback |
|---|---|---|---|---|---|---|
| **T5.1** | `refactor:` | Split `vocabulary/models.py` (507L) into `vocabulary/models/{deck,flashcard,study,statistics,curation}.py` + `__init__.py` re-export, and create `vocabulary/querysets.py` & `dictation/querysets.py`. Remove `cefr_service` import from `Flashcard` model. | `vocabulary/models/*`, `vocabulary/querysets.py`, `dictation/querysets.py` | M | `makemigrations --check --dry-run` (must show NO changes!), `manage.py test` | `git checkout` |
| **T5.2** | `breaking:` | Create & review migration removing legacy `Flashcard.ease_factor` & `interval` (plus `repetitions` & `next_review` if M1 approved). Remove dummy writes in difficulty updater and fields from `admin.py`. **Test migration on a COPY of real `db.sqlite3`** (compare row counts & invariants before/after). Log in `BREAKING_CHANGES.md`. | `vocabulary/models/flashcard.py`, `vocabulary/migrations/0020_remove_legacy_sm2_fields.py`, `vocabulary/admin.py`, `docs/architecture/BREAKING_CHANGES.md` | **H** | `migrate` on fresh DB AND on copy of `db.sqlite3`; verify row counts; `manage.py test` | Revert migration & restore DB copy |
| **T5.3** | `refactor:` | Build `vocabulary/services/` (`deck_service`, `flashcard_service`, `study_service`, `statistics_service`, `curation_service`, `enrichment_service`, `audio_service`) with dependency injection for ports/clock/RNG and `transaction.atomic()` on multi-write flows. Build `dictation/services/` (`video_service`, `checking_service`, `quiz_service`). | `vocabulary/services/*`, `dictation/services/*`, unit & integration tests | M | `manage.py test`, coverage ≥ 85% on `services/` | `git checkout` |

---

## Phase 6 — Thin Views, Serializers & Per-Domain URLs

| ID | Type | Scope | Files Touched | Risk | Verification | Rollback |
|---|---|---|---|---|---|---|
| **T6.1** | `refactor:` | Create `vocabulary/serializers.py` (request validators + JSON serializers) and split `vocabulary/views.py` (2,795L) into thin `vocabulary/views/{dashboard,decks,flashcards,study,statistics,curation,enrichment,audio,preferences}.py` (< 250L each). Keep `__init__.py` re-exports until URLs migrate. | `vocabulary/serializers.py`, `vocabulary/views/*` | M | `manage.py check`, `manage.py test`, `tests/test_architecture.py` (0 HTTP/ORM chains in views) | `git checkout` |
| **T6.2** | `refactor:` | Split `vocabulary/urls.py` & `api_urls.py` cleanly into `vocabulary/urls/` by domain (preserving all active URL names & paths). Thin `dictation/views.py` to delegate to `dictation/services/`. Delete old flat service shims (`ai_service.py`, `api_services.py`, `image_service.py`, `llm_translator.py`, `word_details_service.py`, `audio_service.py`, `cefr_service.py`, `statistics_utils.py`, `cache_utils.py`) once all callers & tests migrate. | `vocabulary/urls/*`, `dictation/views.py`, delete old shims | M | `manage.py check`, `manage.py test`, `test_url_contracts.py` | `git checkout` |

---

## Phase 7 — Dedicated Bug-Fix Tiles (Each With Reproducing Test First)

*(Kept strictly separate from structural refactors per Rule 9.)*

| ID | Type | Scope | Files Touched | Risk | Verification | Rollback |
|---|---|---|---|---|---|---|
| **T7.1** | `fix:` | **Fix learning queue overwrite in `study_service` / `api_next_question` (Bug B1):** when `_pop_due_queued_card` returns a valid card, actually serve it instead of overwriting `card` in the `study_mode` branch. | `tests/unit/test_study_queue_bug.py`, `vocabulary/services/study_service.py` | M | Failing test first → green after fix + full suite | `git checkout` |
| **T7.2** | `fix:` | **Fix `CustomUser.username` crashes in `admin.py` & `__str__` (Bug B3)** + nullable `card.deck` crash in search/autocomplete (Bug B4) + filename sanitization in `api_save_generated_image` (Bug B15). | `vocabulary/admin.py`, `vocabulary/models/*`, `vocabulary/services/flashcard_service.py`, `vocabulary/services/enrichment_service.py`, tests | L | Reproducing tests pass + full suite | `git checkout` |
| **T7.3** | `fix:` | **Fix N+1 queries & timezone bugs (Bug B11, B12):** single-query latest attempt in `dictation` progress; single-query streak calculation + `timezone.localdate()` in statistics; single grouped query + timezone-aware dates in dashboard; invalidate `api_statistics_data` cache on session end. | `dictation/querysets.py`, `vocabulary/services/statistics_service.py`, `vocabulary/views/dashboard.py`, `vocabulary/signals.py`, tests (assert query count with `assertNumQueries`) | L | `assertNumQueries` tests pass + full suite | `git checkout` |
| **T7.4** | `fix:` | **Remove `@csrf_exempt` from `save_flashcards` (Bug B6)** after verifying all callers (`add_flashcard`, `dictation/practice`) send `X-CSRFToken`. | `vocabulary/views/flashcards.py`, tests | L | CSRF enforcement test + full suite | `git checkout` |

---

## Phase 8 — Templates Cleanup (Partials, Zero Inline Style/Script)

| ID | Type | Scope | Files Touched | Risk | Verification | Rollback |
|---|---|---|---|---|---|---|
| **T8.1** | `refactor:` | Extract shared template partials (`partials/_navbar.html`, `_pagination.html`, `_cefr_badge.html`, `_audio_modal.html`) and move `base.html` inline `<style>` (CSS tokens) into `static/css/tokens.css`. Clean `accounts/base.html` inline script. | `vocabulary/templates/base.html`, `vocabulary/templates/partials/*`, `static/css/tokens.css`, `templates/account/base.html` | L | `manage.py test` + browser smoke test | `git checkout` |
| **T8.2** | `refactor:` | Extract inline `<style>` & `<script>` from simple pages (`dashboard.html`, `favorites.html`, `deck_list.html`, `enhanced_statistics.html`, `dictation/video_list.html`, `dictation/practice.html`) into `static/css/pages/` & `static/js/pages/` with `data-*` attributes and zero `onclick`. | 6 templates + new CSS/JS files | M | `manage.py test` + browser smoke test (console 0 errors) | `git checkout` |
| **T8.3** | `refactor:` | Extract inline `<style>` (1,185L) & `<script>` (862L) from `blacklist_management.html`, inline `<script>` (1,347L) from `add_flashcard.html`, inline `<style>` (1,425L) from `deck_detail.html`, and inline `<style>` (378L) from `study.html`. | 4 heavy templates + page CSS/JS modules | M | `manage.py test` + browser smoke test of all 4 pages | `git checkout` |

---

## Phase 9 — Frontend Modularization (ES Modules & CSS Architecture)

| ID | Type | Scope | Files Touched | Risk | Verification | Rollback |
|---|---|---|---|---|---|---|
| **T9.1** | `refactor:` | Create shared frontend core ES modules (`static/js/core/{api,audio,dom,notifications}.js`) handling CSRF, fetch error normalization, and audio proxy URLs; migrate `main.js`, `dictionary-utils.js`, `ai-examples.js`, `enhanced-audio-manager.js`. | `static/js/core/*`, `static/js/components/*` | M | Browser smoke test across all pages | `git checkout` |
| **T9.2** | `refactor:` | Modularize `static/js/dictation.js` (1,106L) → `static/js/pages/dictation/{index,player,segments,quiz}.js` and `add_flashcard` JS (1,347L) → `static/js/pages/add_flashcard/{index,card-form,quick-add,lookup,vstep}.js` (< 500L/file). | `static/js/pages/dictation/*`, `static/js/pages/add_flashcard/*` | M | Browser smoke test: dictation + add flashcard (quick add, lookup, VSTEP, image gen) | `git checkout` |
| **T9.3** | `refactor:` | Modularize `static/js/deck_detail.js` (2,468L) → `static/js/pages/deck_detail/{index,editor,bulk-audio,image-gen,filters}.js` and `blacklist` JS → `static/js/pages/blacklist/{index,table,actions}.js` (< 500L/file, remove `console.log` spam & `window.*` globals). | `static/js/pages/deck_detail/*`, `static/js/pages/blacklist/*` | M | Browser smoke test: deck detail (edit, audio modal, image gen, fav/blacklist) + blacklist | `git checkout` |
| **T9.4** | `refactor:` | Modularize `static/js/study.js` (4,756L) → `static/js/pages/study/{index,state,api,modes/mc,modes/typing,modes/dictation,audio,timer,summary}.js` (< 500L/file, remove 191 `console.log` & 12 `window.*` globals). | `static/js/pages/study/*`, `vocabulary/templates/vocabulary/study.html` | **H** | Browser smoke test: study page — deck/random/favorites/review + MC/type/dictation + audio + end session | `git checkout` |
| **T9.5** | `refactor:` | Modularize `static/css/study.css` (5,417L) and deduplicate CSS across `tokens.css`, `components/`, and `pages/` so no CSS file exceeds ~800 lines. | `static/css/*` | M | Visual + console browser smoke test across all main pages | `git checkout` |

---

## Phase 10 — Hardening, Verification & Handover

| ID | Type | Scope | Files Touched | Risk | Verification | Rollback |
|---|---|---|---|---|---|---|
| **T10.1** | `remove:` | Final dead-code & asset sweep (run `ruff`, unused-file/template/CSS/JS check, remove confirmed stale management commands from Gate A M6, remove empty dirs). | Cleaned files | L | `ruff check`, `manage.py check`, `manage.py test` | `git checkout` |
| **T10.2** | `chore:` | Verify fresh-venv install from `requirements.txt` (`pip check`, `manage.py check`, `manage.py test`), verify `start_server.bat`, verify full browser smoke test checklist. | `requirements.txt`, `start_server.bat` (if needed) | L | Fresh venv green + smoke test green | `git checkout` |
| **T10.3** | `docs:` | Update `CLAUDE.md`, `AGENTS.md` (recording relaxed rules 6, 9, 11), `README.md`, `docs/INDEX.md`; remove obsolete `docs/*.md` (and `docs/superpowers/` if M7 approved); write `docs/architecture/CONTRIBUTING_ARCH.md` & `REFACTOR_FINDINGS.md` with before/after metrics. | Docs files | L | Link & accuracy check | `git checkout` |

---

## Definition of Done
- [x] `manage.py test`: all green (150/150 pass), 0 skips, coverage on `domain/` + `services/` ≥ 85% (86.5% combined, 94.1% domain), overall 86% ≥ 65% baseline, 0 live network calls.
- [x] `manage.py check` clean; `makemigrations --check --dry-run` clean; `migrate` verified on both fresh DB and copy of real `db.sqlite3`.
- [x] All High-confidence deletions executed; Medium/Low items resolved per owner decision at Gate A.
- [x] Zero production-only scaffolding; localhost-only `settings.py`; `start_server.bat` verified.
- [x] Fresh venv from pinned `requirements.txt` runs app + tests cleanly (`pip check` clean, 150/150 pass).
- [x] `ruff check` clean (`["F", "E9", "B"]`); `tests/test_architecture.py` layering & zero-cycle contracts pass.
- [x] No Python file > 400L (max 359L), no view with business logic or direct HTTP, CC > 10 exceptions documented in `REFACTOR_FINDINGS.md`.
- [x] 0 inline `<style>`, 0 inline `<script>` > 20L, 0 inline `onclick`, max JS 475L (≤ 500L), max CSS 754L (≤ 800L).
- [x] Every external integration behind a Protocol with fake-able tests.
- [x] `BREAKING_CHANGES.md`, `REFACTOR_LOG.md`, `REFACTOR_FINDINGS.md`, `CONTRIBUTING_ARCH.md`, `CLAUDE.md`, `AGENTS.md`, `README.md` updated.
- [x] Manual browser smoke test passes across all 12 main pages with 0 console errors and 0 local 4xx/5xx responses.
