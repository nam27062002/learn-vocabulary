# Design System Specification — `learn-vocabulary`

> **Status:** Draft for Gate A approval (Phase 0)  
> **Goal:** One simple, calm, fast, keyboard-first, 100% offline visual system used identically across every page.

---

## 1. Product & Visual Rules (Non-Negotiable)

- **Learning first**: Every element on the study screen must serve `see prompt → recall → reveal/answer → grade → next`. Secondary tools live behind one `Options` or `···` trigger.
- **One primary action per screen**: Exactly one `.btn--primary` per view. Secondary actions use `.btn--secondary` or `.btn--ghost`. Destructive actions use `.btn--danger` (outline/ghost by default, solid only inside a confirmation modal) and are always confirmable or undoable.
- **Strict bans**:
  - Zero CSS gradients (`linear-gradient`, `radial-gradient`, `conic-gradient`)
  - Zero `backdrop-filter` / glassmorphism / floating blurred shapes
  - Zero neon glows, `text-shadow`, or colored `box-shadow`
  - Zero Unicode emojis as UI icons (use the single inline SVG icon set or plain text)
  - Zero celebratory/bouncing/pulsing/shimmer animations
  - Zero external CDN links in templates or CSS (Tailwind CDN, Font Awesome, Google Fonts, Chart.js, SortableJS all removed)
  - Zero `<style>` blocks, zero inline `onclick`, zero inline `style=` (except dynamic `width` on progress bars)
  - Zero hardcoded color literals (`#...`, `rgb(...)`, `hsl(...)`) outside `static/css/tokens.css`

---

## 2. Design Tokens (`static/css/tokens.css`)

### 2.1 Color Palette & Verified WCAG 2.1 AA Contrast

**One calm accent (Blue)** + **4–5 neutral grays** + **3 muted semantic feedback colors** (used exclusively for feedback/validation/status, always paired with text or an icon). Theme follows OS preference via `@media (prefers-color-scheme: dark)`.

#### Light Theme (`:root`)

| Token | Hex | Role | Verified Contrast (WCAG AA ≥ 4.5:1 text / ≥ 3.0:1 UI) |
|---|---|---|---|
| `--color-bg` | `#F8F9FA` | Page canvas | Base |
| `--color-surface` | `#FFFFFF` | Cards, inputs, navbar, modals | 17.74:1 (`--color-text`) / 7.56:1 (`--color-text-muted`) |
| `--color-surface-subtle` | `#F1F3F5` | Table headers, secondary panels, hover rows | 16.0:1 (`--color-text`) |
| `--color-border` | `#D5D9E0` | Subtle 1px dividers & card borders | Hairline structural border |
| `--color-border-strong` | `#868E96` | Form input borders, checkboxes, controls | **3.32:1** on `#FFFFFF` (UI AA pass) |
| `--color-text` | `#111827` | Primary text, headings, card word | **16.83:1** on bg / **17.74:1** on surface (AAA) |
| `--color-text-muted` | `#4B5563` | Secondary text, labels, metadata, phonetics | **7.17:1** on bg / **7.56:1** on surface (AAA) |
| `--color-accent` | `#2563EB` | Links, active nav, focus ring, primary btn bg | **5.17:1** on `#FFFFFF` / **4.90:1** on `#F8F9FA` (AA) |
| `--color-accent-hover` | `#1D4ED8` | Primary button / link hover | **6.70:1** with `#FFFFFF` (AA+) |
| `--color-accent-fg` | `#FFFFFF` | Text on primary button | **5.17:1** on `#2563EB` (AA) |
| `--color-accent-soft` | `#EFF6FF` | Selected option / active nav tint | **4.75:1** (`#2563EB` on `#EFF6FF`, AA) |
| `--color-success` | `#15803D` | Correct answer text / icon | **5.02:1** on surface / **4.79:1** on soft (AA) |
| `--color-success-soft` | `#F0FDF4` | Correct feedback surface | Paired with `--color-success` |
| `--color-danger` | `#B91C1C` | Wrong answer, error text, destructive action | **6.47:1** on surface / **5.91:1** on soft / **6.47:1** w/ `#FFFFFF` (AA+) |
| `--color-danger-soft` | `#FEF2F2` | Error / wrong feedback surface | Paired with `--color-danger` |
| `--color-warning` | `#92400E` | Warning text / icon / Hard hint | **7.09:1** on surface / **6.85:1** on soft (AAA) |
| `--color-warning-soft` | `#FEFCE8` | Warning banner / toast surface | Paired with `--color-warning` |

