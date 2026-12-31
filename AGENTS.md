# AGENTS.md — Project Rules

Agent-facing rules for this repo. Architecture overview lives in [CLAUDE.md](CLAUDE.md) and contribution checklists live in [docs/architecture/CONTRIBUTING_ARCH.md](docs/architecture/CONTRIBUTING_ARCH.md).
Refactor history lives in [REFACTOR_PLAN.md](REFACTOR_PLAN.md), [REFACTOR_LOG.md](REFACTOR_LOG.md), and [REFACTOR_FINDINGS.md](REFACTOR_FINDINGS.md).

## Environment (Windows)

- System `python` does NOT have Django installed. ALWAYS run Python through the project venv:
  ```powershell
  & .\.venv\Scripts\python.exe manage.py <command>
  ```
- Never edit, commit, or print `.env` values. Never overwrite or commit `db.sqlite3` or `media/`.

## Verification Commands

```powershell
& .\.venv\Scripts\python.exe manage.py check           # project / "compile" check
& .\.venv\Scripts\ruff.exe check .                     # lint gate
& .\.venv\Scripts\python.exe manage.py test            # full offline test suite (0 failures)
& .\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run
```

## Hard Rules

1. **English comments only** — no Vietnamese in code comments (`docs/ENGLISH_COMMENT_RULE.md`).
2. **Check after every change** — run `manage.py check` and `ruff check .` once modifications are in; fix errors before adding more logic (`docs/COMPILE_CHECK_RULE.md`).
3. **Tests green before "done"** — run the test suite before claiming a task is complete; never delete or weaken failing tests to get green.
4. **i18n is custom-hybrid, NOT Django i18n** — `USE_I18N = False`. Never add `{% trans %}` tags or re-enable `LocaleMiddleware`. Strings live in `core/i18n/messages.py` and flow through `vocabulary.context_processors.i18n_compatible_translations`.
5. **Tests placement** — pure domain/service/core unit tests go in `tests/unit/test_<layer>.py`; feature/API/contract tests in `tests/test_<feature>.py`; app-specific tests in `vocabulary/tests*.py`. All external network calls must be mocked.
6. **Legacy SM-2 fields removed (relaxed from prior "frozen" rule)** — `Flashcard.ease_factor`, `interval`, `repetitions`, and `next_review` were removed in `vocabulary/migrations/0020_remove_legacy_sm2_fields.py` (logged in `docs/architecture/BREAKING_CHANGES.md`). Active scheduling uses `difficulty_score`, `times_seen_today`, and `last_seen_date`.
7. **New dependencies** — pin exact versions in `requirements.txt` (runtime) or `requirements-dev.txt` (dev tools) with a group comment. Keep `requirements.txt` minimal and localhost-only.
8. **Templates & frontend design system** — zero `<style>` blocks, zero inline `<script>` > 20 lines, zero inline `onclick`, zero inline `style=` (except dynamic progress bar `width`). Pass Django context via `data-*` or `<script type="application/json">`. Every page extends `base.html` and uses `static/css/tokens.css` + shared components (`.btn`, `.card`, `.field`, `.modal`, `_icon.html`) with **zero** raw color literals outside `tokens.css`, zero gradients/blur/CDNs, and zero emoji icons. Keep Python ≤ 400L, JS ≤ 500L, CSS ≤ 800L. Run `.\scripts\ui_audit.ps1` after UI edits.
9. **Change discipline (relaxed from prior "behavior-preserving only" rule)** — one concern per tile/change (`refactor:` / `remove:` / `fix:` / `feat:` / `breaking:`). Never mix unrelated structural refactors with feature/bug changes. Fix bugs with a reproducing test first.
10. **Commits** — do not `git commit` unless the user explicitly asks; keep commit messages short and imperative.
11. **Contract changes (added during architectural refactor)** — internal URL, JSON, schema, or template contracts may change when justified, provided all callers and contract tests (`tests/test_url_contracts.py`) are updated in the same change, schema migrations are lossless and verified on a copy of `db.sqlite3`, and changes are recorded in `docs/architecture/BREAKING_CHANGES.md`.
