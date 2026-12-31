# Deletion Audit

Every proposed deletion below has been verified with static and dynamic reference scans across Python, HTML templates, JS, CSS, URLs, signals, admin, settings, and tests.

Confidence levels:
- **High:** Proven unused or explicitly out-of-scope (production/hosting scaffolding). Safe to delete in dedicated `remove:` tiles after Gate A approval.
- **Medium / Low:** Potentially used by owner's manual/ad-hoc workflow, external tools, or represents a breaking contract/feature removal. **Requires explicit owner decision at Gate A.**

---

## 1. High-Confidence Deletions (Safe to Execute in Plan)

### 1.1 Production / Hosting Scaffolding (Localhost-Only Scope)
| Target | Type | Evidence | Rollback |
|---|---|---|---|
| `deploy/` | Empty directory | `Get-ChildItem -Force -Recurse deploy` returned 0 items. | `mkdir deploy` |
| `gunicorn==21.2.0` in `requirements.txt` | Dependency | 0 references in repo; UNIX production WSGI server unused on Windows localhost. | Re-add line |
| `whitenoise==6.6.0` in `requirements.txt` | Dependency | 0 references in `settings.py` or anywhere in repo; `runserver` serves static files directly. | Re-add line |
| `dj-database-url==2.1.0` in `requirements.txt` | Dependency | 0 references in repo; SQLite is DB of record. | Re-add line |
| `psycopg2` (unpinned) in `requirements.txt` | Dependency | 0 references in repo; PostgreSQL block in `settings.py` is commented out. | Re-add line |
| Commented-out PostgreSQL block in `learn_english_project/settings.py:86-98` | Dead config | Commented out; localhost uses SQLite only. | Git revert |
| `static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)` in `learn_english_project/urls.py:40` + `staticfiles/` generated dir | Prod artifact | `django.contrib.staticfiles` serves `STATICFILES_DIRS` directly under `runserver`; `staticfiles/` is already `.gitignore`d collected output. | Git revert / `collectstatic` |
| `settings_minimal` references in `wsgi.py` / `asgi.py` | Broken config | `learn_english_project/settings_minimal.py` does not exist; fix both to `learn_english_project.settings`. | Git revert |

### 1.2 Unused / Transitive Dependencies in `requirements.txt`
| Package | Evidence | Note |
|---|---|---|
| `beautifulsoup4==4.13.4` & `soupsieve==2.7` | 0 imports (`bs4` / `beautifulsoup`) in project code. Transitive dependency of `deep-translator` only. | Installed automatically by `deep-translator`. |
| `asgiref`, `sqlparse`, `urllib3`, `charset-normalizer`, `idna`, `certifi`, `typing_extensions`, `cffi`, `pycparser` | Transitive sub-dependencies listed as top-level pins (causes version drift). | Keep direct deps pinned in `requirements.txt` (or split lockfile if desired); verify via fresh venv install + `pip check`. |
| `PyJWT==2.10.1`, `cryptography==45.0.5` | 0 direct imports in project code (`django-allauth[socialaccount]` pulls them if needed — verify in fresh venv!). | Check during fresh-venv verification; keep only if `django-allauth` Google OAuth requires explicit install (`django-allauth[socialaccount]`). |

*(Note: **KEEP** `Pillow` (pinned exact version) — required at runtime by Django `models.ImageField` even though `PIL` is not directly imported! Pin `python-decouple==3.8` and `lxml==6.1.0`.)*

### 1.3 Dead Templates & Static Files
| Path | LOC | Evidence |
|---|---:|---|
| `static/test/api-debug.html` | 304 | 0 references anywhere in repo; throwaway manual test HTML. |
| `static/test/audio-feedback-test.html` | 384 | 0 references anywhere in repo; throwaway manual test HTML. |
| `static/test/cefr-filter-preview.html` | 340 | 0 references anywhere in repo; throwaway manual test HTML. |
| `static/test/dictionary-fallback-test.html` | 229 | 0 references anywhere in repo; throwaway manual test HTML. |
| `static/test/dictionary-test.html` | 268 | 0 references anywhere in repo; throwaway manual test HTML. |
| `static/test/enhanced-audio-test.html` | 317 | 0 references anywhere in repo; throwaway manual test HTML. |
| `static/test/favorites-debug.html` | 216 | 0 references anywhere in repo; throwaway manual test HTML. |
| `static/audio/README_backup.md` | 79 | 0 references; leftover backup doc inside static assets. |
| `vocabulary/templates/vocabulary/blacklist.html` | 441 | 0 references anywhere; superseded by `blacklist_management.html` (`blacklist_page` renders `blacklist_management.html`). |
| `vocabulary/templates/vocabulary/statistics.html` | 62 | 0 references anywhere; superseded by `enhanced_statistics.html` (`statistics_view` renders `enhanced_statistics.html`). |
| Broken `<link href="{% static 'css/deck_detail.css' %}">` in `favorites.html` | 1 | `static/css/deck_detail.css` does not exist (404 on every load). |

