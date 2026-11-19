# Architectural Decision Records (`docs/DECISIONS.md`)

This document records the 14 foundational Architectural Decision Records (ADRs) established during the architectural interrogation for **Vigilant Memory**, an offline-first, cross-device EPUB Progressive Web Application (PWA). Every decision in this document is binding across all system specifications (`PRD.md`, `ARCHITECTURE.md`, `DATABASE.md`, `SYNC_PROTOCOL.md`, `SECURITY.md`, `UX_SPEC.md`, `TESTING.md`, `ROADMAP.md`, and `IMPLEMENTATION.md`).

---

## ADR Summary Index

| ADR ID | Title | Primary Domains | Status |
| :--- | :--- | :--- | :--- |
| **ADR-001** | Custom Lightweight EPUB Rendering Engine | 3 (Rendering Engine) | Accepted |
| **ADR-002** | Sandboxed Same-Origin Iframe Isolation & Reflowable EPUB 2/3 Scope | 3, 10 (Rendering & Security) | Accepted |
| **ADR-003** | Pre-Unpacked IndexedDB Resource Store (`fflate` + SW Virtual URLs) | 3, 5, 17 (Storage & Performance) | Accepted |
| **ADR-004** | Import-Time Canonical Sanitization, Dual-Anchor CFI & Non-Mutating Highlights | 9, 10, 11, 12 (Anchoring & Highlights) | Accepted |
| **ADR-005** | Paginated & Scrolled Modes with Character-Weighted Global Location Index | 2, 3, 9 (Pagination & Locations) | Accepted |
| **ADR-006** | Deterministic Content-Addressed Book Identity & Two-Tier Deduplication | 1, 5, 8 (Identity & Deduplication) | Accepted |
| **ADR-007** | On-Demand Binary Sync, Ephemeral Upload Queue & Cover Thumbnails | 5, 6, 17, 18 (Cloud Storage & Quota) | Accepted |
| **ADR-008** | Transactional Outbox + Server-Monotonic Cursor Sync & Interactive Whispersync | 7, 8, 9 (Sync & Conflict Resolution) | Accepted |
| **ADR-009** | Pre-Extracted Block Text Store (`book_search_chunks`) + On-Demand Worker Search | 11, 17 (Search & Indexing) | Accepted |
| **ADR-010** | Hybrid Offline Dictionary Pack + Online Enrichment + Contextual Vocabulary Deck | 14 (Dictionary & Vocabulary) | Accepted |
| **ADR-011** | Page-Turn Heartbeat, Idle/Skim Guards & Captured Local-Date Streak Engine | 13 (Reading Analytics & Streaks) | Accepted |
| **ADR-012** | Full Reader UX Suite, Device-Class Typography Profiles & Inline Footnote Popovers | 1, 2, 12 (UX, Typography & Notes) | Accepted |
| **ADR-013** | Local-First Guest Mode + Cloud Upgrade Merge & Strict Dexie/Zustand State Boundary | 4, 15 (Frontend State & Auth) | Accepted |
| **ADR-014** | Workbox `injectManifest` Service Worker, Portable Disaster Recovery & 6-Milestone Roadmap | 16, 18, 19, 20 (PWA, Ops & Testing) | Accepted |

---

## ADR-001: Custom Lightweight EPUB Rendering Engine

- **Status**: Accepted
- **Domains**: 3 (EPUB Rendering Engine Selection and Limitations)
- **Context**: The original proposal listed `epub.js` as the rendering engine. However, `epub.js` has been largely unmaintained since 2020, suffers from severe TypeScript definition gaps, leaks memory across chapter unload lifecycles, relies on brittle DOM mutations for highlights that shift text node counts, and frequently miscalculates CSS multi-column widths on mobile Safari and fractional-DPI screens.
- **Alternatives Considered**:
  1. **`epub.js`**: Familiar API, but unmaintained, buggy CFI generator when highlights exist, and difficult to customize for modern CSS Custom Highlight API or Service Worker asset streaming.
  2. **`foliate-js`**: Modern ES module engine, but introduces an opinionated Web Component lifecycle and shadow DOM hierarchy that complicates direct integration with our custom Dual-Anchor CFI + `book_search_chunks` pipeline.
  3. **Custom Lightweight TypeScript EPUB Engine**: Built in-house using `fflate` (Web Worker ZIP unpacking), browser-native `DOMParser` (`application/xhtml+xml` with `text/html` fallback), CSS Multi-Column / Scrolled layout controllers, and a deterministic EPUB CFI parser/generator.
