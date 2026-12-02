# System Architecture (`docs/ARCHITECTURE.md`)

> Production-build amendment (2026-11-30): retain Next.js static export, target Chrome 90/Safari 14, and use Tailwind 3.4 plus classic workers. See [PERFORMANCE.md](PERFORMANCE.md) for the active build, adaptive rendering, offline caching, and verification requirements. Earlier Vite configuration examples below are reference material.

## 1. High-Level Architectural Overview

**Dogear** follows a **Local-First, Worker-Offloaded, Event-Outbox Synchronized PWA Architecture**. The browser's IndexedDB database (managed via **Dexie.js**) is the primary operational database at all times. Supabase (Auth, PostgreSQL, and Storage) serves strictly as an asynchronous replication and multi-device convergence layer.

```mermaid
flowchart TB
    subgraph MainThread["Main Thread (React 19 + TypeScript + Tailwind)"]
        UI["Views: Library | Reader | Vocabulary | Analytics | Settings"]
        Zustand["Zustand Ephemeral UI Stores\n(useReaderUIStore, useSyncStatusStore, useAuthStore)"]
        LiveQuery["Dexie useLiveQuery Hooks\n(Reactive Persisted State)"]
        Engine["Custom EPUB Renderer Controller\n(Pagination, Dual-Anchor CFI, CSS Highlights, Heartbeat)"]
        Iframe["Sandboxed Same-Origin Iframe\n(sandbox='allow-same-origin')"]
    end

    subgraph Workers["Background Threads & Service Worker"]
        ImportWorker["epub-import.worker.ts\n(fflate unpack, SHA-256, OPF/Nav parse,\nDOMPurify canonical sanitize, Locations, Search Chunks)"]
        SearchWorker["search.worker.ts\n(In-memory MiniSearch index & Cross-book stream scanner)"]
        SW["Workbox Service Worker (src/sw.ts)\n(App Shell Precache + /epub-res/{bookId}/{path} Virtual Server)"]
    end

    subgraph LocalStorage["Local Browser Persistence"]
        IDB[("IndexedDB (Dexie.js)\nbooks, book_resources, book_search_chunks,\ndevice_reading_states, annotations, collections,\nvocabulary, reading_sessions, sync_outbox, pending_uploads")]
    end

    subgraph Cloud["Supabase Cloud Backend (Optional Sync Layer)"]
        SupaAuth["Supabase Auth\n(JWT / RLS Identity)"]
        SupaDB[("PostgreSQL\nMonotonic server_revision Sequence + RLS Tables")]
        SupaStorage[("Supabase Storage Buckets\nepubs/{userId}/{bookId}.epub\ncovers/{userId}/{bookId}.webp")]
    end

    UI --> LiveQuery
    UI --> Zustand
    UI --> Engine
    Engine <-->|"Synchronous DOM / Range / CSS.highlights"| Iframe
    Iframe -->|"GET /epub-res/{bookId}/{path}"| SW
    SW -->|"Stream Uint8Array/Blob"| IDB
    LiveQuery <--> IDB
    UI -->|"Transfer ArrayBuffer"| ImportWorker
    ImportWorker -->|"Bulk Transaction Write"| IDB
    UI <-->|"Query / Results"| SearchWorker
    SearchWorker -->|"Read book_search_chunks"| IDB
    IDB <-->|"Outbox Push & Cursor Delta Pull"| SupaDB
    IDB <-->|"On-Demand Binary Upload/Download"| SupaStorage
    Zustand <--> SupaAuth
```

---

## 2. Core Architectural Principles & Invariants

1. **Zero Main-Thread Blocking on Heavy I/O**:
   - ZIP decompression (`fflate`), SHA-256 hashing (`crypto.subtle`), canonical XHTML sanitization, global location indexing, cover WebP compression (`OffscreenCanvas`), and full-text search indexing execute inside Web Workers (`epub-import.worker.ts`, `search.worker.ts`).
2. **Strict State Management Boundary (`ADR-013`)**:
   - **Persisted Domain Data**: Read exclusively via Dexie's reactive `useLiveQuery()` hooks directly from IndexedDB. Never duplicate `books`, `annotations`, `collections`, `vocabulary`, or `reading_sessions` arrays inside Zustand stores.
   - **Ephemeral UI & Runtime State**: Managed in lightweight Zustand slices (`useReaderUIStore`, `useSyncStatusStore`, `useAuthStore`).
