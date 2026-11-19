# Product Requirements Document (`docs/PRD.md`)

## 1. Executive Summary & Product Vision

**Vigilant Memory** is a personal, offline-first, cross-device EPUB Progressive Web Application (PWA) engineered to deliver the reliability and reading comfort of a dedicated e-reader (such as an Amazon Kindle or Kobo) inside a modern browser and installable desktop/mobile PWA—without proprietary ecosystem lock-in, mandatory cloud accounts, or telemetry bloat.

### 1.1 Core Value Proposition
1. **True Offline-First Sovereignty**: Works 100% offline from the very first launch in Local Guest Mode (`userId = 'local'`). Every imported book, reading position, highlight, note, bookmark, search index, vocabulary card, and analytics session lives locally in IndexedDB first.
2. **Seamless Cross-Device Continuity ("Whispersync for Personal EPUBs")**: When connected to a personal Supabase instance (Free Tier or self-hosted), the application synchronizes library metadata, compressed WebP cover thumbnails, reading positions, annotations, vocabulary cards, preferences, and reading sessions across laptop and mobile devices using a conflict-safe Transactional Outbox and Server-Monotonic Cursor protocol.
3. **Deterministic Custom EPUB Engine**: Built on a custom lightweight TypeScript EPUB 2 & 3 rendering engine using pre-sanitized canonical XHTML inside a sandboxed same-origin iframe (`sandbox="allow-same-origin"`), Dual-Anchor EPUB CFI + Character-Offset/TextQuote fallbacks, and non-mutating CSS Custom Highlight API rendering.
4. **Long-Term Data Portability**: Zero lock-in. Users can export annotations to Markdown/JSON, export vocabulary decks to Anki TSV/JSON, offload or re-download book binaries on demand, and export/restore complete portable `.json` or `.zip` library backups at any time.

---

## 2. Target User & Use Cases

- **Primary Persona**: An avid reader, researcher, and lifelong learner who reads DRM-free EPUB books across a laptop (at a desk) and a smartphone (commuting, traveling, or in bed on airplane mode).
- **Core User Journeys**:
  1. **Zero-Friction Local Reading**: Drag-and-drop an `.epub` file into the browser on a laptop, unpack and sanitize it in under 1.5 seconds, customize typography (`Literata`, Sepia theme, 2-column spread), and begin reading immediately without creating an account.
  2. **Laptop-to-Phone Handoff**: Sign in to Supabase Sync, open the PWA on a phone, see the full library grid with cover thumbnails immediately, tap the currently active book to download & unpack on demand, and see the non-destructive Whispersync banner offering a one-tap jump to the exact paragraph left off on the laptop.
  3. **Airplane-Mode Study & Annotation**: While flying offline, highlight passages in 5 semantic colors, attach Markdown study notes, look up unfamiliar words in the offline WordNet dictionary pack, save contextual vocabulary flashcards, and search full book text in under 30ms.
  4. **Reconnect & Convergence**: Exit airplane mode; all offline highlights, notes, vocabulary cards, and reading sessions synchronize automatically without clock-skew data loss or silent page-jump overwrites.

---

## 3. Product Scope & Explicit Non-Goals

### 3.1 In-Scope Format & Feature Boundaries (Reflowable EPUB 2 & 3)
- **Supported Formats**: Reflowable EPUB 2 (`2.0`, `2.0.1`) and EPUB 3 (`3.0`, `3.2`, `3.3`) archives conforming to OCF (Open Container Format), OPF metadata/manifest/spine, NCX (`toc.ncx`), and EPUB 3 Navigation Documents (`nav.xhtml`).
- **Font Obfuscation Support**: Standard IDPF (`http://www.idpf.org/2008/embedding`) and W3C (`http://www.w3.org/ns/epub#font-obfuscation`) XOR font de-obfuscation during import unpacking.