#### Dark Theme (`@media (prefers-color-scheme: dark)`)

| Token | Hex | Role | Verified Contrast (WCAG AA ≥ 4.5:1 text / ≥ 3.0:1 UI) |
|---|---|---|---|
| `--color-bg` | `#0F1115` | Page canvas | Base |
| `--color-surface` | `#171A21` | Cards, inputs, navbar, modals | 15.82:1 (`--color-text`) / 6.86:1 (`--color-text-muted`) |
| `--color-surface-subtle` | `#1F242E` | Table headers, secondary panels, hover rows | 14.0:1 (`--color-text`) |
| `--color-border` | `#2E3440` | Subtle 1px dividers & card borders | Hairline structural border |
| `--color-border-strong` | `#6B7280` | Form input borders, checkboxes, controls | **3.60:1** on `#171A21` (UI AA pass) |
| `--color-text` | `#F3F4F6` | Primary text, headings, card word | **17.17:1** on bg / **15.82:1** on surface (AAA) |
| `--color-text-muted` | `#9CA3AF` | Secondary text, labels, metadata, phonetics | **7.44:1** on bg / **6.86:1** on surface (AA+) |
| `--color-accent` | `#60A5FA` | Links, active nav text, focus ring | **6.85:1** on surface / **7.43:1** on bg (AA+) |
| `--color-accent-bg` | `#2563EB` | Filled primary button background | **5.17:1** w/ `#FFFFFF` text; **3.24:1** vs `#171A21` (AA) |
| `--color-accent-hover` | `#1D4ED8` | Primary button hover | **6.70:1** w/ `#FFFFFF` (AA+) |
| `--color-accent-fg` | `#FFFFFF` | Text on filled primary button | **5.17:1** on `#2563EB` (AA) |
| `--color-accent-soft` | `#172554` | Selected option / active nav tint | **8.15:1** (`#93C5FD` / `#F3F4F6` text on soft, AAA) |
| `--color-success` | `#4ADE80` | Correct answer text / icon | **9.99:1** on surface / **8.55:1** on soft (AAA) |
| `--color-success-soft` | `#052E16` | Correct feedback surface | Paired with `--color-success` |
| `--color-danger` | `#F87171` | Wrong answer, error text | **6.29:1** on surface / **5.84:1** on soft (AA+) |
| `--color-danger-bg` | `#B91C1C` | Solid destructive confirm button bg | **6.47:1** w/ `#FFFFFF` (AA+) |
| `--color-danger-soft` | `#450A0A` | Error / wrong feedback surface | Paired with `--color-danger` |
| `--color-warning` | `#FBBF24` | Warning text / icon | **10.43:1** on surface / **8.73:1** on soft (AAA) |
| `--color-warning-soft` | `#422006` | Warning banner / toast surface | Paired with `--color-warning` |

### 2.2 Typography Scale (Max 6 Sizes, 2 Weights)

- **Font stack**: `--font-sans: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;`
- **Mono stack** (phonetics / keycaps only): `--font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;`
- **Weights**: `--weight-regular: 400;` and `--weight-semibold: 600;` (zero `300`, `500`, `700`, `800`, `900`).
- **Line heights**: `--leading-tight: 1.2;` (headings/word), `--leading-body: 1.5;` (all body/reading text).

| Token | Size | Line-height | Usage |
|---|---:|---:|---|
| `--text-xs` | `12px` (`0.75rem`) | `1.4` | Captions, table headers, badges, `<kbd>` key hints |
| `--text-sm` | `14px` (`0.875rem`) | `1.5` | Secondary text, labels, buttons, nav items, metadata |
| `--text-base` | `16px` (`1rem`) | `1.5` | Body text, form inputs, definitions, examples |
| `--text-lg` | `20px` (`1.25rem`) | `1.3` | Section headings (`h2`), card titles, modal titles |
| `--text-xl` | `28px` (`1.75rem`) | `1.2` | Page titles (`h1`), primary KPI numbers |
| `--text-display` | `40px` (`2.5rem`) | `1.15` | Study flashcard main word ONLY (`clamp(28px, 6vw, 40px)`) |