3. **Immutable Canonical Chapter DOM (`ADR-004`)**:
   - Chapter XHTML is sanitized and normalized once during import before being stored in `book_resources`.
   - At runtime, the reader **never mutates the chapter's text or element hierarchy** inside the iframe (no `<mark>` insertions). Highlights and search hits are rendered non-destructively via the **CSS Custom Highlight API** (`CSS.highlights`) and a synchronized SVG/rect hit-test overlay.
4. **Defense-in-Depth Content Isolation (`ADR-002`)**:
   - Chapter documents render inside `<iframe sandbox="allow-same-origin">` (omitting `allow-scripts`, `allow-forms`, `allow-popups`, `allow-top-navigation`). Even if malicious markup bypassed import sanitization, the browser kernel refuses to execute scripts inside the iframe.

---

## 3. Custom EPUB Engine Architecture (`src/engine/`)

Our custom EPUB engine replaces `epub.js` with six focused, strongly-typed modules:

```mermaid
flowchart LR
    A["1. Archive & Hash Unpacker\n(fflate + SHA-256 + UUIDv5)"] --> B["2. Package & Nav Parser\n(container.xml, OPF 2/3, NCX, Nav)"]
    B --> C["3. Canonical XHTML Sanitizer\n(DOMPurify + Font Deobfuscator)"]
    C --> D["4. Location & Search Chunker\n(1,500-char Global Locations + Block CFIs)"]
    D --> E["5. Virtual Resource Server\n(SW /epub-res/ + Blob Fallback)"]
    E --> F["6. Viewport & CFI Controller\n(CSS Columns/Scroll + Dual-Anchor + CSS.highlights)"]
```

### 3.1 Module 1: Archive Unpacker & Font De-obfuscator (`src/engine/unpacker.ts`)
- Validates ZIP signature and decompression safety limits (`SECURITY.md`).
- Computes `fileHash = sha256Hex(rawArrayBuffer)` and `bookId = uuidv5(fileHash, EPUB_NAMESPACE_UUID)`.
- Inspects `META-INF/encryption.xml`:
  - If any `<EncryptedData>` uses an algorithm other than `http://www.idpf.org/2008/embedding` or `http://www.w3.org/ns/epub#font-obfuscation`, aborts import with `EpubDrmUnsupportedError`.
  - If standard font obfuscation is present, computes the 20-byte SHA-1 (IDPF) or 32-byte SHA-256 (W3C) key from the OPF `unique-identifier` and XOR-deobfuscates the first 1,040 or 1,024 bytes of the font entry before storing in `book_resources`.

### 3.2 Module 2: OPF 2.0 / 3.0 & Navigation Parser (`src/engine/opf-parser.ts`)
- Parses `META-INF/container.xml` to locate the rootfile (`.opf`).
- Resolves all manifest item `href` attributes into normalized root-relative POSIX paths (e.g., `OEBPS/Text/chapter1.xhtml`).
- Inspects `<meta property="rendition:layout">` and `<meta name="fixed-layout">`; if `pre-paginated` / `true`, aborts import with `EpubFixedLayoutUnsupportedError` (`ADR-002`).
- Extracts Dublin Core metadata (`dc:title`, `dc:creator`, `dc:language`, `dc:identifier`, `dc:publisher`, `dc:description`, `dc:date`) and Calibre/EPUB 3 series metadata (`calibre:series`, `calibre:series_index`, `belongs-to-collection`).
- Parses the `<spine>` into an ordered array of `SpineItem` descriptors (`{ index, idref, href, mediaType, linear }`).
- Builds a normalized hierarchical `TocItem[]` tree by parsing the EPUB 3 Navigation Document (`properties~="nav"`, `<nav epub:type="toc">`) with automatic fallback to the EPUB 2 NCX (`application/x-dtbncx+xml`, `<navMap>`).

### 3.3 Module 3: Import-Time Canonical XHTML Sanitizer (`src/engine/sanitizer.ts`)
- Parses each spine item's XHTML string using `DOMParser` (`application/xhtml+xml`; if the publisher shipped malformed XML that triggers a `<parsererror>`, automatically falls back to `text/html` parsing and serializes back to well-formed XHTML).
- Runs our strict `DOMPurify` configuration (`SECURITY.md`), stripping all `<script>`, `<object>`, `<embed>`, `<iframe>`, `<form>`, `<base>`, `<meta http-equiv>`, inline `on*` event handlers, and external URL references (`http://`, `https://` in `<img src>`, `<link href>`, or CSS `@import`).
- Calls `document.body.normalize()` to merge adjacent text nodes and remove empty text nodes so DOM child indices are 100% deterministic across all browsers.
- Injects `<meta charset="utf-8">` and a base typography stylesheet hook (`<link rel="stylesheet" href="/epub-res/__runtime/reader-base.css">`) into `<head>`.