### 3.2 Explicit Non-Goals (Out of Scope)
1. **DRM-Protected EPUBs**: Archives containing `META-INF/encryption.xml` with Adobe ADEPT, Readium LCP, or Apple FairPlay DRM are explicitly rejected at import time with a clear user diagnostic modal.
2. **Fixed-Layout (`rendition:layout="pre-paginated"`) Comics/Magazines & PDF/MOBI/AZW3**: Fixed-layout EPUBs and non-EPUB formats are outside scope and rejected at import with a clear format boundary message (`ADR-002`).
3. **EPUB Scripting & Media Overlays (SMIL Audio)**: Embedded JavaScript inside EPUBs is strictly stripped and blocked by the iframe sandbox (`ADR-002`).
4. **Multi-Tenant Social/Public Sharing**: This is a personal single-user (or personal account) reading application; social feeds, public annotation sharing, and collaborative book clubs are excluded.

---

## 4. Functional Requirements

### 4.1 EPUB Import, Validation & Two-Tier Deduplication (`FR-IMP`)
- **FR-IMP-01 (Multi-File & Drag-and-Drop Import)**: Users can import one or multiple `.epub` files via drag-and-drop dropzone or native file picker (`accept=".epub,application/epub+zip"`).
- **FR-IMP-02 (Worker Validation & Security Checks)**: All ZIP parsing runs off the main thread in `epub-import.worker.ts` using `fflate`. The worker validates ZIP magic bytes (`50 4B 03 04`), enforces uncompressed size limits ($\le 250\text{MB}$ total, $\le 100$ compression ratio per entry, $\le 5,000$ entries), blocks path traversal (`..`), and checks `META-INF/container.xml` and `META-INF/encryption.xml`.
- **FR-IMP-03 (Content-Addressed Identity & Exact Deduplication)**: The worker computes the SHA-256 hash (`fileHash`) of the raw `.epub` binary and derives a deterministic UUID v5 `bookId` (`ADR-006`). If `bookId` already exists locally and `isDownloaded = true`, the app notifies the user (*"Book already in library"*) and offers to open it directly.
- **FR-IMP-04 (Fuzzy Metadata Edition Detection)**: If `fileHash` is new but an existing non-deleted book matches `opfIdentifier` (`dc:identifier`) or normalized `lower(trim(title)) + '|' + lower(trim(author))`, the UI presents a conflict modal:
  - **Option A — Replace Existing Edition**: Unpacks the new binary, re-anchors existing annotations to the new edition using `TextQuote` (`prefix + exact + suffix`) fuzzy matching, and archives the old binary.
  - **Option B — Import as Separate Edition**: Appends edition disambiguation metadata and imports as an independent book entry.
- **FR-IMP-05 (Import-Time Canonical Processing)**: In a single atomic pass, the import worker:
  1. Extracts OPF metadata (`title`, `author`, `language`, `publisher`, `description`, `publishedDate`, `opfIdentifier`, `series`, `seriesIndex`) and hierarchical Table of Contents (EPUB 3 `nav` with EPUB 2 `ncx` fallback).
  2. Extracts the cover image and generates a compressed WebP thumbnail (`max 400x600px`, quality `0.82`, $\le 40\text{KB}$) via `OffscreenCanvas` (with main-thread `<canvas>` fallback).
  3. Sanitizes every spine XHTML file using our strict `DOMPurify` profile, normalizes adjacent text nodes, and stores all unpacked entries in IndexedDB `book_resources`.
  4. Computes the **Character-Weighted Global Location Index** (1 Location = 1,500 visible characters) across all spine items (`ADR-005`).
  5. Extracts block-level plain-text search chunks and base canonical CFIs into `book_search_chunks` (`ADR-009`).