### 2.3 Spacing, Radius, Elevation, Motion, Z-Index, Breakpoints

- **Spacing (4px base — 7 tokens only)**:
  - `--space-1: 4px`, `--space-2: 8px`, `--space-3: 12px`, `--space-4: 16px`, `--space-6: 24px`, `--space-8: 32px`, `--space-12: 48px`
- **Border Radius (2 values only)**:
  - `--radius-sm: 6px` (buttons, inputs, badges, rows, tooltips, keycaps)
  - `--radius-lg: 10px` (cards, modals, flashcard surface, panels)
  - *(Exception: `50%` exclusively for circular user avatars)*
- **Shadow (1 elevation only)**:
  - `--shadow-overlay: 0 8px 24px rgba(15, 23, 42, 0.14);` (dark: `0 8px 24px rgba(0, 0, 0, 0.45)`) — used **ONLY** on modals, dropdown menus, and toasts. Cards, buttons, and inputs are **flat** with `1px solid var(--color-border)`.
- **Motion**:
  - `--duration-fast: 120ms;`, `--ease-standard: ease-out;` — opacity & subtle transform/color transitions only.
  - `@media (prefers-reduced-motion: reduce)` sets all transitions/animations to `0.01ms !important` (except subtle spinner rotation or static indicator).
- **Z-index**:
  - `--z-nav: 100`, `--z-dropdown: 200`, `--z-modal: 300`, `--z-toast: 400`.
- **Breakpoints** (mobile-first):
  - `640px` (`sm`), `768px` (`md`), `1024px` (`lg`). Layout verified from `360px` to `1920px`.

---

## 3. CSS & Asset Architecture (Offline-First)

- **Decision on Tailwind & CDNs**: **REMOVE Tailwind CDN, Font Awesome CDN (both versions), Google Fonts, Chart.js CDN, and SortableJS CDN.** Replace with flat, modular BEM-lite CSS under `static/css/` (~60–80 KB total vs 282.4 KB currently, **> 70% reduction**) and zero runtime external network requests.
- **Directory Layout** (aligned with `CONTRIBUTING_ARCH.md`, every file ≤ 400 lines, well under the 800-line cap):
  ```
  static/css/
    tokens.css              # Palette (light + dark), type, space, radius, shadow, z-index
    main.css                # Entry point importing base/* and components/*
    base/
      reset.css             # Minimal box-sizing, margins, reduced-motion, focus-visible ring
      typography.css        # Headings, links, prose, kbd, sr-only
      layout.css            # .container, .container--narrow (640px), .stack, .cluster, .grid
    components/
      nav.css               # Top navbar, More dropdown, account menu, mobile drawer
      button.css            # .btn (--primary, --secondary, --ghost, --danger, --sm, --lg), .icon-btn
      form.css              # .field, .input, .select, .textarea, .checkbox, .toggle, .segmented
      surface.css           # .card, .list, .list-row, .table, .page-header, .stat
      feedback.css          # .badge, .progress, .toast, .empty-state, .skeleton, .alert
      modal.css             # .modal, .modal__backdrop, .modal__panel, .modal__header/body/footer
      tabs.css              # .tabs, .tab
    pages/
      study.css             # Study focus layout, flashcard surface, answer options, grade bar
      dashboard.css         # Minimal dashboard layout overrides only
      add_flashcard.css     # Card editor row grid + image upload dropzone
      decks.css             # Deck grid + deck detail word list
      statistics.css        # SVG chart container + session table tweaks
      dictation.css         # 2-column dictation player + segment list + diff tokens
      auth.css              # Centered 400px auth container only (no blobs/gradients!)
      styleguide.css        # Dev-only styleguide swatch/preview helpers
  ```
- **Icon System**: One minimal inline SVG partial/helper (`vocabulary/templates/partials/_icon.html` + small `static/js/core/icons.js` map of ~24 clean stroke icons, 18×18 / 20×20, `stroke="currentColor"`, `stroke-width="1.75"`, `aria-hidden="true"`). Every icon-only button requires `aria-label` + `title` and `min-width: 44px; min-height: 44px` on touch viewports.

---

## 4. Component Catalog

