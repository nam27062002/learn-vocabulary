# Refactor Findings

Consolidated record of bugs discovered, risky areas, before/after architectural metrics, and deferred product suggestions from the full architectural refactor.

## 1. Bugs Found & Fixed (22 Total)

| ID | Severity | Location | Description | Status |
|---|---|---|---|---|
| B1 | High | `vocabulary/views.py` (`api_next_question`) | Learning queue card popped by `_pop_due_queued_card` was unconditionally overwritten by `study_mode` selection | Fixed (T7.1) |
| B2 | High | `vocabulary/views.py` (`api_word_performance`) | `.values(..., 'accuracy_percentage')` raises `FieldError` (property, not DB field) and inverts Easy/Hard labels | Removed (dead endpoint, T2.3) |
| B3 | High | `vocabulary/admin.py` & `vocabulary/models.py` | `user__username` in 6 `ModelAdmin.search_fields` crashes on email-only `CustomUser`; 4 `__str__` methods printed `None` | Fixed (T7.2) |
| B4 | Medium | `vocabulary/views.py` (`api_search_word_in_decks`, `api_get_word_suggestions`) | Accessed `card.deck.id` / `card.deck.name` without null-checking nullable `Flashcard.deck` | Fixed (T7.2) |
| B5 | Medium | `vocabulary/views.py` (`debug_study_template`) | Unauthenticated debug view exposed at `/debug-study/` | Removed (T2.2) |
| B6 | Medium | `vocabulary/views.py` (`save_flashcards`) | Unnecessary `@csrf_exempt` despite all callers sending `X-CSRFToken` | Fixed (T7.4) |
| B7 | Medium | `learn_english_project/wsgi.py`, `asgi.py` | Referenced nonexistent `learn_english_project.settings_minimal` | Fixed (T2.4) |
| B8 | Medium | `vocabulary/views.py` (`api_fetch_audio_for_card`, `api_fetch_enhanced_audio`) | `UnboundLocalError`: `logger` imported inside inner `try`, used in outer `except` | Fixed (T6.1) |
| B9 | Medium | `vocabulary/views.py` (`api_update_flashcard_audio`) | Duplicate unreachable `except json.JSONDecodeError` / `except Exception` (Ruff B025) | Removed (T2.2) |
| B10 | Medium | `vocabulary/views.py`, `dictation/views.py` | Multi-write flows (`save_flashcards`, `api_update_flashcard`, `api_process_video`) lacked `transaction.atomic()` | Fixed (T5.3 / T6.1) |
| B11 | Medium | `dictation/views.py`, `vocabulary/statistics_utils.py`, `vocabulary/views.py` | N+1 query loops in `api_get_progress`, `get_study_streak`, and `dashboard` (plus naive `datetime.now()`) | Fixed (T7.3) |
| B12 | Medium | `vocabulary/signals.py` vs `cache_utils.py` | Cache key format mismatch (`:` vs `_`) and stale `api_statistics_data` cache | Fixed (T3.1 / T7.3) |
| B13 | Medium | `vocabulary/ai_service.py` | Non-deterministic salted `hash()` used for `vstep_suggestions` cache key | Fixed (T3.3) |
| B14 | Medium | `vocabulary/templates/vocabulary/favorites.html` | Loaded missing `static/css/deck_detail.css` (HTTP 404) | Fixed (T2.1) |
| B15 | Low | `vocabulary/views.py` (`api_save_generated_image`) | Unsanitized `f'{card.word}.png'` filename | Fixed (T7.2) |
| B16 | Low | `vocabulary/tests_word_details_service.py` | Unmocked `_generate_example_llm` hit live Databricks endpoint during test runs | Fixed (T1.1) |
| B17 | Low | `learn_english_project/settings.py` | Broken Facebook OAuth `'LOCALE_FUNC': 'path.to.callable'` placeholder | Removed (T2.4) |
| B18 | **High** | `vocabulary/statistics_utils.py` (`update_daily_statistics`) | **JOIN inflation bug:** combining `Count('answers__flashcard', distinct=True)` with `Sum('total_questions')`/`Sum('session_duration_seconds')`/`Count('id')` in one `aggregate()` multiplied daily totals by answer count | Fixed (T7.3) |
| B19 | Medium | `vocabulary/templates/vocabulary/deck_detail.html` | Duplicate `<script src="dictionary-utils.js">` (already loaded in `base.html`) threw `SyntaxError: Identifier 'DictionaryUtils' has already been declared` | Fixed (T9.6, caught in browser smoke test) |
| B20 | Low | `static/js/study.js` | `testAudioLoad()` requested nonexistent `/static/audio/correct.mp3` (404 on every load) and assigned undeclared global `deckIds` | Fixed (T9.4) |
| B21 | Low | `vocabulary/templates/vocabulary/blacklist_management.html` | Orphaned CSS declarations with stray closing `}` (unbalanced braces) | Fixed (T9.5) |
| B22 | Low | `vocabulary/management/commands/fix_statistics.py` | Stale inline imports from removed `vocabulary.statistics_utils` | Fixed (T10.1) |