### 4.2 Personal Digital Library & Collection Management (`FR-LIB`)
- **FR-LIB-01 (Library Views & Filtering)**: Supports responsive Grid View (cover cards with progress bar, reading status badge, and download state icon) and compact List View.
- **FR-LIB-02 (Sorting & Filtering)**: Filter by Reading Status (`All`, `Reading`, `Unread`, `Completed`), Collection/Shelf, Download State (`Downloaded Offline`, `Cloud Only`), or Tag. Sort by `Last Read (Default)`, `Date Added`, `Title (A–Z)`, `Author (A–Z)`, or `Progress %`.
- **FR-LIB-03 (Collections / Shelves)**: Users can create, rename, reorder, and soft-delete custom Collections (e.g., *Philosophy*, *Sci-Fi*, *To Study*) and assign books to multiple collections (`book_collections`).
- **FR-LIB-04 (Non-Destructive Metadata & Cover Overrides)**: Users can edit a book's display `title`, `author`, `series`, `seriesIndex`, `readingStatus`, `tags`, and custom cover image (`metadataOverrides` JSON) without altering the underlying canonical `.epub` file or its `fileHash` (`ADR-012`).
- **FR-LIB-05 (On-Demand Cloud Download & Local Offload)**:
  - Books synced from another device default to `isDownloaded = false` (displaying cover, metadata, progress, and annotations). Tapping a cloud book streams and unpacks the `.epub` from Supabase Storage with a progress indicator.
  - For any synced book (`cloudSyncStatus = 'synced'`), users can click **"Offload Local Download"** to delete local `book_resources` and `book_search_chunks` while preserving all metadata, cover thumbnail, reading positions, and annotations (`ADR-007`).

### 4.3 Custom EPUB Reader & Typography Engine (`FR-RDR`)
- **FR-RDR-01 (Sandboxed Iframe Rendering)**: Active spine chapters render inside `<iframe sandbox="allow-same-origin">`, loading sub-resources via Service Worker virtual URLs (`/epub-res/{bookId}/{path}`) or the automatic in-memory `blob:` fallback (`ADR-002`, `ADR-003`).
- **FR-RDR-02 (Paginated & Scrolled Layout Modes)**:
  - **Paginated Mode**: Uses CSS Multi-Column layout (`column-width`, `column-gap`, `overflow: hidden`). Mobile viewports ($< 900\text{px}$) render 1 column; desktop viewports ($\ge 900\text{px}$) support user-selectable 1-column or 2-column spread.
  - **Scrolled Mode**: Continuous vertical scroll per chapter with explicit chapter-transition boundary headers/footers.
- **FR-RDR-03 (Device-Class Typography Profiles)**: Typography settings automatically partition into `mobile` ($< 768\text{px}$) and `desktop` ($\ge 768\text{px}$) profiles (`ADR-012`), each configuring:
  - Font Family: `Literata` (bundled serif), `Inter` (bundled sans), `Atkinson Hyperlegible` (bundled accessible sans), `JetBrains Mono` (bundled monospace), or `Publisher Default`.
  - Font Size: `12px` to `32px` (`1px` step).
  - Line Height: `1.2` to `2.2` (`0.05` step).
  - Paragraph Spacing: `0em` to `2.0em` (`0.1em` step).
  - Horizontal & Vertical Page Margins: `Compact`, `Standard`, `Wide`, `Custom`.
  - Text Alignment: `Publisher Default`, `Justified` (with `hyphens: auto`), or `Left-Aligned`.
  - **Force Theme & Typography Override Toggle**: When active (default), overrides hardcoded publisher `font-family`, `color`, `background-color`, and `line-height` while preserving semantic emphasis (`<em>`, `<strong>`, `<code>`, `<pre>`, `<sup>`, `<sub>`).
- **FR-RDR-04 (Synchronized Reading Themes)**: 4 built-in themes (`Light Paper`, `Warm Sepia`, `Dark Slate`, `OLED Pure Black`) that style both the application shell and injected iframe CSS variables simultaneously, plus automatic dark-mode image contrast dimming option.
- **FR-RDR-05 (Inline Footnote Popovers & Navigation Back-Stack)**:
  - Clicking an internal footnote/endnote link (`epub:type="noteref"`, `role="doc-noteref"`, or heuristic anchor match) opens a floating **Inline Footnote Popover** displaying the sanitized target note content without leaving the current page (`ADR-012`).
  - Clicking any cross-chapter link, TOC item, search result, annotation jump, or Whispersync banner pushes the previous `TextAnchor` onto a persistent in-memory **Navigation Back-Stack**, surfacing a floating *"Back to Location X"* pill in the reader footer.