All components share identical height (`40px` standard, `44px` touch min on mobile), padding, radius (`6px` controls / `10px` containers), `1px` borders, and focus ring (`outline: 2px solid var(--color-accent); outline-offset: 2px`).

| Component | Classes | States & Rules |
|---|---|---|
| **Button** | `.btn`, `.btn--primary`, `.btn--secondary`, `.btn--ghost`, `.btn--danger`, `.btn--sm`, `.btn--block` | Default, hover, active, `:focus-visible`, disabled (`opacity: 0.45`), loading (`aria-busy`). Max 1 `.btn--primary` per screen. |
| **Icon Button** | `.icon-btn`, `.icon-btn--active`, `.icon-btn--danger` | Square `36px` desktop / `44px` mobile, transparent default, `--color-surface-subtle` hover, mandatory `aria-label` + `title`. |
| **Form Field** | `.field`, `.field__label`, `.field__help`, `.field__error`, `.input`, `.select`, `.textarea` | Left-aligned label above input, `1px solid var(--color-border-strong)`, focus border `--color-accent`, error state uses `--color-danger` border + icon + message text. |
| **Checkbox / Toggle / Segmented** | `.check-row`, `.toggle`, `.segmented`, `.segmented__item` | Plain native-backed controls; segmented control replaces oversized radio cards for mode/period switches. |
| **Card / Surface** | `.card`, `.card--interactive`, `.card--subtle` | Flat `--color-surface`, `1px solid var(--color-border)`, `--radius-lg` (`10px`), padding `16px`–`24px`. Interactive cards change border to `--color-border-strong` on hover (no floating lift/glow). |
| **List Row & Table** | `.list`, `.list-row`, `.table-wrap`, `.table` | Scannable horizontal rows with hairline `1px` bottom borders; sticky/compact headers (`12px` `--color-text-muted`, sentence case — no uppercase-everywhere shouting). |
| **Tabs** | `.tabs`, `.tab`, `.tab--active` | Simple underline indicator (`2px solid var(--color-accent)`), keyboard roving/focusable. |
| **Badge / Tag (CEFR)** | `.badge`, `.badge--cefr`, `.badge--success`, `.badge--danger`, `.badge--warning` | Neutral muted tag (`--color-surface-subtle` + `1px solid var(--color-border)` + `--color-text-muted`) for CEFR A1–C2 & POS — **no rainbow neon pills**; semantic soft fills used only for feedback/status. |
| **Progress Bar** | `.progress`, `.progress__fill` | Thin `4px` flat track (`--color-border`), solid `--color-accent` fill (`width` set dynamically via inline style), paired with plain numeric counter (`12 / 30`). |
| **Stat** | `.stat`, `.stat__value`, `.stat__label` | Plain typography (`28px` semibold value + `14px` muted label) inside a flat surface or inline strip — no emoji icons, no colored top borders. |
| **Modal / Dialog** | `.modal`, `.modal__panel`, `.modal__header`, `.modal__body`, `.modal__footer` | Shared partial `_modal.html`, `role="dialog" aria-modal="true"`, `Esc` closes, backdrop `rgba(0,0,0,0.45)` (no blur), `--shadow-overlay`. |
| **Toast** | `.toast-stack`, `.toast`, `.toast--success/danger/warning/info` | Bottom-right (desktop) / bottom-center (mobile) so it **never covers the navbar**. `role="status"` / `aria-live="polite"`, icon + short text + dismiss button, auto-dismiss `3.5s`. |
| **Empty State** | `.empty-state` | Shared partial `_empty_state.html`: muted icon, 1 short heading, 1 sentence explanation, 1 primary or secondary CTA. |
| **Skeleton / Loading** | `.skeleton`, `.spinner` | Neutral flat pulse-free or subtle opacity shimmer (honors `prefers-reduced-motion`), small `18px` inline spinner inside buttons/loading states. |
| **Navigation** | `.nav`, `.nav__brand`, `.nav__links`, `.nav__dropdown`, `.nav__mobile` | Single flat `56px` bar (`--color-surface` + `1px` bottom border). Max **5 primary items**: `Study`, `Decks`, `Add`, `Stats`, `More ▾` (`Favorites`, `Blacklist`, `Dictation`). Right side: language (`EN/VI`) + account menu (initials fallback if no avatar image). |
| **Page Header** | `.page-header`, `.page-header__title`, `.page-header__actions` | Shared partial `_page_header.html`: left-aligned `h1` (`28px`) + optional 1-line subtitle + right-aligned single primary action (or filter). |
| **Flashcard Surface** | `.study-shell`, `.study-card`, `.study-word`, `.study-options`, `.grade-bar` | Centered single column (`max-width: 640px`), generous whitespace (`32px` padding), `40px` word, left-aligned definitions/examples, plain 4-button grade row with `<kbd>1</kbd>`–`<kbd>4</kbd>` hints. |

