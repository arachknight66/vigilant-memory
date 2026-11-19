# Dependency-Based Implementation Roadmap (`docs/ROADMAP.md`)

## 1. Milestone Dependency Graph

The implementation of **Vigilant Memory** is structured into **6 sequential, independently verifiable milestones** (`M1` through `M6`). No downstream UI or cloud feature is built before its underlying deterministic engine, storage contract, and golden-corpus tests are passing (`ADR-014`).

```mermaid
flowchart TD
    M1["Milestone 1: Foundation, Dexie Schema, HLC & Golden EPUB Import Worker\n(fflate unpack, SHA-256 UUIDv5, OPF/Nav parser, DOMPurify canonical sanitizer, Global Locations)"]
    M2["Milestone 2: Custom Sandboxed Reader Engine, Service Worker Virtual Server & Dual-Anchor CFI\n(/epub-res/ SW + Blob fallback, Paginated/Scrolled Viewport, CFI + Offset/Quote resolver, Typography & Footnotes)"]
    M3["Milestone 3: Non-Mutating Highlights, Annotations, Bookmarks & Offline Worker Full-Text Search\n(CSS Custom Highlight API + rect hit-testing, Markdown notes, search.worker.ts MiniSearch, MD/JSON Export)"]
    M4["Milestone 4: Library Management, Collections, Reading Heartbeat Analytics & Offline Dictionary/Vocab\n(Shelves, Metadata overrides, 120s Heartbeat & Streak Calendar, WordNet Offline Pack + Lemmatizer + Cloze Quiz)"]
    M5["Milestone 5: Supabase Cloud Sync, Outbox + Monotonic Cursor Protocol & Whispersync Resolution\n(Postgres RLS migrations, Outbox pusher, Cursor puller, Ephemeral binary sync, Whispersync Banner, Guest Upgrade)"]
    M6["Milestone 6: PWA Lifecycle Hardening, Portable ZIP/JSON Disaster Recovery & E2E Security/Perf Verification\n(Prompt-to-update SW, Portable .json/.zip backup & restore, Playwright multi-context & XSS suites)"]

    M1 --> M2
    M2 --> M3
    M2 --> M4
    M3 --> M5
    M4 --> M5
    M5 --> M6
```

---

## 2. Detailed Milestone Breakdown & Exit Criteria

### Milestone 1: Foundation, Local Database, HLC & Canonical EPUB Import Pipeline
- **Objective**: Scaffold the React + TypeScript + Vite + Tailwind CSS + Vitest project, implement the complete Dexie.js database schema (`vigilant_memory_db`), build the programmatic Golden EPUB Test Corpus generator, and implement the Web Worker EPUB import pipeline (`epub-import.worker.ts`).
- **Key Deliverables**:
  - `src/types/` & `src/sync/hlc.ts`: Domain contracts, `TextAnchor`, and lexicographical Hybrid Logical Clock.
  - `src/db/database.ts` & transactional repositories (`BookRepository`, `OutboxRepository`).
  - `src/engine/unpacker.ts`: `fflate` decompression with ZIP bomb circuit breakers, path traversal guard, SHA-256 (`fileHash`), deterministic UUID v5 `bookId` (`ADR-006`), DRM/FXL detection (`ADR-002`), and IDPF/W3C XOR font de-obfuscation.
  - `src/engine/opf-parser.ts`: `container.xml`, OPF 2.0/3.0 metadata/manifest/spine, EPUB 3 Nav & EPUB 2 NCX TOC parser.
  - `src/engine/sanitizer.ts`: Import-time canonical `DOMPurify` XHTML/SVG/CSS sanitizer and text-node normalizer (`ADR-004`).
  - `src/engine/indexer.ts`: 1,500-character Global Location indexer (`ADR-005`) and block-level `book_search_chunks` extractor (`ADR-009`).
  - `src/workers/epub-import.worker.ts`: Atomic worker orchestration + WebP cover thumbnail generator (`OffscreenCanvas`).
- **Exit Gate**:
  - Vitest unit and integration tests pass 100% against all 6 Golden EPUB fixtures (`golden-epub2-alice`, `golden-epub3-scholar`, `adversarial-xss`, `adversarial-zipbomb`, `unsupported-drm`, `unsupported-fxl`).

---

### Milestone 2: Custom Sandboxed Reader Engine, `/epub-res/` Virtual Server & Dual-Anchor CFI
- **Objective**: Build the custom sandboxed iframe reader engine, Service Worker virtual asset streaming, Dual-Anchor CFI parser/generator/resolver, Paginated/Scrolled layout controller, Device-Class Typography system, and Inline Footnote Popovers.
- **Key Deliverables**:
  - `src/sw.ts` & `src/engine/resource-loader.ts`: Workbox `injectManifest` Service Worker intercepting `/epub-res/{bookId}/{path}` from IndexedDB `book_resources` with hardened CSP headers, plus automatic in-memory `blob:` URL fallback (`ADR-003`).
  - `src/engine/cfi.ts`: Spec-compliant EPUB CFI parser and generator with 3-Tier resolution cascade (`CFI -> CharOffsets -> TextQuote`) (`ADR-004`).
  - `src/engine/viewport.ts`: `<iframe sandbox="allow-same-origin">` controller supporting 1-col/2-col CSS Multi-Column pagination and Scrolled chapter mode, `ResizeObserver` anchor pinning, touch/click zones, and keyboard navigation (`ADR-005`).
  - `src/engine/footnotes.ts`: Internal link & `epub:type="noteref"` interceptor, Inline Footnote Popover Card, and Navigation Back-Stack (`ADR-012`).
  - `src/components/reader/`: `ReaderShell`, `ViewportIframe`, `TypographyDrawer` (4 bundled WOFF2 fonts, 4 themes, mobile/desktop profiles, publisher CSS override toggle), `TocDrawer`, and Global Location scrubber.