### 4.4 Cross-Device Reading Position & Whispersync (`FR-SYN`)
- **FR-SYN-01 (Dual-Anchor Reading Position Tracking)**: On every page turn or debounced scroll settle (`500ms`), the engine computes the top-left visible character range in the active viewport, generates a canonical `TextAnchor` (`{ cfi, spineIndex, startCharOffset, endCharOffset, quote }`), calculates `globalLocation` and `progressPercentage`, and persists to IndexedDB `device_reading_states` + `books` + `sync_outbox`.
- **FR-SYN-02 (Non-Destructive Whispersync Conflict Prompt)**: When opening a book or receiving a background delta sync, if another device has recorded a reading state whose location differs by $> 1$ Global Location ($\ge 1,500$ chars) and has a newer HLC/timestamp than the local device's last sync acknowledgement for that device, the reader displays a non-intrusive **Whispersync Banner** at the top of the reader (`ADR-008`):
  - Shows remote device name, Global Location, percentage, chapter title, and relative timestamp.
  - Actions: **[Jump to Location]** (pushes current position to Back-Stack and navigates) or **[Stay Here]** (dismisses prompt and marks current position as active).

### 4.5 Bookmarks, Highlights & Annotations (`FR-ANN`)
- **FR-ANN-01 (One-Tap Page Bookmarks)**: Tapping the top-right ribbon icon toggles a bookmark anchored to the current viewport's top `TextAnchor`.
- **FR-ANN-02 (5-Color Non-Mutating Highlights & Notes)**: Selecting text inside the reader surfaces a floating selection toolbar with:
  - 5 highlight color swatches (`yellow`, `green`, `blue`, `pink`, `purple`)
  - **Add Note** (attaches a Markdown note to the highlight)
  - **Define Word** (triggers dictionary lookup if 1–3 words are selected)
  - **Copy Text** (copies selected text with optional citation footer)
- **FR-ANN-03 (Non-Mutating Highlight Painting)**: Highlights are painted via the CSS Custom Highlight API (`CSS.highlights`) and an interactive hit-test overlay without inserting `<mark>` tags into the iframe DOM (`ADR-004`).
- **FR-ANN-04 (Annotations Drawer & Export)**: The in-reader Annotations Drawer lists all Bookmarks, Highlights, and Notes grouped by chapter, filterable by color or text query, and supports exporting the book's annotations to **Markdown (`.md`)** or **JSON (`.json`)** (`ADR-012`).

### 4.6 Offline Full-Text Search (`FR-SRC`)
- **FR-SRC-01 (In-Book Instant Full-Text Search)**: Queries the active book's in-memory `MiniSearch` index inside `search.worker.ts` (`ADR-009`), returning chapter-grouped results with contextual snippets (`±60` chars around match), Global Location number, and one-click navigation that highlights the target range on the destination page.
- **FR-SRC-02 (Cross-Library Search)**: From the Library screen, users can search across both book metadata (`title`, `author`, `tags`, `series`) and the full text of all locally downloaded books (`book_search_chunks` stream scan in `search.worker.ts`).

### 4.7 Dictionary Lookup & Contextual Vocabulary Builder (`FR-DIC`)
- **FR-DIC-01 (Three-Tier Dictionary Lookup)**: Selecting a word in the reader opens the Dictionary Popover (`ADR-010`):
  1. Normalizes and lemmatizes the selected token (e.g., *"philosophies"* → *"philosophy"*, *"ran"* → *"run"*).
  2. Queries `dictionary_cache` and the local IndexedDB `dictionary_entries` store (populated by an optional one-click ~10–12MB WordNet 3.1 offline pack download in Settings or first-use prompt).
  3. When online, asynchronously enriches the entry via Free Dictionary API (`api.dictionaryapi.dev`) with phonetics and audio pronunciation, caching the enriched payload locally.