---

## 5. Layout, Copy & Accessibility Guidelines

- **Standard page anatomy**: `Navbar (56px)` → `Page Header (title + optional primary CTA)` → `Main Content (max-width: 1040px, or 640px for Study/Auth/Forms)`.
- **Copy rules**: Plain, verb-first, short. Examples: `"Study 18 cards"`, `"Add word"`, `"Show answer"`, `"Next"`, `"Options"`, `"Remove"`. No `"Welcome to LearnEnglish — Your personal vocabulary learning platform!"` marketing banners on logged-in screens.
- **i18n**: Every new/changed string added to both EN and VI catalogs in `core/i18n/messages.py` (and fix the misplaced Vietnamese strings in `EN_MESSAGES`). Never use `{% trans %}`.
- **Accessibility**:
  - `lang` attribute reflects active EN/VI language; single `<h1>` per page; logical `h1 → h2 → h3`.
  - Visible `2px` `--color-accent` focus outline on every interactive element (`:focus-visible`).
  - `aria-live="polite"` region on Study card for immediate correct/wrong feedback announcements.
  - All inputs have explicit `<label for="...">`; icon-only buttons have `aria-label` + `title`; touch targets ≥ `44×44px` on mobile.
  - Respect `prefers-reduced-motion: reduce`.

### Do / Don't Examples

| Do | Don't |
|---|---|
| Use `var(--color-surface)` and `1px solid var(--color-border)` for every card. | Hardcode dark `#232345` cards on a light page or add `linear-gradient(...)`. |
| Put 1 `.btn--primary` on the screen ("Study") and make secondary actions `.btn--secondary`/`.btn--ghost`. | Style "Add New Words", "Search", "Select All", and "Remove" all as bright competing primary buttons. |
| Use plain text + `<kbd>1</kbd>`–`<kbd>4</kbd>` on the 4 self-grade buttons (`Again`, `Hard`, `Good`, `Easy`). | Put `😰 😅 😊 😎` emojis on 4 saturated red/orange/green/blue blocks. |
| Show brief feedback (`Incorrect · pragmatic` + 1 example) with an expandable `Spelling diff` toggle. | Flood half the viewport with a 4-box rainbow spelling analytics dashboard. |

---

## 6. Low-Fidelity Wireframes

### 6.1 Navigation (Desktop 1280px & Mobile 375px)

```text
DESKTOP (1280px) — 56px height, flat surface, 1px bottom border
+---------------------------------------------------------------------------------+
| [Book] LearnVocab   Study  Decks  Add  Stats  More v        [EN/VI]  [JD v]    |
+---------------------------------------------------------------------------------+
                                               |
                                               +-> Favorites (3)
                                               |   Blacklist (2)
                                               |   Dictation

MOBILE (375px) — 56px bar + clean slide-down menu
+-------------------------------------------+
| [Book] LearnVocab          [EN] [Menu =]  |
+-------------------------------------------+
When expanded:
+-------------------------------------------+
|  Study                                    |
|  Decks                                    |
|  Add word                                 |
|  Stats                                    |
|  --- More ---                             |
|  Favorites (3)                            |
|  Blacklist (2)                            |
|  Dictation                                |
|  --- Account (audit@example.com) ---      |
|  Change avatar   |   Log out              |
+-------------------------------------------+
```

### 6.2 Dashboard (`max-width: 720px` centered)