- **Decision**: Build a custom lightweight EPUB rendering engine in TypeScript (`src/engine/`).
- **Consequences**:
  - Zero black-box third-party rendering bugs; full ownership of pagination geometry, CFI generation/resolution, highlight painting, and footnote interception.
  - Requires disciplined unit and golden-corpus testing of OPF 2.0/3.0 parsing, NCX/EPUB3 Nav parsing, relative path resolution, and CFI grammar edge cases.

---

## ADR-002: Sandboxed Same-Origin Iframe Isolation & Reflowable EPUB 2/3 Scope

- **Status**: Accepted
- **Domains**: 3 (Rendering Engine), 10 (EPUB Parsing, Validation and Rendering Security)
- **Context**: An EPUB archive is an untrusted ZIP bundle of XHTML, SVG, and CSS files from arbitrary sources. Rendering raw book markup directly inside the main application document or unsandboxed containers risks Stored XSS, CSS leakage, and layout breakage. Additionally, EPUB 3 Fixed-Layout (`rendition:layout="pre-paginated"`) books require a completely different coordinate/zoom canvas engine than reflowable text books.
- **Alternatives Considered**:
  1. **Shadow DOM injection**: Avoids iframe overhead, but cannot enforce a browser-level Content Security Policy or `sandbox` script-execution barrier if a zero-day bypass occurs in HTML sanitization, and breaks `@page` / `vw` / `vh` viewport units in publisher stylesheets.
  2. **Cross-origin / opaque sandboxed iframe (`sandbox=""` without `allow-same-origin`)**: Strong isolation, but blocks synchronous parent access to `iframe.contentDocument`, forcing all Selection, Range, CFI, and `getClientRects()` operations through asynchronous `postMessage` serialization—introducing unacceptable latency on text selection and pagination.
  3. **Sandboxed same-origin iframe (`sandbox="allow-same-origin"`) + Import-Time `DOMPurify` XHTML sanitization + Reflowable EPUB 2 & 3 scope**: Combines hardware-enforced script prohibition (`allow-scripts` is omitted) with synchronous DOM access from the parent React controller.
- **Decision**:
  - Render book chapters inside an `<iframe sandbox="allow-same-origin">` (explicitly omitting `allow-scripts`, `allow-forms`, `allow-popups`, and `allow-top-navigation`).
  - Sanitize all XHTML and SVG entries via a strict `DOMPurify` profile before rendering.
  - Scope support strictly to **Reflowable EPUB 2 and EPUB 3** (`rendition:layout="reflowable"`). Detect and explicitly reject DRM-encumbered EPUBs (`META-INF/encryption.xml`, excluding standard IDPF/W3C font obfuscation) and Fixed-Layout (`pre-paginated`) EPUBs at import time with actionable user diagnostics.
- **Consequences**:
  - Complete defense-in-depth against XSS inside untrusted EPUBs while preserving synchronous Range/Selection API access.

---

## ADR-003: Pre-Unpacked IndexedDB Resource Store (`fflate` + Service Worker Virtual URLs)

- **Status**: Accepted
- **Domains**: 3 (Rendering Engine), 5 (Local Database Architecture), 17 (Performance and Storage Optimization)
- **Context**: Storing only a monolithic `.epub` Blob in IndexedDB requires reading and decompressing the ZIP archive in memory every time a book is opened, and forces the engine to rewrite every relative image, font, and stylesheet reference (`../Images/fig1.jpg`, `url('../Fonts/serif.ttf')`) into ephemeral `blob:` URLs that must be manually tracked and revoked.
- **Decision**:
  - Unpack the `.epub` archive once during import (or cloud download) inside a dedicated Web Worker (`epub-import.worker.ts`) using `fflate`.
  - Normalize all internal ZIP entry paths (resolving POSIX relative segments and rejecting path-traversal `..` escapes) and store each entry in an IndexedDB `book_resources` table keyed by `[bookId+path]`.
  - Intercept requests matching `/epub-res/{bookId}/{path}` in our custom Workbox Service Worker (`src/sw.ts`) and stream the stored `Blob`/`Uint8Array` directly from IndexedDB `book_resources` with strict MIME headers and `Content-Security-Policy: default-src 'self' blob: data:; script-src 'none';`.
  - Maintain a transparent in-memory `blob:` URL rewriter fallback when the Service Worker is not yet controlling the page (e.g., hard-refresh `Shift+F5` or Playwright test contexts without SW).
