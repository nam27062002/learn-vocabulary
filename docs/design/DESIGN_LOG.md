# Design System Rebuild Log

One line per completed design tile. Newest first.

- 2026-12-31 — P4 (`docs:`): updated `DESIGN_SYSTEM.md` ("How to add a page / component"), `AGENTS.md`, and `CLAUDE.md` with offline design-system guardrails; fixed blacklist pagination key (`data.pagination`) caught in visual regression; full `ui_audit.ps1` (0 violations) + `manage.py test` (150/150 green)
- 2026-12-31 — P3 (`chore:`): removed 23 obsolete CSS/JS files/folders (CSS 282.4 KB -> 72.1 KB, -74.5%), added automated `scripts/ui_audit.py` + `scripts/ui_audit.ps1` (0 violations), captured 58 visual regression screenshots (`docs/design/after/`) with 0 console errors and 0 UI CDN requests
- 2026-12-31 — P2.10–11 (`design:`): unified all 15 auth/social templates onto `base.html` (removed animated mesh gradients, blur blobs, glassmorphism, Google Fonts), updated `accounts/mixins.py`, added plain `404.html` and `500.html`
- 2026-12-31 — P2.9 (`design:`): rebuilt Dictation list & practice with shared design tokens/components, dropped Tailwind classes and emojis, preserved YouTube player/quiz/flashcard hooks
- 2026-12-31 — P2.6–8 (`design:`): rebuilt Statistics (4 KPIs + 2 zero-dependency inline-SVG charts, dropped Chart.js CDN), Favorites (1-click Study favorites, quiet ghost remove), and Blacklist (dropped FA 6.4 CDN, 4 rainbow KPI cards, grid toggle, and EN/VI mix)
- 2026-12-31 — P2.3–5 (`design:`): rebuilt Add Flashcard (dropped SortableJS CDN, added ↑/↓ reorder & Dashboard quick-add prefill), Deck List, and Deck Detail (replaced dark 1-card carousel with scannable filterable word list + 1-click Study deck + Tools menu)
- 2026-12-31 — P2.1–2 (`design:` / `feat:`): added read-only Dashboard summary (`due_cards`, `studied_today`, `current_streak`, `decks`) & `/study/?mode=&deck=&autostart=1` deep-links; rebuilt Study (distraction-free centered card, Options modal, collapsible spelling diff, full keyboard loop `1–4`/`Space`/`Enter`/`R`/`Esc`) & Dashboard
- 2026-12-31 — P1 (`design:`): built token system (`tokens.css` light/dark AA), modular `base/*` + `components/*` CSS, inline SVG icon partial & JS helper, rebuilt `base.html` (dropped Tailwind & Font Awesome CDNs) + 5-item `_navbar.html` + shared partials + `/dev/styleguide/`, fixed EN blacklist strings in `core/i18n/messages.py`
- 2026-12-31 — P0 (`design:`): completed read-only UX audit across 28 templates, 35 CSS files (282.4 KB), and 120 baseline screenshots (`docs/design/audit/`); authored `UX_AUDIT.md` and `DESIGN_SYSTEM.md`; Gate A approved