```text
+-------------------------------------------------------------------+
|                                                                   |
|   24 cards ready to study                                         |
|   5-day streak  ·  12 reviewed today  ·  84 total                 |
|                                                                   |
|   [             Study now (primary)             ]                 |
|                                                                   |
|   ─────────────────────────────────────────────────────────────   |
|                                                                   |
|   Quick add a word                                                |
|   +-----------------------------------+  +-----------------+      |
|   | Enter English word...             |  | Deck v  |  Add  |      |
|   +-----------------------------------+  +-----------------+      |
|                                                                   |
+-------------------------------------------------------------------+
Nothing else above the fold. Clean, instant entry into studying or adding.
```

### 6.3 Study Screen — Distraction-Free (`max-width: 640px` centered)

#### Top Bar (shared across all study modes — 1 compact 44px row + 4px progress bar)
```text
+-------------------------------------------------------------------+
|  <- Exit (Esc)                12 / 30               [Options ...] |
|  ═══════════════════════════────────────────────────────────────  |
+-------------------------------------------------------------------+
```

#### Mode A: Multiple Choice (Front)
```text
+-------------------------------------------------------------------+
|  adjective  ·  B2                                      [ ... ]    |
|                                                                   |
|  Logical and consistent; easy to understand.                      |
|  Mạch lạc, chặt chẽ.                                              |
|                                                                   |
|  +---------------------------+  +---------------------------+     |
|  | [1] mitigate              |  | [2] ubiquitous            |     |
|  +---------------------------+  +---------------------------+     |
|  +---------------------------+  +---------------------------+     |
|  | [3] coherent              |  | [4] pragmatic             |     |
|  +---------------------------+  +---------------------------+     |
+-------------------------------------------------------------------+
Keyboard: 1-4 selects option | Esc exits
```

#### Mode B: Type / Listening Dictation (Front)
```text
+-------------------------------------------------------------------+
|  adjective  ·  C1                                      [ ... ]    |
|                                                                   |
|  [Type mode: English + Vietnamese definition]                     |
|  [Listening mode:  ( > Play audio [R] )   "Listen and type"]      |
|                                                                   |
|  +-------------------------------------------+  +-------------+   |
|  | Type the English word...                  |  | Check (↵)   |   |
|  +-------------------------------------------+  +-------------+   |
+-------------------------------------------------------------------+
Keyboard: Enter checks | R replays audio | Esc exits
```

#### Revealed / Feedback State (All Modes)
```text
+-------------------------------------------------------------------+
|  [x] Incorrect · Correct answer: pragmatic             [ ... ]    |
|  (ARIA live region; muted danger/success tint strip, 1 line)      |
|                                                                   |
|  pragmatic   (adj)   [B2]                      [Audio (R)]        |
|  /præɡˈmæt.ɪk/                                                    |
|                                                                   |
|  Dealing with things sensibly and realistically.                  |
|  Thực tế, thực dụng.                                              |
|                                                                   |
|  "We need a pragmatic approach to solving the budget issue." [>]  |
|                                                                   |
|  > Spelling diff (you typed "resiliant")     [collapsible]        |
|                                                                   |
|  [If wrong in Type/Dictation: concise retype input + Check (↵)]   |
|                                                                   |
|  ───────────────────────────────────────────────────────────────  |
|  How well did you recall it?                                      |
|  +-----------+  +-----------+  +-----------+  +-----------+       |
|  | [1] Again |  | [2] Hard  |  | [3] Good  |  | [4] Easy  |       |
|  +-----------+  +-----------+  +-----------+  +-----------+       |
+-------------------------------------------------------------------+
[ ... ] card overflow menu: Favorite, Blacklist, Edit card, Record voice, Context examples.
Keyboard: 1-4 grades & advances | Space/Enter = Good (when revealed) | R = audio | Esc = exit
```

#### Study Options Modal / Drawer (hidden behind `[Options]`)
```text
+---------------------------------------------------+
|  Study Options                                [x] |
|---------------------------------------------------|
|  Mode:  [ Decks | Random | Review (2) | Fav (3) ] |
|                                                   |
|  [If Decks]: Search decks...                      |
|    [x] Academic Core B2 (5)                       |
|    [ ] Daily Phrasal Verbs (2)                    |
|    [ ] IELTS Writing C1 (1)                       |
|                                                   |
|  [If Random]: Word count [ 10 ]  CEFR: [Any|Pick] |
|                                                   |
|  Session settings:                                |
|    [x] Sound effects                              |
|    [ ] Auto-advance on correct answer             |
|                                                   |
|                        [Cancel]  [Apply & Study]  |
+---------------------------------------------------+
```

