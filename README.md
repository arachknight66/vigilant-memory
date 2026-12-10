<div align="center">

# Inglenook

**A warm, offline-first personal EPUB reader for your DRM-free library.**

Read offline by lamplight, pencil notes in the margins, and find your place waiting on any device.

[![Next.js](https://img.shields.io/badge/Next.js-15_Static_Export-000000?style=flat-square&logo=nextdotjs)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![IndexedDB](https://img.shields.io/badge/Storage-Dexie.js_%2F_IndexedDB-8B5CF6?style=flat-square)](https://dexie.org/)
[![Supabase](https://img.shields.io/badge/Optional_Sync-Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)

<br />

<img src="docs/screenshots/landing.png" alt="Inglenook landing page and interactive bookshelf" width="100%" />

</div>

---

## Why Inglenook?

Most web EPUB readers either wrap heavy, brittle third-party libraries, require cloud lock-in, or choke on older laptops and phones. Inglenook is engineered from first principles to feel like a quiet, dependable personal library:

| Pillar | What Makes Inglenook Different |
| :--- | :--- |
| **Offline-First & Private** | Your books, highlights, notes, and vocabulary live locally in **IndexedDB** (`Dexie.js`) with a Workbox Service Worker. Works completely offline with zero telemetry. |
| **Custom Sandboxed EPUB Engine** | Built without `epub.js` or `jszip`. Chapters are unpacked via `fflate`, sanitized once at import time (`DOMPurify`), and rendered inside script-free `<iframe sandbox="allow-same-origin">` frames. |
| **Non-Mutating Highlights** | Highlights and search matches use the **CSS Custom Highlight API** instead of injecting `<mark>` or `<span>` wrappers into book DOM—keeping pagination rock-solid. |
| **Resilient Text Anchoring** | Every reading position, bookmark, highlight, and vocabulary card is persisted via a 3-tier resolution cascade: **EPUB CFI → Character Offsets → TextQuote**. |
| **Non-Destructive Cloud Sync** | Optional Supabase sync powered by a **Transactional Outbox**, **Hybrid Logical Clocks (HLC)**, and server-monotonic cursors. When another device is further ahead, Inglenook shows a non-destructive **Whispersync Banner** instead of silently jumping your page. |
| **Fast on Older Hardware** | Heavy work (EPUB import, full-text `MiniSearch` indexing, and backup/restore) runs in dedicated **Web Workers**. Adaptive **Visual Quality** (`Automatic`, `Full`, `Light`) keeps animations and shelves smooth on low-end devices. |

---

## Product Tour

### Tactile Bookshelf & Curated Classics
Organize your DRM-free EPUBs across shelves (*All books*, *Reading*, *Want to read*, *Finished*), track your reading streak, and add curated public-domain classics in one click.

<img src="docs/screenshots/library.png" alt="Inglenook personal library and recommended classics shelf" width="100%" />

### Distraction-Free Reading
A clean, paginated two-column or single-column reading viewport with warm paper themes, custom typography, inline footnote popovers, built-in dictionary lookup with lemmatization, vocabulary flashcards, and instant full-text search.

<img src="docs/screenshots/reader.png" alt="Inglenook distraction-free EPUB reader" width="100%" />

### Make the Nook Yours
Switch between **Classic**, **Garden**, and **Midnight** presets, customize shelf slab materials, accent colors, reading paper tones, and custom bookshelf backgrounds—plus manage local storage quotas, full library backups, and visual quality settings.

<img src="docs/screenshots/settings.png" alt="Inglenook appearance and settings view" width="100%" />

---

## Key Features

* **EPUB 2 & EPUB 3 Support:** Deterministic content-addressed book identity (`SHA-256 → UUID v5`) so importing the same EPUB on multiple devices deduplicates cleanly.
* **Annotations & Margin Notes:** Multi-color highlights, bookmarks, and notes with an annotations drawer and navigation back-stack.
* **Dictionary & Vocabulary Builder:** Look up words while reading with built-in lemmatization, save terms with their surrounding book context, and review them in a flashcard quiz modal.
* **Full-Text Search:** Instant chapter-by-chapter search powered by `MiniSearch` inside a dedicated Web Worker.
* **Reading Analytics:** Passive reading heartbeat tracking, daily goals, streaks, and reading activity history.
* **Keyboard & Touch First:** Full keyboard shortcut support (`?` to view), touch tap zones, and responsive mobile layouts.
* **Portable Backups:** Export and restore your entire library and reading state without depending on any cloud provider.

---

## Architecture & Engineering

Inglenook is built as a static-exported Next.js 15 + React 19 application (`out/`) with strict architectural boundaries documented in `docs/`:

* [Architecture Overview](docs/ARCHITECTURE.md) — Custom EPUB engine, Web Workers, Service Worker, and module layout
* [Architectural Decisions (ADR-001 – ADR-014)](docs/DECISIONS.md) — Binding design choices and trade-offs
* [Sync Protocol](docs/SYNC_PROTOCOL.md) — Transactional Outbox, HLCs, server-monotonic cursors, and Whispersync resolution
* [Security Model](docs/SECURITY.md) — ZIP bomb limits, canonical XHTML sanitization, and iframe sandbox CSP
* [Older-Device Performance](docs/PERFORMANCE.md) — Visual quality tiers, shelf virtualization, and throttled-device benchmarks
* [Testing Strategy](docs/TESTING.md) — Golden EPUB corpus, Vitest suites, and Playwright E2E gates

---

## Getting Started

```sh
npm ci
npm run dev
```

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Build worker/SW assets and start the Next.js dev server |
| `npm run build` | Build workers, static export to `out/`, finalize SW precache, and generate bundle report |
| `npm run test` | Run Vitest unit & integration test suites |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run test:e2e` | Run Playwright E2E tests across Chromium, Mobile Chromium, WebKit, and offline modes |
| `npm run test:performance` | Run throttled low-end device performance benchmarks against `out/` |

Production files are exported to `out/`. Serve `out/` over HTTPS (or `localhost`), as Service Workers require a secure context.

### Optional Cloud Sync (Self-Hosting)
Inglenook works out of the box with local storage. To enable multi-device sync with your own Supabase project, set:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

You can also configure custom Supabase credentials directly inside the app under **Sign In → Self-Host / Custom Supabase Credentials**.
