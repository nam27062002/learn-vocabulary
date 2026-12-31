# UX & Visual Design Audit — `learn-vocabulary`

> **Audit date:** 2026-12-31  
> **Scope:** All 28 templates, 35 CSS files (282.4 KB / 13,422 lines), 44 JS modules, and 106+ live screenshots across `375px`, `768px`, and `1280px` in Light and Dark themes (`docs/design/audit/`).  
> **Method:** Read-only static code inventory + headless Chrome CDP capture against a throwaway copy of `db.sqlite3` (real `db.sqlite3` untouched; 0 console errors during capture).

---

## 1. Executive Summary

The application has strong backend architecture, but its frontend is a patchwork of **at least five conflicting visual styles** accumulated across AI-generated pages:

1. **Auth pages (`templates/account/*`)**: Dark animated mesh gradient + 3 `blur(80px)` floating neon blobs + frosted glassmorphism card + Google Fonts (`Outfit` + `Inter`).
2. **Dashboard / Add Flashcard / Deck Detail / Blacklist**: Hardcoded dark-navy surfaces (`#1a1a2e`, `#232345`, `#0f172a`) rendered directly on light-mode `#f3f4f6` backgrounds — breaking light mode completely.
3. **Study & Favorites**: Bright white cards with glowing purple gradients, rainbow pastel boxes, and raw emoji buttons (`😰`, `😅`, `😊`, `😎`, `🚀`, `💔`).
4. **Deck List & Statistics**: White Tailwind-ish cards with gradient purple headings, emoji titles, and 5 Chart.js canvases.
5. **Dictation**: Flat Tailwind gray/indigo UI with inline SVGs (noticeably calmer than the rest, highlighting the lack of a shared system).

### Critical Defects Caught in Live Screenshots

| Severity | Finding | Evidence Screenshot |
|---|---|---|
| **P0 — Accessibility** | **Vietnamese definitions are unreadable in light mode** on the Study card (pale yellow text on cream background, ~1.2:1 contrast). | `docs/design/audit/state_study_mc_revealed_1280_light.png`, `state_study_type_front_1280_light.png` |
| **P0 — Accessibility** | **Study mode secondary text ("3 favorite words") is white-on-light-gray** in light mode (~1.8:1 contrast). | `docs/design/audit/study_setup_1280_light.png` |
| **P0 — Layout Bug** | **Mobile 375px icon collision**: on the Study card metadata strip, the `B2` CEFR pill overlaps behind the purple microphone button. | `docs/design/audit/state_study_mc_revealed_375_light.png` |
| **P0 — Study Loop** | **Zero keyboard-only study flow**: no Space/Enter reveal, no `1–4` grading, no `R` audio replay, no `Esc` exit; mouse is required for every MC card and every grade button. | `static/js/pages/study/session.js` |
| **P1 — Broken Copy** | **Vietnamese strings are stored inside `EN_MESSAGES`** in `core/i18n/messages.py` (e.g. `blacklist_management: "Quản lý danh sách đen"`), causing the Blacklist page to render mixed Vietnamese/English even in English mode. | `docs/design/audit/blacklist_1280_light.png` |
| **P1 — Broken UI** | **Invisible heading on Statistics** ("Cards per Deck" renders white/transparent next to `📚`), plus broken default avatar image in the navbar (`alt="avatar"` overflows the circle). | `docs/design/audit/statistics_1280_light.png`, `dashboard_1280_light.png` |
| **P1 — Mobile Chrome** | **Study top bar eats ~35% of the 375px viewport** (`Back`, `Timer`, `Correct/Incorrect`, `Progress`, `Sound Feedback` toggle, `Skip Feedback` toggle) before the card even begins. | `docs/design/audit/state_study_mc_revealed_375_light.png` |
| **P1 — Offline Failure** | **6 external CDN/font origins** required at runtime (`cdn.tailwindcss.com`, `cdnjs.cloudflare.com` Font Awesome **6.6.0 AND 6.4.0**, `fonts.googleapis.com`, `cdn.jsdelivr.net` SortableJS + Chart.js). The app breaks offline. | `vocabulary/templates/base.html`, `templates/account/base.html`, `static/css/auth.css`, `blacklist_management.html`, `add_flashcard.html`, `enhanced_statistics.html` |
| **P2 — Hierarchy** | **Dashboard primary action is inverted**: "Add New Words" is the primary glowing gradient CTA, while "Study Cards" is secondary and links to `/decks/` instead of `/study/`. | `docs/design/audit/dashboard_1280_light.png` |
| **P2 — Chrome Noise** | **Navbar has 8 top-level links** + a **non-functional bell button** + hardcoded inline `#0f172a` styles. Toast notifications cover the top-right user menu. | `vocabulary/templates/partials/_navbar.html`, `state_study_mc_revealed_1280_light.png` |