### 3.4 Module 4: Global Location Indexer & Search Chunker (`src/engine/indexer.ts`)
- Traverses the canonical sanitized DOM of every spine item in spine order (`0..N-1`):
  - **Character-Weighted Global Location Map (`ADR-005`)**: Counts visible characters in `document.body.textContent`. Divides the cumulative book character count into 1,500-character segments (`1 Global Location = 1,500 chars`, minimum 1 location per non-empty book). Stores `{ spineIndex, charLength, cumulativeStartChar, startLocation, endLocation }` in `books.locationMap`.
  - **Block Search Chunks (`ADR-009`)**: Walks block elements (`p, h1, h2, h3, h4, h5, h6, li, blockquote, td, pre, figcaption`), extracting clean text, spine character offsets (`startCharOffset`, `endCharOffset`), and the block element's base EPUB CFI (e.g., `epubcfi(/6/8!/4/2/14)`), storing rows in `book_search_chunks`.

### 3.5 Module 5: Virtual Resource Delivery (`/epub-res/` Service Worker + Blob Fallback) (`src/engine/resource-loader.ts`)
- **Primary Path (Service Worker Active)**:
  - The reader sets `iframe.src = "/epub-res/" + bookId + "/" + spineItem.href`.
  - `src/sw.ts` intercepts `/epub-res/{bookId}/{path}`, looks up `db.book_resources.get([bookId, decodedPath])`, and responds with `new Response(entry.data, { headers: { 'Content-Type': entry.mediaType, 'Cache-Control': 'private, max-age=3600', 'Content-Security-Policy': "default-src 'self' blob: data:; script-src 'none'; style-src 'self' 'unsafe-inline' blob: data:; img-src 'self' blob: data:; font-src 'self' blob: data:;" } })`.
  - All relative URLs inside the chapter (`../Styles/style.css`, `../Images/map.png`, `../Fonts/font.woff2`) resolve naturally through the browser's URL parser to `/epub-res/{bookId}/...` and are served by the same handler.
- **Fallback Path (Service Worker Inactive / First-Load Uncontrolled)**:
  - If `navigator.serviceWorker.controller` is null, `resource-loader.ts` rewrites relative `<link href>`, `<img src>`, `<image href>`, and CSS `url(...)` references for the active chapter into in-memory `URL.createObjectURL(blob)` URLs, populates `iframe.srcdoc`, and revokes the previous chapter's `blob:` URLs on chapter transition.

### 3.6 Module 6: Viewport Pagination, Dual-Anchor CFI & Highlight Controller (`src/engine/viewport.ts`)

#### A. Paginated CSS Multi-Column Geometry
When `layoutMode === 'paginated'`:
- The iframe's `<html>` and `<body>` are styled with:
  ```css
  html {
    height: 100%;
    overflow: hidden;
  }
  body {
    height: calc(100vh - var(--reader-margin-y) * 2);
    margin: var(--reader-margin-y) var(--reader-margin-x);
    column-width: var(--reader-column-width);
    column-gap: var(--reader-column-gap);
    column-fill: auto;
    overflow-wrap: break-word;
  }
  img, svg, video, table, figure, pre {
    max-width: 100% !important;
    max-height: calc(100vh - var(--reader-margin-y) * 2 - 16px) !important;
    break-inside: avoid;
  }
  ```
- Let $W_{\text{view}}$ be the inner content width (`iframeInnerWidth - 2 * marginX`), $G$ be the column gap (`48px` in 2-column desktop mode, `32px` in 1-column mode), and $C \in \{1, 2\}$ be the active column count:
  - Column width: $W_{\text{col}} = \frac{W_{\text{view}} - (C - 1)G}{C}$
  - Page stride (horizontal step for 1 full screen turn): $S_{\text{page}} = W_{\text{view}} + G$
  - Total pages in current chapter: $P_{\text{chapter}} = \max\left(1, \text{round}\left(\frac{\text{scrollWidth} + G}{S_{\text{page}}}\right)\right)$
  - Turning to chapter page index $p \in [0, P_{\text{chapter}} - 1]$ scrolls/translates horizontally to $X(p) = p \cdot S_{\text{page}}$.
- A `ResizeObserver` on the iframe container and `document.fonts.ready` callback inside the iframe recalculate $P_{\text{chapter}}$ and immediately re-snap the viewport to the active `TextAnchor` so resizing the window or changing font size never loses the current sentence.

