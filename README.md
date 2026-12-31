# Learn Vocabulary (Localhost Django App)

A localhost-only Django 5.2 vocabulary & listening-dictation application featuring difficulty-weighted flashcard study, AI-assisted enrichment, YouTube dictation practice, and learning analytics.

## Quick Start (Windows)

```powershell
# 1. Create and activate virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# 2. Install pinned runtime dependencies
pip install -r requirements.txt

# 3. Configure .env (see CLAUDE.md for variable list)

# 4. Apply database migrations & create cache table
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py createcachetable

# 5. Start the localhost server (or run start_server.bat)
.\.venv\Scripts\python.exe manage.py runserver 8000
```

Open `http://127.0.0.1:8000/` in your browser.

## Features

- **Flashcard & Deck Management**: Create, edit, organize, search, favorite, and blacklist flashcards with CEFR levels, audio pronunciation, example sentences, and optional local Stable Diffusion AI illustrations.
- **Difficulty-Weighted Study**: Multiple-choice, typing (with letter-by-letter spelling diff), dictation, and pronunciation recording across Deck, Random (with CEFR filtering), Incorrect Review, and Favorites modes.
- **YouTube Dictation & AI Quiz**: Segment YouTube transcripts, practice sentence-by-sentence dictation with AI semantic checking, save new words directly to decks, and take generated comprehension quizzes.
- **Learning Analytics**: Daily/weekly statistics, streaks, and accuracy charts.
- **Custom Hybrid EN/VI Interface**: Fast session-based EN/VI switching (`USE_I18N = False`).

## Tech Stack

- **Backend**: Django 5.2, SQLite (`db.sqlite3`), django-allauth (email + Google OAuth)
- **Frontend**: Vanilla ES Modules, modular CSS + Tailwind CSS (CDN)
- **External Integrations (behind ports in `core/integrations/`)**: Databricks LLM, Cambridge Dictionary, Free Dictionary API, Datamuse, Google Translate (`deep-translator`), Google TTS, YouTube Transcript API, local Stable Diffusion WebUI

## Documentation

- [docs/INDEX.md](docs/INDEX.md) — Documentation hub
- [CLAUDE.md](CLAUDE.md) — Architecture & environment reference
- [AGENTS.md](AGENTS.md) — Project rules & verification commands
- [docs/architecture/CONTRIBUTING_ARCH.md](docs/architecture/CONTRIBUTING_ARCH.md) — Where new code goes & extension checklists