---

## 2. Quantitative Slop Inventory

Measured across all files under `static/css/`, `static/js/`, `templates/`, `vocabulary/templates/`, and `dictation/templates/`.

| Category | Current Count | Target (New System) | Worst Offenders / File References |
|---|---:|---:|---|
| **CSS files / total size** | **35 files / 13,422 lines / 282.4 KB** | ≤ 20 small files / **≤ 90 KB** (≥ 65% smaller) | `pages/study/*` (11 files, 125 KB alone!), `pages/deck_detail/*` (31.5 KB), `pages/blacklist/*` (24.5 KB) |
| **Distinct color literals** | **499** (`169` hex + `327` rgb/rgba + `3` hsl; 1,456 uses) | **0** outside `tokens.css` (~18 semantic tokens) | `#6366f1`, `#667eea`, `#6a6cff`, `#764ba2`, `#7c3aed`, `#8b5cf6`, `#4f46e5`, `#3b82f6` — 8 competing blues/purples! |
| **Distinct `font-size` values** | **90** (mixing `rem`, `em`, `px`, `clamp`) | **6** (`12 / 14 / 16 / 20 / 28 / 40px`) | `0.68rem`, `0.72rem`, `0.74rem`, `0.78rem`, `0.82rem`, `0.84rem`, `0.88rem`, `0.92rem`, `0.95rem`... |
| **Distinct `font-family` / `font-weight`** | **9 families** / **9 weights** | **1 system stack** / **2 weights** (`400`, `600`) | `auth.css` imports Google Fonts `Outfit` + `Inter`; others mix `Segoe UI`, `Arial`, `monospace`, `inherit` |
| **Distinct `border-radius` values** | **49** (`4px` to `9999px` & asymmetric) | **2** (`6px`, `10px`) + `9999px` circle avatars only | `8px`, `10px`, `12px`, `14px`, `16px`, `18px`, `20px`, `22px`, `24px`, `25px`, `28px`, `50%` |
| **CSS `box-shadow` declarations** | **177** (`130` distinct, incl. colored glows) | **1** subtle shadow token (modals/menus only) | `deck_detail/01` (18), `blacklist/01` (15), `deck_list.css` (10), `study/07` (10), `study/09` (10) |
| **CSS `text-shadow` declarations** | **10** (`7` distinct) | **0** | `deck_detail`, `study`, `auth.css` |
| **CSS gradients** | **133** (`98` distinct linear/radial) | **0** | `blacklist/01` (24), `deck_detail/01` (17), `blacklist/02` (12), `study/10` (10), `auth.css` (8) |
| **`backdrop-filter` / blur** | **26** (`blur(1px)` to `blur(20px)`) + `blur(80px)` blobs | **0** | `auth.css`, `deck_detail`, `study/09-edit-modal.css`, `study.html` inline AI modal |
| **`@keyframes` / `animation`** | **21** keyframes / **35** animations | Spinner + ≤ 150ms transitions only | `float-shape`, `bounce`, `shimmer`, `heroPulse`, `pulse`, `statusPulse`, `waveBar` |
| **`!important` declarations** | **107** | **0** | Specificity wars between Tailwind CDN, `study_inline.css`, `study/06-responsive-and-overrides.css` |
| **Dark mode coverage** | **4 of 35 CSS files** (`11%`) | **100%** via `tokens.css` (`prefers-color-scheme`) | Dashboard, Add Flashcard, Deck Detail, Blacklist hardcoded dark; Favorites/Stats partially light-only |
| **Button class variants** | **78 distinct button classes** | **1 component** (`.btn` + 4 variants + `.icon-btn`) | `.action-btn`, `.start-button`, `.grade-btn`, `.btn-check`, `.save-edit-btn`, `.unfavorite-btn`, `.deck-tool-btn`... |
| **Icon sources** | **4 incompatible sources**: 84 FA in HTML + 43 FA in JS + 56 inline SVGs + 40+ raw Unicode emojis | **1 unified inline SVG set** (24×24, 1.75px stroke) | Font Awesome 6.6.0 (`base.html`) **and** 6.4.0 (`blacklist_management.html`), Heroicons SVGs (`dictation`), raw emojis (`dashboard`, `study`, `statistics`, `favorites`, `add_flashcard`) |
| **Inline `style=` attributes** | **92** across 17 templates | **0** (except dynamic progress bar `width`) | `study.html` (31 — entire AI Examples modal is inline-styled!), `deck_detail.html` (20), `_navbar.html` (7), `dictation/practice.html` (7) |
| **Tailwind utility usage** | **262 distinct classes** (2,586 usages) via **runtime CDN compiler** | **0** (remove Tailwind CDN completely) | Heavy in `_navbar.html`, `account/*`, `dictation/*`, `deck_detail.html` |
| **External runtime CDN URLs** | **6 origins** (Tailwind, FA 6.6, FA 6.4, Google Fonts, SortableJS, Chart.js) | **0** (YouTube iframe only on Dictation practice when user loads a video) | `base.html`, `account/base.html`, `auth.css`, `blacklist_management.html`, `add_flashcard.html`, `enhanced_statistics.html` |
| **Base templates** | **2 disconnected layouts** (`base.html` vs `account/base.html`) | **1 shared `base.html`** (minimal auth shell mode) | All 16 `templates/account/*` & `socialaccount/*` bypass `base.html` |