### 6.4 Add Flashcard (`max-width: 720px`)

```text
+-------------------------------------------------------------------+
|  Add word                                 Deck: [Academic B2 v]   |
|                                           [Bulk add] [Suggest]    |
+-------------------------------------------------------------------+
|  [Collapsible Bulk Add drawer when clicked]                       |
+-------------------------------------------------------------------+
|  Card 1                                     [↑] [↓] [Remove]      |
|  Word *                          Phonetic                         |
|  [ resilient                 ]   [ /rɪˈzɪl.jənt/         ]        |
|  Part of speech: adjective  ·  B2  ·  [Play audio]                |
|                                                                   |
|  English definition *                                             |
|  [ Able to recover quickly from difficult conditions.          ]  |
|  Vietnamese meaning *                                             |
|  [ Kiên cường, có khả năng phục hồi nhanh.                     ]  |
|  Example sentence (optional)                                      |
|  [ She is a resilient person...                                ]  |
|  Image (optional):  [Upload image]  [Generate image]  [Auto: off] |
+-------------------------------------------------------------------+
|  [+ Add another card]                      [ Save 1 card (pri) ]  |
+-------------------------------------------------------------------+
```

### 6.5 Deck Detail (`max-width: 1040px`)

```text
+-------------------------------------------------------------------+
|  <- Decks                                                         |
|  Academic Core B2  [Edit name]     [Tools v]  [Study deck (pri)]  |
|  5 cards                                                          |
+-------------------------------------------------------------------+
|  [ Search words in this deck...                              ]    |
+-------------------------------------------------------------------+
|  Word               Definition                     Level  Actions |
|  ---------------------------------------------------------------- |
|  resilient  [>]     Able to recover quickly...       B2   [*] [.] |
|  /rɪˈzɪl.jənt/      Kiên cường, có khả năng...                    |
|  ---------------------------------------------------------------- |
|  pragmatic  [>]     Dealing with things sensibly...  C1   [*] [.] |
|  /præɡˈmæt.ɪk/      Thực tế, thực dụng.                           |
+-------------------------------------------------------------------+
[Tools v]: Fetch missing audio, Fetch missing images, Prev/Next deck.
[.] row overflow: Edit, Pronunciations, Context examples, Blacklist, Delete.
```

---

## 7. How to Add a Page or Component (Rules for Future Contributors & AI Agents)

1. **Always extend `base.html`** (or `account/base.html` for auth screens, which itself extends `base.html`). Never add external CDN `<script>` or `<link>` tags (no Tailwind, Font Awesome, Google Fonts, Chart.js, SortableJS).
2. **Never write raw colors or arbitrary styling**:
   - Use CSS custom properties from `static/css/tokens.css` only (`--color-*`, `--space-*`, `--text-*`, `--radius-*`, `--shadow-overlay`).
   - Zero CSS gradients, zero `backdrop-filter`, zero `text-shadow`, zero colored `box-shadow`, zero `!important` overrides.
3. **Reuse shared components & partials**:
   - Buttons: `.btn` + `--primary` (max **1** per screen), `--secondary`, `--ghost`, `--danger`, `--danger-solid`, `--sm`, `--lg`, `--block`; icon-only controls use `.icon-btn` with mandatory `aria-label` and `title`.
   - Icons: use `{% include "partials/_icon.html" with name="..." size=16 %}` in templates or `iconSvg('...')` from `static/js/core/icons.js` in JS. Never use Unicode emojis as UI icons.
   - Structure: use `partials/_page_header.html`, `partials/_empty_state.html`, `.card`, `.list` / `.list-row`, `.table-wrap` / `.table`, `.modal`, and `window.Notify` toasts/dialogs.
4. **Page CSS is layout-only**: put minimal layout overrides in `static/css/pages/<page>.css` (≤ 800 lines). Never redefine colors, fonts, or button styles inside a page stylesheet.
5. **Verify before finishing**:
   - Preview components against `/dev/styleguide/` (`DEBUG=True`) in both light and dark themes.
   - Run `.\scripts\ui_audit.ps1` (must report `0 violations`) and `& .\.venv\Scripts\python.exe manage.py test` (all green).