#### B. Dual-Anchor CFI Generator & Resolver (`src/engine/cfi.ts`)
- **Generation (`rangeToTextAnchor(range, spineIndex, spineIdref)`)**:
  1. Walks up from `range.startContainer` and `range.endContainer` to the chapter `<html>` root, encoding element steps as even numbers (`2 * (elementIndex + 1)`) with `[@id]` assertions when present, and text node steps as odd numbers (`1 + 2 * textNodeIndex`) with `:charOffset`.
  2. Prefixes the package spine step `/6/{2 * (spineIndex + 1)}[{spineIdref}]!` to produce a spec-compliant EPUB CFI (`epubcfi(/6/12[ch05]!/4/2/10,/1:14,/1:89)`).
  3. Computes `startCharOffset` and `endCharOffset` relative to `document.body.textContent` via a single linear `TreeWalker(NodeFilter.SHOW_TEXT)` pass.
  4. Extracts `quote.exact` (clamped to 512 chars for large selections), `quote.prefix` (32 preceding chars), and `quote.suffix` (32 trailing chars).
- **Resolution (`textAnchorToRange(doc, anchor)`)**:
  1. **Tier 1 (Canonical CFI)**: Parses `anchor.cfi` and walks the DOM nodes. If a valid `Range` is produced and (for non-collapsed ranges) its normalized text matches `anchor.quote.exact`, returns it immediately.
  2. **Tier 2 (Character Offsets)**: Walks `NodeFilter.SHOW_TEXT` to reconstruct the `Range` spanning `[anchor.startCharOffset, anchor.endCharOffset]`.
  3. **Tier 3 (Fuzzy Quote Context)**: Searches `doc.body.textContent` for `anchor.quote.prefix + anchor.quote.exact + anchor.quote.suffix` (falling back to best fuzzy substring match for `anchor.quote.exact` nearest `anchor.startCharOffset`) and converts the matched character span into a DOM `Range`.

#### C. Non-Mutating Highlight Painting (`src/engine/highlights.ts`)
- Registers 6 custom highlight registries inside the iframe window:
  - `hl-yellow`, `hl-green`, `hl-blue`, `hl-pink`, `hl-purple`, and `hl-search-match`.
- Injects `::highlight(hl-yellow) { background-color: rgba(250, 204, 21, 0.38); }` (and theme-adapted equivalents for Dark/OLED modes) into the iframe stylesheet.
- For tap/click detection on existing highlights (to edit color, view/edit attached Markdown note, or delete), calculates bounding boxes via `range.getClientRects()` for visible highlights on the current page and hit-tests pointer clicks against those coordinates. (If a browser lacks `CSS.highlights`, the same bounding rects render as a pointer-transparent SVG `<rect>` overlay positioned behind/over the text).

---

## 4. Frontend Directory & Module Structure