---

## 3. Core Flow Analysis (5 Essential Learner Tasks)

| # | Core Task | Current Path (Clicks / Steps / Est. Time) | Friction & Noise Identified | Target After Rebuild |
|---|---|---|---|---|
| **a** | **Start studying** (from Dashboard to first live card) | **5 clicks / ~12s**: Dashboard → "Study Cards" (lands on `/decks/`, wrong page!) → Navbar "Study" → "Select Decks" button (opens modal) → Select deck(s) → "Confirm" → "Start Study". | Dashboard CTA links to `/decks/`; Study page forces a 4-card setup wizard + deck modal every single session before showing a single card. | **1–2 clicks / < 2s**: Dashboard has 1 primary **"Study"** CTA that enters `/study/` ready to start immediately (or 1 click from Dashboard straight into due/all cards; mode/decks/CEFR filters live behind a quiet **"Options"** drawer). |
| **b** | **Finish one card** (recall → reveal/answer → grade → next) | **2–4 clicks + mouse travel / ~8–15s**: Read tiny low-contrast defs → click MC option or type + click Check → wait for toast + modal clutter → move mouse across card to click 1 of 4 emoji grade buttons (or wait 1.2s auto-skip). On wrong typing: read 4-box rainbow spelling panel + retype. | No keyboard shortcuts (`Space`/`Enter`, `1–4`, `R`, `Esc`). Unreadable VI definition in light mode. Giant 2-column rainbow spelling diff pushes the retype input off-center. Cluttered 6-icon strip on every card. | **0 mouse clicks / ≤ 1 keypress after reveal**: Type/select (`1–4` for MC) or `Space`/`Enter` to reveal → brief 2-line feedback (verdict + right answer + 1 example; letter diff collapsible) → press `1–4` (`Again/Hard/Good/Easy`) to advance instantly. `R` replays audio; `Esc` exits. |
| **c** | **Add a new word** (single word or batch) | **5–6 clicks + scrolling / ~25s**: Navbar "Add Word" → Select Deck dropdown → scroll past dark card → type Term → wait auto-lookup → scroll past 6 stacked fields + image box → scroll to dark bottom bar → "Save all Flashcards". | Hardcoded dark card on light page; `Auto-image` toggle + `VSTEP Suggest` + `Quick Add` + `Drag handle` + `AI Image` all compete visually; SortableJS CDN loaded just to drag cards. | **2–3 steps / ~8s**: Quick-add bar directly on Dashboard (word + deck → jump/save) AND clean single-column `/add/` form with deck selector, single primary "Save" button, collapsible "Bulk Add" tab, and simple ↑/↓ reorder (no SortableJS CDN). |
| **d** | **Review a deck** (scan words, fix a typo, play audio) | **1 click per card (carousel-only)**: `/decks/` → click deck → lands on a massive dark single-card carousel with stacked shadow layers. Finding the 15th word requires clicking `>` 14 times. | **No scannable list view** on Deck Detail! Every word is trapped behind a 1-at-a-time carousel. Top bar has 3 pill counters ("5 cards", "0 images", "5 missing") and 2 bulk fetch buttons dominating above the fold. | **Instant scan**: Clean scannable table/list of words in the deck (word, phonetic, CEFR badge, definition, audio play, quick edit/favorite/blacklist/delete) with an inline search filter + 1 primary **"Study this deck"** button at top right; bulk audio/image tools tucked into a quiet **"Tools ▾"** menu. |
| **e** | **See progress** (check streak, today's activity, weak areas) | **2 clicks + long scroll**: Navbar "Statistics" → scroll through 6 emoji KPI cards (5+1 orphan grid) → 5 full-size Chart.js graphs (one with a broken heading) → recent sessions list. | Loaded Chart.js CDN for 5 redundant charts (e.g., Daily Study Time + Daily Questions + Daily Accuracy + Weekly Consistency + Cards per Deck). Key daily signal (streak + today's count) isn't even on the Dashboard. | **0 clicks for daily pulse** (tiny streak + today count on Dashboard). `/statistics/` simplified to **4 calm KPIs + 2 clean inline-SVG charts** (Activity & Accuracy over selected period) + compact Recent Sessions table. Zero Chart.js CDN. |