- **Consequences**:
  - Opening a book is $O(1)$—fetching only the active spine item and TOC metadata from IndexedDB without decompressing the entire archive.
  - Native browser relative URL resolution works seamlessly for CSS `@font-face`, `<svg><image xlink:href>`, and `<img>` tags inside `/epub-res/{bookId}/...`.

---

## ADR-004: Import-Time Canonical Sanitization, Dual-Anchor CFI & Non-Mutating Highlights

- **Status**: Accepted
- **Domains**: 9 (Cross-Device Reading-Position Accuracy), 10 (Rendering Security), 11 (Search Indexing and Text Anchoring), 12 (Bookmarks, Highlights and Annotations)
- **Context**: EPUB CFI (`epubcfi(/6/14!/4/2/10/1:24)`) relies on exact DOM child node indices. If HTML sanitization runs at render time (differing across app versions), or if highlights are rendered by mutating the chapter DOM (wrapping text in `<mark>` elements, which splits text nodes), the DOM structure shifts and breaks subsequent CFIs, overlapping highlights, and search result anchors.
- **Decision**:
  1. **Import-Time Canonical Sanitization**: Run `DOMPurify` XHTML sanitization and text-node normalization (`node.normalize()`) once in the import Web Worker before persisting chapter XHTML into `book_resources` and before generating `book_search_chunks` and the Global Location Index. The stored XHTML is canonical and immutable.
  2. **Dual-Anchor Payload**: Every reading position, bookmark, highlight, annotation, and vocabulary context anchor stores a composite `TextAnchor`:
     - `cfi`: Canonical EPUB CFI (range or point)
     - `spineIndex`: Integer spine index (`0..N-1`)
     - `startCharOffset` & `endCharOffset`: Character offsets relative to the canonical chapter `body.textContent`
     - `quote`: `{ exact: string, prefix: string, suffix: string }` (32-char prefix/suffix context)
  3. **Three-Tier Resolution Cascade**: When resolving an anchor:
     - Tier 1: Parse and resolve the canonical EPUB CFI against the immutable iframe DOM. Verify that the resolved text matches `quote.exact` (for range anchors).
     - Tier 2: If CFI fails or mismatches, resolve via `{ spineIndex, startCharOffset, endCharOffset }` using a `TreeWalker(NodeFilter.SHOW_TEXT)`.
     - Tier 3: Fuzzy context match using `quote.prefix + quote.exact + quote.suffix` (Bitap / sliding-window substring match within the chapter).
  4. **Non-Mutating Highlight Rendering**: Never insert `<mark>` or `<span>` tags into the chapter DOM. Paint highlights using the **CSS Custom Highlight API** (`CSS.highlights.set('hl-yellow', new Highlight(...ranges))`) paired with an SVG/positioned rect overlay (`range.getClientRects()`) for hover/tap hit-testing and fallback on older WebKit engines.
- **Consequences**:
  - Overlapping highlights, full-text search jumps, and cross-device reading positions are 100% immune to DOM node splitting and never corrupt each other.

---

## ADR-005: Paginated & Scrolled Modes with Character-Weighted Global Location Index

- **Status**: Accepted
- **Domains**: 2 (UX and Interaction Design), 3 (Rendering Engine), 9 (Reading-Position Accuracy)
- **Context**: Screen page counts change dynamically whenever viewport width, font family, font size, line height, or margins change. Attempting to render an entire 800-page book in a hidden background iframe on every font-size slider tick freezes mobile browsers. Yet readers need both an accurate chapter page counter ("Page 4 of 18 in Chapter 3") and a stable global progress metric across devices.
- **Decision**:
  - Support two reading layout modes:
    1. **Paginated Mode (Default)**: Uses CSS Multi-Column geometry (`column-width`, `column-gap`, `height: 100%`, `overflow: hidden`) inside the sandboxed iframe. Supports 1-column on mobile/narrow viewports and configurable 1-column or 2-column spread on desktop viewports ($\ge 900\text{px}$). Page turns translate the horizontal scroll/transform offset by exact integer multiples of the column stride (`viewportWidth + columnGap`) and clamp images/tables via `max-height: 100%; max-width: 100%; break-inside: avoid;`.
    2. **Continuous Scrolled Chapter Mode**: Vertical scrolling within each spine item with explicit "Next/Previous Chapter" transition boundaries at the top and bottom so CFI calculation remains bounded to a single active spine document.
  - Compute a deterministic **Character-Weighted Global Location Index** during import:
    - **1 Global Location = 1,500 visible characters** of canonical chapter text (analogous to Kindle Locations).
    - Persist cumulative character and location ranges per spine item in `books.location_map`.
  - Display both **Current Chapter Page** (`Page X of Y in Chapter`, computed synchronously from the active chapter's `scrollWidth / columnStride`) and **Global Location & Percentage** (`Loc 412 of 3,210 • 12.8%`, computed in $O(1)$ from the active CFI's character offset).