- **FR-DIC-02 (Contextual Vocabulary Cards & Flashcard Review)**:
  - Clicking **[+ Save to Vocabulary]** in the Dictionary Popover saves the word, lemma, selected definition, automatically extracted surrounding sentence from the chapter DOM (`contextSentence`), book reference, and `TextAnchor`.
  - The top-level **Vocabulary View** provides filtering by book or mastery stage (`learning`, `reviewing`, `mastered`), one-click jump back to the book passage, a **Cloze Flashcard Review Mode**, and **Anki TSV / JSON Export**.

### 4.8 Reading Analytics & Streaks (`FR-ANA`)
- **FR-ANA-01 (Heartbeat Session Tracking)**: Records active reading sessions via the Page-Turn Heartbeat State Machine (`ADR-011`) with a 120s per-page idle cap, immediate pause on tab hide/blur, $\ge 5\text{s}$ dwell requirement for crediting `charactersRead`, and $< 15\text{s}$ micro-session discard filter.
- **FR-ANA-02 (Analytics Dashboard & Streak Calendar)**: Displays current daily streak, longest streak, configurable daily reading goal (`5–120` minutes, default `10` minutes), daily/weekly/monthly reading time bar charts, average reading speed (WPM), and per-book completion velocity using deterministic `localDate` (`YYYY-MM-DD`) session bucketing.

### 4.9 Portable Backup, Restore & PWA Lifecycle (`FR-OPS`)
- **FR-OPS-01 (Installable Offline PWA & Safe Update Prompt)**: Installable on desktop (Chrome, Edge, Brave) and mobile (iOS Safari Add-to-Home-Screen, Android Chrome) with full offline app-shell precaching and a non-disruptive **"Update Available"** toast that never reloads mid-chapter (`ADR-014`).
- **FR-OPS-02 (Portable JSON & ZIP Disaster Recovery)**: Users can export and import a complete `.json` metadata/annotations/analytics snapshot or a full `.zip` archive including reconstructed `.epub` binaries at any time (`ADR-014`).

---

## 5. Non-Functional Requirements & Performance Budgets

| Metric / Budget | Target Specification | Verification Method |
| :--- | :--- | :--- |
| **Initial App Shell Bundle (Gzipped)** | $\le 180\text{KB}$ JS/CSS (excluding bundled WOFF2 fonts) | Vite production build budget check |
| **Offline Cold Boot to Interactive Library** | $\le 800\text{ms}$ on mid-tier mobile (Moto G / iPhone 13) | Playwright Lighthouse / trace assertion |
| **EPUB Import & Canonical Unpacking (5MB / 100k words)** | $\le 1,500\text{ms}$ in Web Worker (`Zero` main-thread frames $> 50\text{ms}$) | Vitest worker benchmark + Playwright performance timeline |
| **Book Open to First Rendered Page** | $\le 250\text{ms}$ ($O(1)$ IndexedDB chapter read) | Playwright E2E timing assertion |
| **Page Turn Latency (Paginated Mode)** | $\le 16\text{ms}$ (60fps CSS column translation) | Playwright frame timing check |
| **In-Book Full-Text Search Query (100k words)** | $\le 30\text{ms}$ worker response after index warm-up ($\le 40\text{ms}$ warm-up) | Vitest worker search benchmark |
| **XSS & Script Execution Isolation** | `0` script executions across OWASP & malicious EPUB corpus | Automated Playwright security test suite |
| **Offline Functionality Parity** | 100% of core reading, import, search, annotation, analytics, and offline dictionary features operate with network disabled | Playwright `context.setOffline(true)` E2E suite |