## 2. Documented Complexity Exceptions (CC > 10)

All production Python files are `<= 359` lines (cap: 400L). Remaining functions with cyclomatic complexity > 10 are bounded CLI orchestration or multi-field input validation/serialization paths where splitting further would add indirection without clarity:
- Management CLI scripts (`fix_statistics.py:fix_user_statistics` CC=22, `generate_all_images.py:handle` CC=20, `delete_user.py:handle` CC=12): linear command-line step runners.
- Service orchestration (`flashcard_service.py:update_flashcard` CC=19 & `save_flashcards_batch` CC=14, `video_service.py:process_youtube_video` CC=14, `audio_service.py:proxy_audio` CC=13, `study_service.py:get_next_question` CC=12, `statistics_service.py:get_user_statistics_summary` CC=12, `enrichment_service.py:lookup_word_details` CC=12): sequential validation/fallback pipelines.

## 3. Rules Updated in `AGENTS.md` (Authorized by Owner)

- **Rule 6 (relaxed):** Legacy SM-2 fields (`ease_factor`, `interval`, `repetitions`, `next_review`) moved from "frozen" to **removed** via `vocabulary/migrations/0020_remove_legacy_sm2_fields.py` (tested lossless on a full copy of `db.sqlite3`).
- **Rule 9 (relaxed):** Changed from "behavior-preserving refactors only" to typed single-concern tiles (`refactor:` / `remove:` / `fix:` / `feat:` / `breaking:`).
- **Rule 11 (added):** Internal contract changes are allowed when all callers and contract tests are updated together, migrations preserve data, and changes are recorded in `docs/architecture/BREAKING_CHANGES.md`.

## 4. Deferred / Optional Product Suggestions (Out of Refactor Scope)

- **Offline Tailwind CSS build:** Currently uses Tailwind CDN (`cdn.tailwindcss.com`, approved M8). If 100% offline local operation is needed later, swap CDN for the standalone `tailwindcss` CLI binary.
- **SQLite `db.sqlite3` size / image cache audit:** `db.sqlite3` is ~770 MB, likely inflated by 7-day base64 1024×1024 PNGs stored in `cache_table` (`generated_image`). Consider storing generated image cache files on disk and running `VACUUM` on a backed-up copy of `db.sqlite3`.
- **Study algorithm query scaling:** `order_by('?')` on SQLite does a full table scan; for collections > 10k cards, random offset selection would avoid full scans.
- **Apply pending migration when ready:** Migration `vocabulary/migrations/0020_remove_legacy_sm2_fields.py` was tested lossless on a copy of `db.sqlite3` (all 35 tables & 1,082 flashcards preserved), while live `db.sqlite3` was kept untouched during refactor. Run `& .\.venv\Scripts\python.exe manage.py migrate` when ready to apply it to live `db.sqlite3`.