- **Consequences**:
  - Instant $O(1)$ global location and progress calculation across laptop and phone without background full-book layout passes.

---

## ADR-006: Deterministic Content-Addressed Book Identity & Two-Tier Deduplication

- **Status**: Accepted
- **Domains**: 1 (Product Scope), 5 (Local Database), 8 (Idempotency and Consistency)
- **Context**: If a user imports the exact same `.epub` file while offline on their laptop and offline on their phone, random UUIDs (`crypto.randomUUID()`) would create two duplicate books when both devices come online, splitting highlights and reading positions. Conversely, if two different `.epub` files share a generic `dc:identifier` or Title/Author (e.g., an updated edition with different HTML structure), silently merging them under one ID would break CFIs on whichever device holds the other binary.
- **Decision**:
  - **Tier 1 (Exact Binary Identity)**: Compute the SHA-256 digest (`fileHash`, 64-char hex) of the raw `.epub` ArrayBuffer via `crypto.subtle.digest('SHA-256', buffer)` in the import Web Worker. Derive `bookId` deterministically as a **UUID v5** using a project-fixed namespace UUID (`6ba7b810-9dad-11d1-80b4-00c04fd430c8`) and `fileHash`.
    - Importing the exact same file on the same device is detected immediately as an exact duplicate.
    - Importing the exact same file offline on two devices produces the exact same `bookId` and `fileHash`, converging idempotently during cloud sync.
  - **Tier 2 (Fuzzy Metadata Edition Detection)**: Before finalizing an import whose `fileHash` is new, query existing non-deleted books for matching `opfIdentifier` (`dc:identifier`) or normalized `lower(trim(title)) + '|' + lower(trim(author))`. If found, pause and prompt the user:
    - *"An edition of '{Title}' already exists in your library. Replace existing edition (migrating annotations via TextQuote anchoring) or Import as a separate copy?"*
- **Consequences**:
  - Idempotent multi-device offline imports for identical files and explicit user control when importing modified editions.

---

## ADR-007: On-Demand Binary Sync, Ephemeral Upload Queue & Cover Thumbnails

- **Status**: Accepted
- **Domains**: 5 (Local Database), 6 (Cloud Database & Object Storage), 17 (Performance & Storage Optimization), 18 (Operational Costs)
- **Context**: Storing both the raw `.epub` archive and the unpacked `book_resources` permanently in IndexedDB doubles local disk usage. Furthermore, eagerly downloading every book's binary onto every phone on sign-in would exhaust mobile storage and burn through Supabase Storage egress quota (5GB/month on Free Tier).
- **Decision**:
  1. **Immediate Metadata & Cover Sync**: Book metadata rows and compressed WebP cover thumbnails (`max 400x600px`, $\le 40\text{KB}$, stored in IndexedDB `books.coverThumbnail` and Supabase Storage `covers/{userId}/{bookId}.webp`) sync immediately across all devices so the full library grid renders instantaneously everywhere.
  2. **Ephemeral Raw Upload Queue (`pending_uploads`)**: On import, if cloud sync is enabled, write the raw `.epub` Blob into `pending_uploads`. Once the background upload worker confirms upload to Supabase Storage (`epubs/{userId}/{bookId}.epub`), delete the raw `.epub` Blob from `pending_uploads`, retaining only the unpacked `book_resources` locally. (If the user is in Local Guest Mode and later signs in, the upload worker reconstructs a deterministic ZIP from `book_resources` if `pending_uploads` was not staged, or `pending_uploads` retains the raw blob until first cloud sync—specifically, to avoid 2x storage in Guest Mode, Guest Mode does not store `pending_uploads` and instead packs `book_resources` via `fflate.zip` if the user later upgrades to Cloud Sync!).
  3. **On-Demand Secondary Device Download & Offloading**: On secondary devices, un-downloaded books appear in the library with a cloud badge (`isDownloaded = false`). Tapping a cloud book downloads `epubs/{userId}/{bookId}.epub`, verifies its SHA-256 against `fileHash`, unpacks it into `book_resources` + `book_search_chunks`, and opens the reader. Users can invoke **"Offload Local Download"** at any time to purge `book_resources` and `book_search_chunks` for a synced book while keeping metadata, covers, reading progress, and annotations intact.
  4. **Storage Persistence**: Call `navigator.storage.persist()` on first book import and display real-time storage quota health (`navigator.storage.estimate()`) in Settings.