### 1.4 Dead Python Code, Debug Routes & Unused Imports
| Target | Location | Evidence |
|---|---|---|
| `flashcard_list` view | `vocabulary/views.py:1094-1101` | Not registered in any URLconf; renders nonexistent `vocabulary/flashcard_list.html`. |
| `_build_difficulty_groups_cached` | `vocabulary/views.py:161-200` | 0 callers anywhere in repo (superseded by `_get_next_card_enhanced`). |
| `test_statistics_view` + URL `test-statistics/` | `vocabulary/views.py:760`, `vocabulary/urls.py:25` | 0 references in app/templates/JS/tests; throwaway debug view. |
| `debug_study_template` + URL `debug-study/` | `vocabulary/views.py:2749`, `vocabulary/urls.py:26` | 0 references; unauthenticated debug view exposing study template. |
| `api_test_update_flashcard` + URL `api/test-update-flashcard/` | `vocabulary/views.py:1703`, `vocabulary/api_urls.py:14` | 0 references in app/templates/JS/tests; throwaway debug endpoint. |
| `check_word_spelling_with_languagetool` | `vocabulary/api_services.py:29-56` | 0 callers anywhere in repo. |
| `get_cambridge_british_audio` | `vocabulary/word_details_service.py:231-245` | Marked deprecated; 0 callers anywhere in repo. |
| `fetch_audio_for_words` | `vocabulary/audio_service.py:505-517` | 0 callers anywhere in repo. |
| Unused `cache_utils` functions/classes (`FlashcardCache`, `StudySessionCache`, `DeckCache`, `cache_result`, `clear_user_cache`, `clear_all_cache`, `get_cache_stats`) | `vocabulary/cache_utils.py` | Imported in `views.py` as F401 unused imports or 0 callers anywhere; replaced by clean `core/cache.py`. |
| Duplicate unreachable `except` blocks | `vocabulary/views.py:2028-2031` | Ruff `B025` — unreachable after identical `except` handlers directly above. |
| 50 unused imports (`F401`) & 4 unused local vars (`F841`) | Across `vocabulary/`, `dictation/`, `accounts/`, `tests/` | Proven by `ruff check --select F401,F841`. |
| `print(..., file=sys.stderr)` debug blocks | `vocabulary/views.py` (`api_get_incorrect_words_count`, `_update_card_difficulty`, `suggest_words`, `get_word_details_api`, etc.) | Debug print spam; replace with structured `logging`. |
| `ENABLE_DEBUG` setting | `learn_english_project/settings.py:24` | Only gates 3 `print("[DEBUG] ...")` statements in `views.py`; standard `logging` level replaces it. |

### 1.5 Legacy Model Fields (Authorized by Owner)
| Field | Model | Evidence |
|---|---|---|
| `ease_factor`, `interval` | `vocabulary.Flashcard` | Explicitly authorized for removal. Only written as dummy resets in `_update_card_difficulty` and listed in `admin.py`. Zero business logic reads them. |

### 1.6 Obsolete / Duplicate Documentation in `docs/`
| Files | Evidence |
|---|---|
| `docs/README.md`, `docs/PROJECT_ORGANIZATION.md`, `docs/PROJECT_REORGANIZATION_SUMMARY.md`, `docs/PROJECT_STRUCTURE.md`, `docs/DOCUMENTATION_ORGANIZATION.md` | Stale (2025, claim Bootstrap + Django 5.1.7 + Render + `settings_minimal.py`), reference deleted files (`DROPDOWN_FIX.md`, `LOCALIZATION_RULE.md`, `test_dropdown.html`), superseded by `CLAUDE.md` + `docs/architecture/`. |
| `docs/SPACED_REPETITION_ANALYSIS.md`, `docs/DATABASE_SCALABILITY_IMPROVEMENTS.md`, `docs/CEFR_FILTER_IMPLEMENTATION.md`, `docs/DICTIONARY_FALLBACK_IMPLEMENTATION.md`, `docs/DIFFICULTY_BASED_SYSTEM.md`, `docs/QUICK_ADD_FEATURE.md`, `docs/RANDOM_STUDY_FEATURE.md`, `docs/STUDY_SESSION_TIMER_FEATURE.md`, `docs/WORD_SEARCH_FEATURE.md` | Historical AI implementation summaries describing old monolithic code (will be outdated after refactor; consolidate key behavioral rules into `docs/architecture/`). *(Confirm at Gate A if you want to archive vs delete `docs/superpowers/` plans/specs.)* |

---

## 2. Medium / Low-Confidence Deletions (NEED OWNER CONFIRMATION AT GATE A)

Please confirm **Keep** or **Delete** for each item below before Phase 2 starts:

