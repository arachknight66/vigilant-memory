# Coding Agent Instructions & Engineering Guidelines (`AGENTS.md`)

Welcome, Coding Agent. Before writing or modifying any code in `vigilant-memory`, read this file in full and cross-reference the binding specifications in `docs/`.

---

## 1. Authoritative Specification Index

All architectural decisions have been finalized and recorded in `docs/`:
- [`docs/DECISIONS.md`](file:///home/arachknight/Documents/Projects/Personal/vigilant-memory/docs/DECISIONS.md) — **14 Binding Architectural Decision Records (ADR-001 through ADR-014)**
- [`docs/PRD.md`](file:///home/arachknight/Documents/Projects/Personal/vigilant-memory/docs/PRD.md) — Product requirements, format boundaries, and performance budgets
- [`docs/ARCHITECTURE.md`](file:///home/arachknight/Documents/Projects/Personal/vigilant-memory/docs/ARCHITECTURE.md) — Custom EPUB engine, Web Workers, Service Worker, and module layout
- [`docs/DATABASE.md`](file:///home/arachknight/Documents/Projects/Personal/vigilant-memory/docs/DATABASE.md) — Local Dexie.js schema (`vigilant_memory_db`) and Supabase PostgreSQL DDL + RLS policies
- [`docs/SYNC_PROTOCOL.md`](file:///home/arachknight/Documents/Projects/Personal/vigilant-memory/docs/SYNC_PROTOCOL.md) — Transactional Outbox, Hybrid Logical Clocks (HLC), Server-Monotonic Cursor delta sync, and Whispersync resolution
- [`docs/SECURITY.md`](file:///home/arachknight/Documents/Projects/Personal/vigilant-memory/docs/SECURITY.md) — Threat model, ZIP bomb limits, canonical `DOMPurify` XHTML sanitization, and iframe sandbox CSP
- [`docs/UX_SPEC.md`](file:///home/arachknight/Documents/Projects/Personal/vigilant-memory/docs/UX_SPEC.md) — Themes, device-class typography profiles, gestures, keyboard shortcuts, and component flows
- [`docs/TESTING.md`](file:///home/arachknight/Documents/Projects/Personal/vigilant-memory/docs/TESTING.md) — Golden EPUB test corpus, Vitest unit/integration suites, and Playwright E2E acceptance gates
- [`docs/ROADMAP.md`](file:///home/arachknight/Documents/Projects/Personal/vigilant-memory/docs/ROADMAP.md) — 6-milestone dependency-ordered implementation sequence
- [`docs/IMPLEMENTATION.md`](file:///home/arachknight/Documents/Projects/Personal/vigilant-memory/docs/IMPLEMENTATION.md) — Concrete TypeScript implementations, `package.json`, `vite.config.ts`, and `src/sw.ts`

---

## 2. Non-Negotiable Architectural Rules (DO NOT VIOLATE)

1. **NO `epub.js` or `jszip` (`ADR-001`, `ADR-003`)**:
   - Never install or import `epubjs` or `jszip`. Use our custom lightweight TypeScript rendering engine (`src/engine/`) and `fflate` inside Web Workers.
2. **Sandboxed Same-Origin Iframe Isolation (`ADR-002`)**:
   - Every book chapter must render inside `<iframe sandbox="allow-same-origin" referrerpolicy="no-referrer">`.
   - **Never** add `allow-scripts`, `allow-popups`, `allow-forms`, or `allow-top-navigation` to the reader iframe.
3. **Import-Time Canonical Sanitization & Non-Mutating Highlights (`ADR-004`)**:
   - Sanitize and normalize (`node.normalize()`) XHTML once during import in `epub-import.worker.ts` before persisting to `book_resources` and generating `book_search_chunks`.
   - **Never** insert `<mark>` or wrapper `<span>` tags into the iframe DOM at runtime to render highlights or search matches. Always use the **CSS Custom Highlight API** (`CSS.highlights`) + bounding-rect hit-testing/SVG overlay (`src/engine/highlights.ts`).
4. **Dual-Anchor Text Addressing (`ADR-004`)**:
   - Every reading position, bookmark, highlight, search hit, and vocabulary context anchor must persist and resolve via the composite `TextAnchor` (`{ cfi, spineIndex, startCharOffset, endCharOffset, quote: { exact, prefix, suffix } }`) with the 3-tier resolution cascade (`CFI -> CharOffsets -> TextQuote`).
5. **Deterministic Content-Addressed Book Identity (`ADR-006`)**:
   - Always compute `fileHash` (`SHA-256` hex of raw `.epub` bytes) and derive `bookId` deterministically as a **UUID v5** of `fileHash` so offline imports of the same file on multiple devices converge idempotently.
6. **Strict State Boundary (`ADR-013`)**:
   - **Dexie.js (`useLiveQuery`)** is the single reactive source of truth for all persisted domain entities (`books`, `device_reading_states`, `annotations`, `collections`, `vocabulary_items`, `reading_sessions`, `user_preferences`).
   - **Zustand (`src/stores/`)** is strictly restricted to ephemeral UI state, sync progress, and active auth session state. Never mirror IndexedDB domain tables in Zustand arrays.
7. **Transactional Outbox + Server-Monotonic Cursor Sync (`ADR-008`)**:
   - Every local mutation to a synced table must write to the domain table and `sync_outbox` in a single ACID Dexie transaction stamped with a Hybrid Logical Clock (`hlc`).
   - Never use client wall-clock timestamps (`updated_at > last_sync_at`) for delta sync pulls; always pull deltas via PostgreSQL's monotonic `server_revision` sequence cursor.
   - Never silently auto-jump an open book's reading position when a remote device differs by $> 1$ Global Location ($\ge 1,500$ chars); always surface the non-destructive **Whispersync Banner** and push jumps onto the **Navigation Back-Stack**.

---

## 3. Development Workflow & Verification Standards

1. **Follow the 6-Milestone Sequence (`docs/ROADMAP.md`)**:
   - Complete and verify each milestone's exit gate before starting the next milestone.
2. **Test-First Verification**:
   - Every engine module (`unpacker.ts`, `opf-parser.ts`, `sanitizer.ts`, `indexer.ts`, `cfi.ts`, `heartbeat.ts`, `hlc.ts`, `lemmatizer.ts`) must have comprehensive Vitest unit tests running against the programmatic Golden EPUB Test Corpus (`tests/fixtures/`).
   - Run `npm run test` (Vitest) and `npm run build` (`tsc -b && vite build`) after every change to ensure zero TypeScript or runtime regressions.
