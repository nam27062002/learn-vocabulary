# Contributing & Architecture Guide

This guide explains **where new code goes** and provides concrete checklists for extending the application without violating its layering rules.

## Layering & Dependency Rule

Dependencies point strictly **inward**:

```
presentation (views/, serializers.py, urls/, templates/, static/)
        │
        ▼
application  (services/)
        │
        ├──▶ domain (pure Python — zero Django / HTTP imports)
        └──▶ ports  (core/integrations/ports.py)  ◀── infrastructure (core/integrations/*)
```

Enforced automatically by [tests/test_architecture.py](../../tests/test_architecture.py):
- `*/domain/*.py` must **never** import `django`, `requests`, `urllib`, or `core.integrations`.
- `*/views/*.py` and `dictation/views.py` must **never** import `requests`, `urllib`, or `core.integrations` directly — always go through a service.
- Zero circular imports across `core`, `vocabulary`, `dictation`, and `accounts`.

## Where Does New Code Go?

| Concern | Location | Rules |
|---|---|---|
| Pure business rules, scoring, selection, text parsing | `<app>/domain/` | Pure Python, no Django/HTTP imports, unit-testable without DB |
| Multi-step use-cases, transactions, orchestration | `<app>/services/` | Inject external clients/clock/RNG as optional parameters; wrap multi-writes in `transaction.atomic()` |
| Reusable ORM queries & filters | `<app>/querysets.py` | Attach custom QuerySets as managers on models |
| Models | `vocabulary/models/<aggregate>.py` (re-exported in `__init__.py`), `dictation/models.py`, `accounts/models.py` | Schema only — no service or HTTP imports |
| Input validation & JSON serialization | `vocabulary/serializers.py` | Pure functions / dataclasses shaping request & response dicts |
| HTTP endpoints & HTML pages | `vocabulary/views/<domain>.py`, `dictation/views.py` | Thin controllers only: parse/validate -> call service -> render or `json_ok`/`json_error` |
| External HTTP/API clients | `core/integrations/<provider>.py` | Implement a `Protocol` from `core/integrations/ports.py`; use `core.http.HttpClient` |
| Shared cross-cutting utilities | `core/` (`exceptions.py`, `http.py`, `json_responses.py`, `cache.py`, `i18n/`) | App-agnostic infrastructure |
| Page scripts | `static/js/pages/<page>/` | Native ES modules (`<script type="module">`), < 500 lines/file, no inline `<script>` > 20L or `onclick` |
| Page stylesheets | `static/css/pages/<page>/` | Modular CSS imported from entry stylesheet, < 800 lines/file, 0 `<style>` tags in templates |
| Tests | `tests/unit/` (no DB), `tests/test_<feature>.py` (integration/contracts) | Mock all network calls; deterministic RNG/clock |

## Checklist: Adding a New Feature

1. **Domain first**: put pure rules in `<app>/domain/<topic>.py` with fast unit tests in `tests/unit/`.
2. **Model / QuerySet**: if persistence is needed, update the aggregate model, add reusable queries in `<app>/querysets.py`, run `makemigrations`, and test the migration on a copy of `db.sqlite3`.
3. **Service**: add use-case functions in `<app>/services/<domain>_service.py` with `transaction.atomic()` for multi-writes and dependency injection for external ports.
4. **View & URL**: add a thin view in `<app>/views/<domain>.py`, serialize via `serializers.py`, register the route in `vocabulary/urls/{pages,api}.py` (or `dictation/urls.py`), and add it to `tests/test_url_contracts.py`.
5. **Frontend**: pass server data via `data-*` attributes or `<script type="application/json">`; place logic in `static/js/pages/<page>/` and CSS in `static/css/pages/<page>/`.
6. **i18n**: add EN & VI strings in `core/i18n/messages.py` (never use Django `{% trans %}`).
7. **Verify**: run `manage.py check`, `ruff check .`, `manage.py test`, and browser smoke test.

## Checklist: Adding a New External Provider

1. Define or reuse a `Protocol` in `core/integrations/ports.py`.
2. Implement the adapter in `core/integrations/<provider>.py` using `core.http.HttpClient` (explicit timeout, retry, error mapping to `ExternalServiceError`).
3. Read any new env var in `learn_english_project/settings.py` (never scatter `os.environ` calls inside domain/services) and document the key name in `CLAUDE.md`.
4. Add unit tests with mocked HTTP responses in `tests/unit/test_integrations_adapters.py`.
5. Inject the adapter into the calling service with a default factory so callers and tests can swap it cleanly.

## Checklist: Adding a New Quiz Type

1. Register the quiz type strategy in `vocabulary/domain/study_selection.py` (avoid adding `if/elif` chains inside views).
2. Add question payload building in `vocabulary/services/study_service.py` and unit tests in `tests/unit/test_vocabulary_domain.py` + `tests/test_study_characterization.py`.
3. Add a dedicated renderer function in `static/js/pages/study/question-renderer.js` and wire it in `static/js/pages/study/session.js`.
4. Verify all quiz modes in the browser with 0 console errors.