| # | Item | Confidence | Evidence & Trade-off | Recommendation |
|---|---|---|---|---|
| **M1** | **Remaining 2 legacy SM-2 fields on `Flashcard`:** `repetitions` & `next_review` | Medium | Like `ease_factor`/`interval`, marked `(not used)` in `models.py` and only reset to `0`/today in `_update_card_difficulty` (plus printed in `analyze_study_algorithm` cmd). Removing all 4 SM-2 fields in one migration is cleaner than leaving half behind. | **Delete** together with `ease_factor` & `interval` in one tested migration. |
| **M2** | **10 unreferenced API endpoints** (0 callers in templates/JS/tests):<br>• `api/translate-word-to-vietnamese/` (only caller of `googletrans`!)<br>• `api/get-related-image/` (only caller of Unsplash)<br>• `api/study/next-card/` & `api/study/submit-review/` (old SM-2 study loop)<br>• `api/statistics/data/` & `api/statistics/word-performance/` (crashes with `FieldError`)<br>• `api/incorrect-words/add/` & `api/incorrect-words/resolve/` (already handled inside `api_submit_answer`)<br>• `api/blacklist/count/`<br>• `api/cefr/get-level/` & `api/cefr/update-level/`<br>• `api/dictation/videos/<video_id>/segments/` | Medium | Verified with static + dynamic substring scans across all templates, JS, and Python files: **0 callers**. Removing `api/translate-word-to-vietnamese/` also lets us **drop `googletrans==4.0.2`** (and its `httpx`/`h2` dependency tree!) since `deep-translator` handles `api/translate-to-vietnamese/`. | **Delete** all 10 + drop `googletrans` (log in `BREAKING_CHANGES.md`). Keep any you call manually via curl/scripts. |
| **M3** | **Cloudflare Tunnel settings** in `settings.py` (`ALLOWED_HOSTS += ['.trycloudflare.com']`, `CSRF_TRUSTED_ORIGINS`, `SECURE_PROXY_SSL_HEADER`) | Medium | Prompt says localhost-only (`127.0.0.1`/`localhost`), but `.trycloudflare.com` is often used to access a local PC app from a phone temporarily. | **Delete** unless you actively use `cloudflared` tunnel to study on mobile. |
| **M4** | **Facebook OAuth provider** (`allauth.socialaccount.providers.facebook`, broken `'LOCALE_FUNC': 'path.to.callable'`, Facebook button in `templates/account/login.html`) | Medium | Config has an unconfigured placeholder `'path.to.callable'`. Google OAuth & email login work. | **Delete** broken Facebook provider + button; keep Google OAuth + email login. |
| **M5** | **Gmail SMTP vs Console email backend** (`settings.py:194-205`, `ACCOUNT_EMAIL_VERIFICATION = 'mandatory'`) | Low | On localhost single-user, keeping SMTP works if `.env` already has Gmail credentials, or switching to `console.EmailBackend` simplifies local dev. | **Keep** current SMTP behavior (via `.env` with safe fallback to console if `EMAIL_HOST_USER` is empty) so existing setup never breaks. |
| **M6** | **One-off / test management commands** (`vocabulary/management/commands/`):<br>• `test_statistics.py` (38L)<br>• `test_enhanced_audio_api.py` (184L)<br>• `analyze_study_algorithm.py` (127L)<br>• `populate_statistics.py` (177L)<br>• `diagnose_statistics.py` (251L) & `fix_statistics.py` (245L)<br>• `load_cefr_wordlist.py` (imports unlisted `pandas`!)<br>• `populate_cefr_data.py` & `update_all_cefr_levels.py` | Medium | `generate_all_images.py` and `populate_examples.py` are clearly active operational tools (have recent commits & tests). `test_statistics` & `test_enhanced_audio_api` are manual test scripts superseded by `manage.py test`. `load_cefr_wordlist.py` crashes without `pandas`. | **Delete** `test_statistics`, `test_enhanced_audio_api`, `analyze_study_algorithm`; **Keep** `generate_all_images`, `populate_examples`, `cleanup_avatars`, `delete_user`. Please confirm on `diagnose/fix/populate_statistics` and `cefr` commands. |
| **M7** | **`docs/superpowers/`** (9 plan files + 7 design specs, ~8,300 lines) | Medium | Historical AI session plans/specs from April–May 2026. Not referenced by code. | **Delete** (recoverable in git history) or **Keep** if you use them as personal design logs. |
| **M8** | **Tailwind CDN vs Local Tailwind Build** | Low | Currently loaded via `<script src="https://cdn.tailwindcss.com">` in `base.html` and `account/base.html`. Works fine on localhost with internet; replacing with a build adds a CLI tool/watch step. | **Keep CDN** for this refactor (zero build-step friction on localhost); revisit only if you want offline-only support. |
| **M9** | **Language switcher / Vietnamese UI (`manual_texts` + `api/set-language/`)** | Low | Works today via `vocabulary.context_processors.i18n_compatible_translations`. Rule 5 mandates keeping its behavior identical. | **Keep** and clean up into `core/i18n/{en,vi,processor}.py` (no behavior change). |