- **Consequences**:
  - Zero double-storage overhead in IndexedDB, minimal Supabase egress consumption, and graceful storage management on mobile devices.

---

## ADR-008: Transactional Outbox + Server-Monotonic Cursor Sync & Interactive Whispersync Resolution

- **Status**: Accepted
- **Domains**: 7 (Offline-First Synchronization Protocol), 8 (Conflict Resolution, Idempotency and Consistency), 9 (Cross-Device Reading-Position Accuracy)
- **Context**: Relying on client wall-clock timestamps (`updated_at > last_sync_at`) for delta sync causes silent data loss whenever two devices have skewed system clocks or when an offline device pushes backdated mutations after another device has already synced. Additionally, silently overwriting a user's reading position (via pure LWW or pure Furthest-Page-Read) causes jarring frustration if the user briefly opened a chapter or appendix on their laptop or intentionally re-read an earlier chapter.
- **Decision**:
  1. **Transactional Outbox (`sync_outbox`)**: Every local mutation (creating/updating a book, reading position, annotation, collection, vocabulary item, or reading session) executes inside a single ACID Dexie transaction that updates the domain table and appends/coalesces an operation in `sync_outbox` stamped with a **Hybrid Logical Clock (HLC)** timestamp (`{ physicalMs, counter, deviceId }`).
  2. **Server-Monotonic Revision Cursor (`server_revision`)**: PostgreSQL maintains a global monotonic sequence (`BIGSERIAL` / sequence `public.sync_revision_seq`) assigned by a `BEFORE INSERT OR UPDATE` trigger on every syncable table (`server_revision = nextval('public.sync_revision_seq')`). Clients track `last_pulled_revision` per table (or unified sync RPC) and pull deltas via `WHERE server_revision > :last_pulled_revision ORDER BY server_revision ASC`.
  3. **Entity-Specific Conflict Resolution**:
     - **Reading Positions (`device_reading_states` & `books.canonical_position`)**: Each device upserts its own row in `device_reading_states (user_id, book_id, device_id)` and updates the book's latest known state. When opening a book (or receiving a realtime sync event while the book is open), if another device has a newer `updated_at` whose location differs by $>1$ Global Location ($\ge 1,500$ chars), the reader **never jumps silently**. Instead, it displays a non-blocking **Whispersync Banner**:
       - *"Last read on {DeviceName} at Location {X} ({P}%) — {RelativeTime} [Jump to Position] [Stay Here]"*
       - Jumping pushes the previous local position onto the **Reader Navigation Back-Stack** so the user can return with one click.
     - **Annotations, Collections, Vocabulary & Metadata Overrides**: Resolved via HLC Last-Write-Wins (LWW) with soft-delete tombstones (`deleted_at`).
     - **Reading Sessions (`reading_sessions`)**: Immutable append-only event records keyed by `sessionId` (UUID v4), inserted with `ON CONFLICT (id) DO NOTHING`. Zero overwrite conflicts.
- **Consequences**:
  - Mathematically immune to client clock skew during delta pulls; human-friendly reading-position sync that never loses the reader's place.

---

## ADR-009: Pre-Extracted Block Text Store (`book_search_chunks`) + On-Demand Worker Search

- **Status**: Accepted
- **Domains**: 11 (Search Indexing and Text Anchoring), 17 (Performance and Storage Optimization)
- **Context**: Persisting serialized `MiniSearch` inverted indexes as JSON strings inside IndexedDB inflates storage by 35–50% of the raw book text size and requires slow `JSON.parse` deserialization. Conversely, re-parsing raw XHTML files with `DOMParser` on every search query is slow and unavailable in standard Web Workers (`DOMParser` is not natively exposed in Dedicated Web Workers).
- **Decision**:
  - During the import Web Worker pass (while canonical XHTML is already parsed), extract block-level plain text chunks (`<p>`, `<h1>`..`<h6>`, `<li>`, `<blockquote>`) along with their pre-computed base canonical EPUB CFI and spine character offset range into an IndexedDB `book_search_chunks` table (`[bookId+spineIndex]`).
  - When a user opens a book, `search.worker.ts` reads `book_search_chunks` for that `bookId` and builds an in-memory `MiniSearch` instance in $<40\text{ms}$ (for a 120,000-word book) supporting prefix, fuzzy, and exact phrase queries.
  - When searching across the entire library from the home view, `search.worker.ts` streams `book_search_chunks` across downloaded books using memory-bounded cursor iteration.
  - Every search result returns `{ bookId, spineIndex, chapterTitle, excerpt, matchStart, matchEnd, anchor: TextAnchor }` so clicking a hit navigates directly to the exact page and highlights the matched phrase via the CSS Custom Highlight API (`hl-search-match`).