---

## 4. Page-by-Page Verdict & Proposed Removals / Merges (Gate A Approval)

### Page Verdicts

| Page / Route | Verdict | Reasoning & Key Changes |
|---|---|---|
| **Base layout & Navbar** (`base.html`, `_navbar.html`) | **Rebuild / Simplify** | Reduce **8 top-level links → 5**: `Dashboard` (or brand), `Study`, `Decks`, `Add`, `Stats`, `More ▾` (`Favorites`, `Blacklist`, `Dictation`). Remove dead notification bell icon. Unify `account/base.html` to extend `base.html` with a minimal centered shell (no navbar links when logged out, or simple brand + theme-aware surface). |
| **Dashboard** (`/dashboard/`) | **Rebuild** | Strip welcome fluff, emoji stat boxes, and inverted CTAs. Above the fold: due/total summary + **ONE primary "Study" CTA** (linking directly to `/study/`) + tiny streak/today summary + quick-add word input. |
| **Study** (`/study/`) | **Rebuild (Top Priority)** | Distraction-free centered single column (`max-width: 640px`). Thin top bar: `Exit` (`Esc`), thin progress bar + `12 / 30`, and one `Options` button (opens drawer/modal for mode: Decks / Random / Review / Favorites, deck picker, CEFR filter, sound & auto-skip toggles). Full keyboard loop (`Space`/`Enter`, `1–4`, `R`, `Esc`), ARIA live feedback, brief expandable spelling diff, quiet `···` overflow for secondary card tools (favorite, blacklist, edit, voice record, AI examples). |
| **Add Flashcard** (`/add/`) | **Simplify** | Clean light/dark single-column card editor; collapsible Bulk Quick Add & VSTEP Suggest behind quiet secondary buttons; replace SortableJS CDN with zero-dependency move-up/down controls (or native drag) to eliminate external CDN. |
| **Deck List** (`/decks/`) | **Simplify** | Standard page header (`My Decks` + quiet `+ Add word` secondary link), compact search bar (clean inline results), uniform 2–3 column flat card grid with subtle delete icon (confirmable via shared modal). |
| **Deck Detail** (`/decks/<id>/`) | **Rebuild / Simplify** | Replace the dark 1-card carousel with a **scannable word list/table** (inline audio, CEFR tag, edit modal/inline edit, favorite, blacklist, delete, AI examples) + 1 primary **"Study deck"** button. Move "Fetch Missing Audio" & "Fetch Missing Images" into a quiet secondary menu. Remove the 3 redundant image-count pills. |
| **Statistics** (`/statistics/`) | **Simplify** | Trim 6 KPI cards → **4** (`Studied`, `Accuracy`, `Streak`, `Study time`); trim 5 Chart.js charts → **2 clean zero-dependency inline-SVG charts** (`Daily activity` + `Accuracy trend`) + compact **Recent Sessions** table. Drop Chart.js CDN. Fix invisible heading bug. |
| **Favorites** (`/favorites/`) | **Keep (under `More ▾`) & Simplify** | Remove the decorative `3 Favorite Words / 1 Pages` stat box. Show clean list/cards with word, phonetic, CEFR tag, definitions, audio, and a quiet ghost `Remove` button (not bright red primary buttons), plus 1 primary **"Study favorites"** link (`/study/?mode=favorites`). |
| **Blacklist** (`/blacklist/`) | **Keep (under `More ▾`) & Simplify** | **Fix EN i18n strings** in `core/i18n/messages.py`. Remove the 4 rainbow stat cards (`Total`, `Filtered`, `Selected`, `Page 1/1`), remove the redundant Grid/Table toggle (keep clean table only), remove "Go to page" numeric jumper. Keep search, CEFR filter, checkboxes, bulk remove with confirmation, and simple Prev/Next pagination. |
| **Dictation List & Practice** (`/dictation/`, `/dictation/<id>/`) | **Keep (under `More ▾`) & Align** | Restyle with shared design system tokens & components (already functionally clean); remove Tailwind classes & emojis so it matches every other page. |
| **Auth & Social Pages** (`templates/account/*`, `socialaccount/*`) | **Rebuild & Unify** | Remove `account/base.html`'s mesh gradient, 3 floating `blur(80px)` blobs, glassmorphism, and Google Fonts import. Extend `base.html` with a centered `400px` flat surface card using the exact same `.field` and `.btn` components. |
| **Error Pages (`404.html`, `500.html`)** | **Add** | Add plain, calm `templates/404.html` and `templates/500.html` extending `base.html` with a single link back to Dashboard. |