```text
vigilant-memory/
├── public/
│   ├── fonts/                       # Bundled WOFF2: Literata, Inter, Atkinson, JetBrainsMono
│   ├── icons/                       # PWA manifest icons (192, 512, maskable, apple-touch)
│   └── dictionaries/                # Optional downloadable WordNet pack asset (for local dev/hosting)
├── src/
│   ├── main.tsx                     # Application bootstrap & SW prompt registration
│   ├── App.tsx                      # Root router & keyboard shortcut provider
│   ├── sw.ts                        # Custom Workbox injectManifest Service Worker (/epub-res/ handler)
│   ├── types/                       # Shared domain types (TextAnchor, Book, Annotation, Sync, HLC)
│   ├── db/
│   │   ├── database.ts              # Dexie.js schema, versioned migrations & indexes
│   │   ├── repositories/            # Transactional repositories (write to table + sync_outbox)
│   │   └── backup.ts                # Portable .json and .zip export/import engine
│   ├── engine/
│   │   ├── unpacker.ts              # fflate ZIP validation, SHA-256, UUIDv5 & font de-obfuscation
│   │   ├── opf-parser.ts            # container.xml, OPF 2/3, NCX & EPUB 3 Nav parser
│   │   ├── sanitizer.ts             # Canonical DOMPurify XHTML/SVG sanitizer
│   │   ├── indexer.ts               # 1,500-char Global Location indexer & search chunk extractor
│   │   ├── cfi.ts                   # Spec-compliant EPUB CFI parser, generator & 3-tier resolver
│   │   ├── viewport.ts              # Sandboxed iframe pagination, scroll & resize controller
│   │   ├── highlights.ts            # Non-mutating CSS Custom Highlight API + rect hit-tester
│   │   ├── footnotes.ts             # Noteref link interceptor & popover content extractor
│   │   └── heartbeat.ts             # Page-turn heartbeat, 120s idle cap & skim guard state machine
│   ├── workers/
│   │   ├── epub-import.worker.ts    # Dedicated Web Worker for atomic EPUB import & cloud unpack
│   │   └── search.worker.ts         # Dedicated Web Worker for MiniSearch & cross-book search
│   ├── sync/
│   │   ├── hlc.ts                   # Hybrid Logical Clock implementation
│   │   ├── sync-engine.ts           # Outbox pusher, monotonic cursor puller & Realtime listener
│   │   ├── binary-sync.ts           # Ephemeral pending_uploads uploader & on-demand downloader
│   │   └── guest-upgrade.ts         # 'local' -> authenticatedUserId adoption & merge transaction
│   ├── dictionary/
│   │   ├── lemmatizer.ts            # Rule-based English morphological lemmatizer + irregulars map
│   │   ├── lookup-service.ts        # 3-Tier lookup (Cache -> IndexedDB WordNet -> Free Dictionary API)
│   │   └── pack-installer.ts        # Streaming WordNet pack downloader & IndexedDB bulk loader
│   ├── stores/
│   │   ├── useReaderUIStore.ts      # Ephemeral reader UI state (drawers, popovers, back-stack)
│   │   ├── useSyncStatusStore.ts    # Ephemeral sync status, progress & Whispersync prompt queue
│   │   └── useAuthStore.ts          # Supabase Auth session & device identity state
│   └── components/
│       ├── library/                 # LibraryGrid, BookCard, ImportDropzone, MetadataModal, Shelves
│       ├── reader/                  # ReaderShell, ViewportIframe, SelectionToolbar, FootnotePopover,
│       │                            # TypographyDrawer, TocDrawer, AnnotationsDrawer, SearchDrawer,
│       │                            # WhispersyncBanner, BackStackPill
│       ├── vocabulary/              # VocabularyDeck, FlashcardQuizModal, DictionaryPopover
│       ├── analytics/               # StreakBanner, ReadingCharts, GoalConfigModal
│       └── settings/                # SyncAccountPanel, StorageQuotaPanel, BackupRestorePanel
├── supabase/
│   └── migrations/                  # Declarative SQL schema, sequences, triggers & RLS policies
└── tests/
    ├── unit/                        # Vitest unit tests (CFI, HLC, OPF, Sanitizer, Heartbeat)
    ├── fixtures/                    # Golden EPUB 2/3 test corpus & adversarial XSS archives
    └── e2e/                         # Playwright offline, multi-device Whispersync & UX suites
```

---

## 5. Worker Communication Protocols

### 5.1 `epub-import.worker.ts` Message Contract
- **Request (`ImportBookRequest`)**:
  ```ts
  type ImportWorkerRequest =
    | {
        type: 'IMPORT_EPUB_BUFFER';
        requestId: string;
        userId: string;
        fileName: string;
        buffer: ArrayBuffer; // Transferred via Transferable [buffer]
        duplicatePolicy: 'detect' | 'replace_existing' | 'import_separate';
        replaceTargetBookId?: string;
      };
  ```
- **Responses (`ImportWorkerResponse`)**:
  - `IMPORT_PROGRESS`: `{ requestId, stage: 'hashing' | 'unpacking' | 'sanitizing' | 'indexing' | 'persisting', percent: number }`
  - `DUPLICATE_DETECTED`: `{ requestId, matchType: 'exact_hash' | 'fuzzy_metadata', existingBookId: string, existingTitle: string }`
  - `IMPORT_SUCCESS`: `{ requestId, bookId: string, fileHash: string, totalLocations: number }`
  - `IMPORT_ERROR`: `{ requestId, code: 'INVALID_ZIP' | 'DRM_PROTECTED' | 'FIXED_LAYOUT_UNSUPPORTED' | 'ZIP_BOMB_DETECTED' | 'MISSING_OPF', message: string }`

### 5.2 `search.worker.ts` Message Contract
- **Requests (`SearchWorkerRequest`)**:
  - `{ type: 'WARMUP_BOOK_INDEX', bookId: string }` — Reads `book_search_chunks` for `bookId` and builds the in-memory `MiniSearch` index.
  - `{ type: 'QUERY_BOOK', requestId: string, bookId: string, query: string, limit?: number }` — Searches active book.
  - `{ type: 'QUERY_LIBRARY', requestId: string, query: string, limit?: number }` — Streams `book_search_chunks` across all downloaded books.
- **Response (`SearchWorkerResponse`)**:
  - `{ type: 'SEARCH_RESULTS', requestId: string, durationMs: number, results: SearchHit[] }`