- **Consequences**:
  - Eliminates inverted-index storage bloat in IndexedDB while achieving sub-30ms in-book search queries and exact CFI highlighting.

---

## ADR-010: Hybrid Offline Dictionary Pack + Online Enrichment + Contextual Vocabulary Deck

- **Status**: Accepted
- **Domains**: 14 (Dictionary Providers and Offline Vocabulary)
- **Context**: An offline-first reader must be able to define words while on an airplane without internet access, yet bundling a 15MB dictionary inside the initial PWA precache would cripple first-load speeds. Additionally, inflected forms in books (*"running"*, *"ran"*, *"philosophies"*) fail exact-match dictionary lookups unless lemmatized, and saved vocabulary words are far more useful when tied to the exact sentence and location where they were encountered.
- **Decision**:
  1. **Three-Tier Dictionary Lookup Pipeline**:
     - **Tier 1 (Local Cache & Offline WordNet Pack)**: Check `dictionary_cache` (previously looked-up words) and `dictionary_entries` (an optional, one-click downloadable ~10–12MB compressed WordNet 3.1 lexical dataset stored in IndexedDB). Apply a fast deterministic English morphological lemmatizer + irregular verb/noun lookup table so inflected words resolve to their headword lemma.
     - **Tier 2 (Online Enrichment)**: When online, query the Free Dictionary API (`api.dictionaryapi.dev`) with a 2,500ms timeout to enrich definitions with IPA phonetics, audio pronunciation URLs, and additional usage examples, caching the result permanently in `dictionary_cache`.
     - **Tier 3 (Graceful Offline Fallback)**: If offline and the offline dictionary pack has not been downloaded yet, allow saving the word with its auto-extracted book sentence context and user notes, queuing definition enrichment for when connectivity returns.
  2. **Contextual Vocabulary Builder**:
     - Every saved vocabulary card records: `{ id, word, lemma, definition, partOfSpeech, phonetics, contextSentence, bookId, bookTitle, anchor: TextAnchor, status: 'learning' | 'reviewing' | 'mastered', reviewCount, nextReviewAt, createdAt, updatedAt, deletedAt }`.
     - Includes a dedicated **Vocabulary View** with filterable word cards, one-click jump back to the exact paragraph in the book, a built-in **Flashcard Cloze Quiz Mode** (showing the book's `contextSentence` with the target word blanked out), and **Anki TSV / JSON Export**.
- **Consequences**:
  - Instant initial PWA load, true 100% offline dictionary lookup once the pack is enabled, and high-retention contextual vocabulary learning.

---

## ADR-011: Page-Turn Heartbeat, Idle/Skim Guards & Captured Local-Date Streak Engine

- **Status**: Accepted
- **Domains**: 13 (Reading Analytics Accuracy)
- **Context**: Naive open-to-close timers inflate reading stats by hours whenever a user leaves a tab open on their laptop, while rapid TOC/chapter skipping inflates pages/words read. Furthermore, computing daily reading streaks dynamically from raw UTC timestamps causes retroactive streak breakage whenever a user travels across timezones.
- **Decision**:
  1. **Page-Turn Heartbeat & Idle State Machine**:
     - Track active reading via page-turn/scroll interaction events and `document.visibilityState`.
     - For each page view, credit `min(elapsedSinceLastInteractionMs, 120_000)` (hard cap of **120 seconds** per page). If no interaction occurs within 120 seconds, transition the session tracker to `PAUSED_IDLE` until the next interaction.
     - Immediately pause time accumulation on `visibilitychange` (`hidden`), `pagehide`, or window `blur`.
  2. **Skim & Micro-Session Guards**:
     - Only credit a page's visible character count toward `charactersRead` (and estimated `wordsRead = round(charactersRead / 5)`) if the user dwelt on that page for **$\ge 5\text{ seconds}$**.
     - Discard transient micro-sessions with total active duration **$< 15\text{ seconds}$** when closing a book.
  3. **Deterministic Local-Date Streak Calculation**:
     - Stamp every `reading_sessions` record at creation with `localDate` (`YYYY-MM-DD` in the device's local wall clock) and `timezone` (IANA string, e.g., `Asia/Kolkata`).
     - Evaluate daily streaks by grouping `SUM(activeDurationSeconds)` by `localDate`. A day qualifies toward the streak when total active reading time on that `localDate` meets or exceeds the user's `dailyGoalMinutes` (default: **10 minutes/day**, configurable from 5 to 120 minutes).
- **Consequences**:
  - Trustworthy, inflation-proof reading speed (WPM), time, and streak analytics that remain invariant across timezone changes.

---

## ADR-012: Full Reader UX Suite, Device-Class Typography Profiles & Inline Footnote Popovers

- **Status**: Accepted
- **Domains**: 1 (Product Scope), 2 (UX and Interaction Design), 12 (Bookmarks, Highlights and Annotations)
- **Context**: Desktop and mobile screens require different font sizes, margins, and column layouts; syncing a single flat typography object forces constant manual adjustment when switching devices. Additionally, publisher CSS in retail EPUBs often hardcodes unreadable line-heights or font colors, and standard hyperlink jumps for footnotes disorient readers.
- **Decision**:
  1. **Library Organization & Non-Destructive Metadata Editing**:
     - Support user-created **Collections (Shelves)** (many-to-many with books), **Reading Status** (`unread`, `reading`, `completed`), search/filter/sort controls, and non-destructive `metadataOverrides` (`{ title, author, series, seriesIndex, language, tags }`) plus custom cover image upload without mutating the canonical EPUB binary.
  2. **Curated Offline Fonts, Themes & Publisher-CSS Override**:
     - Bundle 4 WOFF2 variable/optimised typefaces in the PWA precache: **Literata** (serif reading default), **Inter** (sans-serif), **Atkinson Hyperlegible** (high-legibility accessibility font), and **JetBrains Mono** (code/technical blocks), plus a `Publisher Default` option.
     - Provide 4 synchronized surface/reader themes: **Light (Paper)**, **Sepia (Warm)**, **Dark (Slate)**, and **OLED Black (True `#000000`)**.
     - Inject user typography via CSS Custom Properties (`--reader-font-family`, `--reader-font-size`, `--reader-line-height`, `--reader-para-spacing`, `--reader-text-align`, `--reader-margin-x`, `--reader-margin-y`) and include a **"Force Theme & Typography Override"** toggle (default: ON for colors/fonts, preserving semantic inline bold/italic/code/headings).
  3. **Device-Class Typography Profiles**:
     - Partition typography settings inside `user_preferences` into `typography.mobile` (viewport $< 768\text{px}$) and `typography.desktop` (viewport $\ge 768\text{px}$) while sharing global preferences (`theme`, `dailyGoalMinutes`, `highlightSortOrder`).
  4. **Inline Footnote Popovers**:
     - Intercept links inside the sandboxed iframe. If an `<a>` tag has `epub:type="noteref"`, `role="doc-noteref"`, class/id matching `/footnote|endnote|fn|note/i`, or points to a fragment target with `epub:type="footnote" | "endnote" | "rearnote"`, extract the target element's sanitized HTML from `book_resources` and display it inside an **Inline Footnote Popover Card** over the current page (with an optional *"Go to Endnotes"* button). External `http(s):` links prompt for confirmation and open in a safe external tab (`noopener,noreferrer`).
  5. **Annotations & Export**:
     - Support one-tap **Page Bookmarks** (dog-ear ribbon), **5-Color Highlights** (`yellow`, `green`, `blue`, `pink`, `purple`), attached Markdown notes, an in-reader Annotations Drawer with filter/search, and one-click export of any book's annotations to **Markdown (`.md`)** or **JSON (`.json`)**.
- **Consequences**:
  - Delivers a distraction-free, ergonomic reading experience tailored to both desktop monitors and mobile screens.

---

## ADR-013: Local-First Guest Mode + Cloud Upgrade Merge & Strict Dexie/Zustand State Boundary

- **Status**: Accepted
- **Domains**: 4 (Frontend Architecture and State Management), 15 (Authentication, Authorization and Privacy)
- **Context**: Forcing a login wall before a user can open an EPUB violates offline-first principles. However, allowing offline guest usage requires a clean migration path when the user decides to sign in for cross-device sync. Simultaneously, duplicating IndexedDB tables inside Zustand stores creates two competing sources of truth and race conditions during background sync writes.
- **Decision**:
  1. **Local-First Guest Mode (`userId = 'local'`)**:
     - The application boots directly into the Library with full offline functionality and zero mandatory account creation.
     - All local records are created with `userId = 'local'`.
  2. **Seamless Guest-to-Cloud Upgrade Merge**:
     - Users can sign in at any time via **Supabase Auth** (Email + Password, Magic Link, or OAuth).
     - On authentication (`authenticatedUserId`), a single Dexie upgrade transaction adopts all local records (`WHERE userId = 'local'`) by updating `userId = authenticatedUserId`, enqueuing all entities into `sync_outbox`, and staging local books for upload to Supabase Storage (`epubs/{authenticatedUserId}/{bookId}.epub`, packed dynamically from `book_resources` via `fflate` if raw bytes aren't in `pending_uploads`), then runs an initial delta pull to merge with any existing cloud library.
     - On sign-out, users choose between **"Keep local copy on this device"** (converts `userId` back to `'local'` and clears auth tokens) or **"Wipe local device data"** (clears IndexedDB and Cache Storage for shared computers).
  3. **Strict State Management Boundary**:
     - **Dexie.js (`useLiveQuery`)**: Single reactive source of truth for all persisted domain data (`books`, `readingPositions`, `annotations`, `collections`, `vocabulary`, `readingSessions`, `userPreferences`).
     - **Zustand (`src/stores/`)**: Strictly limited to ephemeral UI and runtime session state (`useReaderUIStore` for active drawers, popovers, toolbar visibility, current chapter page counts, transient selection rect; `useSyncStatusStore` for online/offline status, active upload/download progress, last sync timestamp, and pending Whispersync conflict prompts; `useAuthStore` for current Supabase session).
- **Consequences**:
  - Zero friction on first launch, seamless cloud onboarding, and clean separation between persisted data and transient UI state.

---

## ADR-014: Workbox `injectManifest` Service Worker, Portable Disaster Recovery & 6-Milestone Roadmap

- **Status**: Accepted
- **Domains**: 16 (PWA Limitations & Browser Compatibility), 18 (Deployment, Costs & Self-Hosting), 19 (Testing, Observability & Disaster Recovery), 20 (Implementation Priorities & Milestones)
- **Context**: Auto-generated Workbox service workers (`generateSW`) cannot execute custom IndexedDB stream lookups for `/epub-res/{bookId}/{path}` virtual URLs, and using `skipWaiting: true` causes abrupt page reloads while a user is in the middle of reading a chapter. Furthermore, a personal digital library must never be locked into a single cloud provider.
- **Decision**:
  1. **Custom TypeScript Service Worker (`injectManifest`)**:
     - Configure `vite-plugin-pwa` with `strategies: 'injectManifest'` and `srcDir: 'src'`, `filename: 'sw.ts'`.
     - Precache the application shell (HTML, JS, CSS, bundled WOFF2 fonts, icons).
     - Register the custom `/epub-res/{bookId}/{path}` route handler that serves unpacked EPUB entries directly from IndexedDB `book_resources`.
     - Use `registerType: 'prompt'`: when a new app version is deployed, show a non-intrusive toast in the Library view (*"Update available — Reload to apply"*) and never force-reload an active reading session.
  2. **Portable Disaster Recovery Backup & Restore**:
     - Build a complete local **Library Backup & Restore** utility in Settings:
       - **Metadata & Annotations Snapshot (`.json`)**: Exports all books metadata, reading positions, annotations, collections, vocabulary deck, reading sessions, and preferences in a versioned JSON schema (`schemaVersion: 1`).
       - **Full Portable Archive (`.zip`)**: Bundles the JSON snapshot plus reconstructed `.epub` binaries for all locally downloaded books.
       - Importing a backup file idempotently merges all records through the same deterministic UUID / HLC conflict resolution pipeline used by cloud sync.
  3. **Deployment & Self-Hosting**:
     - Deploy frontend as a static SPA (Cloudflare Pages / Vercel / Netlify / Docker Nginx) with strict security headers (`CSP`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`).
     - Backend runs on Supabase (Managed Free Tier or self-hosted Docker Compose via declarative SQL migrations in `supabase/migrations/`).
  4. **Verification & 6-Milestone Delivery Roadmap**:
     - Enforce automated testing with **Vitest** (`fake-indexeddb`, golden EPUB 2 & 3 corpus, property-based CFI & HLC sync tests) and **Playwright** (offline airplane-mode reading, multi-context Whispersync conflict simulation, XSS payload neutralization verification) across 6 sequential milestones.
- **Consequences**:
  - Complete offline resilience, zero vendor lock-in, and verifiable engineering quality across every milestone.