- **Exit Gate**:
  - Property-based CFI round-trip tests pass 100%.
  - Playwright tests verify opening EPUB 2 & 3 books, turning pages at 60fps, resizing viewports without losing the active sentence, and opening footnote popovers without page jumps.

---

### Milestone 3: Non-Mutating Highlights, Bookmarks, Annotations & Offline Full-Text Search
- **Objective**: Implement non-mutating text highlighting, Markdown annotations, dog-ear page bookmarks, annotation export, and Web Worker full-text search.
- **Key Deliverables**:
  - `src/engine/highlights.ts`: CSS Custom Highlight API (`CSS.highlights`) registration for 5 semantic colors + search matches, paired with `getClientRects()` bounding-box hit-testing and SVG overlay fallback (`ADR-004`).
  - `src/components/reader/SelectionToolbar.tsx` & `AnnotationsDrawer.tsx`: Floating selection toolbar, Markdown note editor, one-tap page bookmark ribbon, and Markdown (`.md`) / JSON (`.json`) annotation exporter (`ADR-012`).
  - `src/workers/search.worker.ts` & `SearchDrawer.tsx`: On-demand `MiniSearch` builder from `book_search_chunks` for sub-30ms in-book search and memory-bounded streaming cross-library search (`ADR-009`).
- **Exit Gate**:
  - Playwright tests confirm creating overlapping highlights never mutates the iframe DOM (`0` injected `<mark>` tags), clicking highlights opens the note popover, and clicking search results jumps to the exact page and highlights the matched span.

---

### Milestone 4: Library Organization, Reading Heartbeat Analytics & Offline Dictionary / Vocabulary
- **Objective**: Build the complete Library management UI, Page-Turn Heartbeat analytics & streak engine, and the Hybrid Offline WordNet Dictionary & Contextual Vocabulary Builder.
- **Key Deliverables**:
  - `src/components/library/`: Grid/List views, Collections/Shelves CRUD, Reading Status filters, Two-Tier duplicate resolution modal, and non-destructive Metadata/Cover Override editor (`ADR-012`).
  - `src/engine/heartbeat.ts` & `src/components/analytics/`: Page-Turn Heartbeat state machine (120s idle cap, visibility pause, $\ge 5\text{s}$ skim guard, $< 15\text{s}$ discard) and deterministic `localDate` Streak & WPM Analytics view (`ADR-011`).
  - `src/dictionary/` & `src/components/vocabulary/`: Rule-based English morphological lemmatizer, one-click downloadable WordNet offline dictionary pack installer, Free Dictionary API online enricher, Contextual Vocabulary Deck, Cloze Flashcard Quiz modal, and Anki TSV/JSON export (`ADR-010`).
- **Exit Gate**:
  - Vitest & Playwright verify offline lemmatized dictionary lookups, vocabulary card creation with automatic sentence extraction, Cloze flashcard review, and idle-capped reading streak calculations.

---

### Milestone 5: Supabase Cloud Sync, Monotonic Cursor Protocol & Interactive Whispersync
- **Objective**: Connect the optional Supabase backend (Auth, PostgreSQL RLS, Storage) and implement the Transactional Outbox pusher, Server-Monotonic Revision Cursor puller, Ephemeral Binary Sync, Guest-to-Cloud Upgrade Merge, and Interactive Whispersync conflict banner.
- **Key Deliverables**:
  - `supabase/migrations/20261118000001_initial_schema.sql`: Complete PostgreSQL tables, `sync_revision_seq`, triggers, indexes, and RLS policies (`DATABASE.md`).
  - `src/sync/sync-engine.ts`: HLC-guarded dependency-ordered outbox pusher (`sync_push_batch`), cursor delta puller (`sync_pull_deltas`), and Realtime subscription listener (`ADR-008`).
  - `src/sync/binary-sync.ts`: Ephemeral `pending_uploads` uploader (with automatic post-upload raw `.epub` purge), WebP cover sync, on-demand secondary device downloader, and "Offload Local Download" action (`ADR-007`).
  - `src/sync/guest-upgrade.ts`: Atomic `'local' -> authenticatedUserId` adoption transaction (`ADR-013`).
  - `src/components/reader/WhispersyncBanner.tsx`: Non-destructive cross-device reading position prompt integrated with the Navigation Back-Stack (`ADR-008`).
- **Exit Gate**:
  - Multi-context Playwright E2E tests verify two devices modifying annotations and reading positions offline, reconnecting, converging cleanly without clock-skew loss, and surfacing the Whispersync prompt with Back-Stack recovery.

---

### Milestone 6: PWA Lifecycle Hardening, Portable Disaster Recovery & Final Verification
- **Objective**: Finalize PWA installability, non-disruptive prompt-to-update lifecycle, portable `.json` and `.zip` library backup/restore, storage quota health management, and full security/performance benchmark sign-off.
- **Key Deliverables**:
  - `src/db/backup.ts` & `src/components/settings/BackupRestorePanel.tsx`: Portable `.json` metadata/annotations/analytics snapshot and full `.zip` archive (with reconstructed `.epub` binaries from `book_resources`) export & idempotent import (`ADR-014`).
  - `src/components/settings/StorageQuotaPanel.tsx`: `navigator.storage.persist()`, visual storage breakdown by book, and bulk local download offloading.
  - Full Playwright security & offline benchmark suite execution (`TESTING.md`).
- **Exit Gate**:
  - All unit, integration, security, and Playwright E2E tests pass in CI with zero console errors and all performance budgets (`PRD.md` Section 5) met.