### Explicit Proposed Removals / Merges for Gate A Approval

1. **Remove non-functional navbar notification bell** (`_navbar.html` lines 74–76) — it has no click handler, no backend endpoint, and no notification center.
2. **Demote `Favorites`, `Blacklist`, and `Dictation` from top-level navbar into `More ▾` dropdown** — reduces navbar from 8 items to 5 (`Study`, `Decks`, `Add`, `Stats`, `More ▾`), while keeping all routes and mobile access intact.
3. **Remove redundant stat widgets & decorative chrome**:
   - Favorites' `Favorite Words / Pages` stat header.
   - Blacklist's 4 rainbow KPI cards (`Total / Filtered / Selected / Page 1/1`), Grid-vs-Table view toggle (keep clean table), and "Go to page" input.
   - Deck Detail's 3 image-count summary pills (`5 cards / 0 images / 5 missing`) and multi-layer stacked carousel card illusion (replace with scannable word list).
   - Study screen's always-visible giant 2-column spelling-diff dashboard (replace with concise inline diff + expandable details) and always-visible timer/correct-incorrect/toggle banner (collapse timer/toggles into `Options`; keep thin progress bar + `X / Y` only).
   - Statistics' 3 redundant charts (`Weekly Consistency`, `Cards per Deck`, separate `Study Time` vs `Questions` charts) → consolidate into 2 crisp zero-dependency SVG charts (`Daily Questions / Time` + `Daily Accuracy`) + Recent Sessions table.
4. **Remove ALL 6 external UI CDNs**:
   - **Tailwind CDN** (`cdn.tailwindcss.com`) → replace with our small modular semantic CSS (~60–80 KB total vs 282 KB + Tailwind runtime).
   - **Font Awesome 6.6.0 & 6.4.0** (`cdnjs.cloudflare.com`) → replace with 1 tiny inline SVG icon helper/partial.
   - **Google Fonts (`Outfit`, `Inter`)** (`auth.css`) → system font stack.
   - **Chart.js CDN** (`enhanced_statistics.html`) → lightweight zero-dependency inline SVG bar/line renderer in `static/js/pages/statistics.js`.
   - **SortableJS CDN** (`add_flashcard.html`) → lightweight ↑/↓ move buttons (or native HTML5 drag-and-drop) in `static/js/pages/add_flashcard/index.js`.
5. **Proposed small, separate backend tile (read-only context + query param support)**:
   - `feat: expose dashboard study-ready summary (due/total count, today count, streak, decks) and support ?mode=&deck= deep links on /study/` — strictly read-only view/service additions (zero model/algorithm/API breaking changes) so Dashboard can show "Study X cards", tiny today/streak summary, and quick-add deck picker, and Deck Detail / Favorites can launch directly into `/study/?deck=<id>` or `/study/?mode=favorites`.

---

## 5. Baseline Screenshot Archive

106+ full-page screenshots saved under `docs/design/audit/`:
- **Main pages (375 / 768 / 1280 × light / dark)**: `dashboard_*`, `deck_list_*`, `deck_detail_*`, `add_flashcard_*`, `study_setup_*`, `favorites_*`, `blacklist_*`, `statistics_*`, `dictation_list_*`, `dictation_practice_*`.
- **Auth pages (light / dark)**: `auth_login_*`, `auth_login_error_*`, `auth_signup_*`, `auth_password_reset_*`.
- **Interactive & modal states**: `state_mobile_nav_*`, `state_add_quickadd_*`, `state_deck_delete_modal_*`, `state_study_deck_modal_*`, `state_study_random_cefr_*`, `state_study_mc_front_*`, `state_study_mc_revealed_*`, `state_study_type_front_*`, `state_study_spelling_wrong_*`, `state_study_edit_modal_*`.
- **Empty states (1280 × light / dark)**: `empty_dashboard_*`, `empty_deck_list_*`, `empty_favorites_*`, `empty_blacklist_*`, `empty_statistics_*`.
