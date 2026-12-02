# Testing Strategy & Acceptance Criteria (`docs/TESTING.md`)

> Production-build amendment (2026-11-30): retain Next.js static export, target Chrome 90/Safari 14, and use Tailwind 3.4 plus classic workers. See [PERFORMANCE.md](PERFORMANCE.md) for the active build, adaptive rendering, offline caching, and verification requirements. Earlier Vite configuration examples below are reference material.

## 1. Testing Philosophy & Verification Pyramid

Because **Dogear** implements a custom EPUB rendering engine (`ADR-001`), a custom Dual-Anchor CFI engine (`ADR-004`), and an offline-first Outbox + HLC synchronization protocol (`ADR-008`), automated deterministic verification is mandatory across three layers:

```mermaid
flowchart TB
    E2E["Layer 3: Playwright Multi-Context E2E Suite\n(Offline Airplane Mode, Multi-Device Whispersync, CSS Highlights, XSS Sandbox Verification)"]
    INT["Layer 2: Vitest + fake-indexeddb Integration Suite\n(Web Worker Import Pipeline, Outbox Push/Pull Convergence, Guest-to-Cloud Upgrade, Portable Backup/Restore)"]
    UNIT["Layer 1: Vitest Pure Unit & Property-Based Suite\n(CFI Parser/Generator Round-Trip, HLC Monotonicity, Lemmatizer, Heartbeat State Machine, OPF/NCX Parser)"]
    UNIT --> INT --> E2E
```

---

## 2. Golden EPUB Test Corpus (`tests/fixtures/epubs/`)

Before writing engine or UI code, the test suite builds a programmatic **Golden EPUB Fixture Generator** (`tests/fixtures/build-golden-epubs.ts` using `fflate`) that produces deterministic `.epub` binaries covering real-world and adversarial edge cases:

| Fixture ID | Specification & Edge Case Covered | Expected Outcome |
| :--- | :--- | :--- |
| `golden-epub2-alice.epub` | Reflowable EPUB 2.0.1 with `toc.ncx`, nested chapters, relative CSS (`../Styles/main.css`), embedded SVG cover, and JPEG illustrations. | Imports cleanly, extracts cover WebP, parses NCX hierarchy, computes Global Locations & search chunks. |
| `golden-epub3-scholar.epub` | Reflowable EPUB 3.3 with `nav.xhtml`, `epub:type="noteref"` inline footnotes, endnotes chapter, embedded WOFF2 font with IDPF XOR font obfuscation, and complex nested `<blockquote>` / `<code>` markup. | De-obfuscates font, renders inline footnote popovers without page jump, preserves CFI precision across nested elements. |
| `adversarial-xss.epub` | Contains `<script>window.parent.__XSS_EXECUTED=true</script>`, `<img src=x onerror="window.parent.__XSS_EXECUTED=true">`, `<svg onload="...">`, `<a href="javascript:...">`, and external tracking pixel `<img src="https://evil.example/beacon.gif">`. | Import sanitizer strips all script vectors and external beacons; `window.__XSS_EXECUTED` remains `undefined`; CSP blocks all external loads. |
| `adversarial-zipbomb.epub` | Archive containing a `../../etc/passwd` traversal entry and a 100KB zero-filled payload that expands beyond ratio/size limits. | Rejected inside `epub-import.worker.ts` with `EpubZipBombDetectedError` or `EpubPathTraversalError` before DOM parsing. |
| `unsupported-drm.epub` | Contains `META-INF/encryption.xml` with Adobe ADEPT (`http://ns.adobe.com/adept`) encrypted XHTML entries. | Rejected with `EpubDrmUnsupportedError` and clear user-facing diagnostic. |
| `unsupported-fxl.epub` | EPUB 3 with `<meta property="rendition:layout">pre-paginated</meta>`. | Rejected with `EpubFixedLayoutUnsupportedError` (`ADR-002`). |

---

## 3. Layer 1: Unit & Property-Based Tests (Vitest)

### 3.1 Custom EPUB CFI & Dual-Anchor Engine (`tests/unit/cfi.test.ts`)
- **Round-Trip Invariant**: For any random valid DOM `Range` generated inside `golden-epub2-alice` and `golden-epub3-scholar` (including single-character selections, cross-paragraph selections, and selections adjacent to inline `<em>`/`<strong>` tags):
  - `const anchor = rangeToTextAnchor(range, spineIndex, idref)`
  - `const resolved = textAnchorToRange(doc, anchor)`
  - Assert `resolved.toString() === range.toString()` and `resolved.startContainer === range.startContainer`.
- **Fallback Cascade Verification (`ADR-004`)**:
  - Corrupt `anchor.cfi` intentionally (e.g., `/6/99!/4/999:0`) and verify Tier 2 (`startCharOffset` / `endCharOffset`) resolves the exact `Range`.
  - Shift `startCharOffset` by `+250` characters (simulating a modified book edition) and verify Tier 3 (`quote.prefix + quote.exact + quote.suffix`) locates and restores the exact sentence `Range`.

### 3.2 Hybrid Logical Clock & Conflict Ordering (`tests/unit/hlc.test.ts`)
- Verify monotonic increment when wall-clock time is frozen or moves backward by 1 hour.
- Verify `hlcReceive` advances local clock ahead of a skewed remote clock (+24 hours in the future).
- Verify lexicographical string comparison (`hlcA > hlcB`) matches logical causal ordering across 10,000 generated events.

### 3.3 Page-Turn Heartbeat & Streak Engine (`tests/unit/heartbeat.test.ts`)
- Verify single-page dwell $> 120\text{s}$ without interaction caps active time at exactly `120s` and transitions to `PAUSED_IDLE` (`ADR-011`).
- Verify `document.hidden === true` immediately pauses time accumulation.
- Verify rapid page turns ($< 5\text{s}$ per page) increment `pagesTurned` but add `0` to `charactersRead` (skim guard).
- Verify sessions with total active duration $< 15\text{s}$ are discarded on close.
- Verify consecutive daily sessions stamped with `localDate` (`2026-11-15`, `2026-11-16`, `2026-11-17`) meeting `dailyGoalMinutes` compute `currentStreak = 3` regardless of subsequent IANA `timezone` changes.

### 3.4 Dictionary Morphological Lemmatizer (`tests/unit/lemmatizer.test.ts`)
- Verify regular inflections (*"philosophies"* → *"philosophy"*, *"running"* → *"run"*, *"walked"* → *"walk"*, *"happier"* → *"happy"*) and irregular forms (*"went"* → *"go"*, *"mice"* → *"mouse"*, *"better"* → *"good"*) resolve to their canonical WordNet headword lemma.

---

## 4. Layer 2: Local Database & Sync Integration Tests (`Vitest` + `fake-indexeddb`)

- **Transactional Outbox Coalescing (`tests/integration/outbox.test.ts`)**:
  - Perform 25 rapid page turns on a book while offline. Assert `device_reading_states` holds the 25th position and `sync_outbox` contains **exactly 1 coalesced outbox entry** for `[device_reading_states, key]`.
- **Two-Tier Deduplication (`tests/integration/dedup.test.ts`)**:
  - Import `golden-epub2-alice.epub` twice. Assert the second import returns `DUPLICATE_DETECTED (exact_hash)` with the identical deterministic UUID v5 `bookId`.
  - Modify a metadata comment inside `golden-epub2-alice.epub` (changing `fileHash` while keeping `dc:identifier` and `title + author` identical). Assert import returns `DUPLICATE_DETECTED (fuzzy_metadata)` and that choosing `replace_existing` migrates existing annotations via `TextQuote` anchoring.
- **Guest-to-Cloud Upgrade & Portable Backup (`tests/integration/backup-and-upgrade.test.ts`)**:
  - Populate a Guest library (`userId = 'local'`) with 2 books, 5 highlights, 3 vocabulary cards, and 2 reading sessions.
  - Run `upgradeGuestToAuthenticatedUser('user-uuid-123')` and assert all records and outbox entries are atomically re-keyed.
  - Export a full `.zip` backup, wipe IndexedDB completely, restore the `.zip` backup, and assert 100% bit-for-bit restoration of books, unpacked `book_resources`, annotations, vocabulary, and reading sessions.

---

## 5. Layer 3: End-to-End Playwright Acceptance Suite (`tests/e2e/`)

### 5.1 E2E-01: Zero-Account Offline Import, Pagination & Typography
1. Launch app, switch Playwright browser context to offline (`await context.setOffline(true)`).
2. Drag-and-drop `golden-epub3-scholar.epub` into the Library dropzone.
3. Verify book card appears with generated WebP cover thumbnail and total Global Locations badge.
4. Open book; verify `<iframe sandbox="allow-same-origin">` renders Chapter 1 via `/epub-res/{bookId}/...`.
5. Change font to `Atkinson Hyperlegible`, font size to `24px`, and theme to `OLED Black`. Verify chapter page count dynamically increases while the first visible sentence (`TextAnchor`) remains pinned in view.

### 5.2 E2E-02: Non-Mutating Highlights, Overlapping Ranges & Footnote Popovers
1. Select a sentence in Chapter 1 and create a `yellow` highlight with Markdown note `"**Key thesis**"`.
2. Select an overlapping range spanning the second half of the first highlight and the next sentence, and create a `blue` highlight.
3. Inspect the iframe DOM and assert **zero `<mark>` or injected wrapper elements** exist in `document.body` (`ADR-004`), and verify both highlights are registered in `CSS.highlights` and clickable via hit-testing.
4. Click an `epub:type="noteref"` footnote link `[1]` and assert the **Inline Footnote Popover** renders the note text without changing the current chapter or page.

### 5.3 E2E-03: Multi-Device Whispersync Conflict & Back-Stack Recovery
1. Open two isolated Playwright browser contexts (`deviceLaptop` and `devicePhone`) authenticated as the same test user.
2. On `deviceLaptop`, navigate to Chapter 4 (`Location 45`, `62%`).
3. On `devicePhone` (currently at Chapter 1, `Location 2`), trigger sync/open the book.
4. Assert `devicePhone` **does not silently jump**; assert the **Whispersync Banner** appears showing *"Last read on Laptop at Location 45 (62%)"*.
5. Click **`[Jump to Location 45]`**; assert viewport navigates to Chapter 4 (`Location 45`) and the footer displays **`[↩ Back to Loc 2]`**.
6. Click **`[↩ Back to Loc 2]`** and assert the reader returns to Chapter 1 (`Location 2`).

### 5.4 E2E-04: Security & XSS Isolation Verification
1. Import `adversarial-xss.epub` and navigate through all spine items.
2. Assert `await page.evaluate(() => (window as any).__XSS_EXECUTED)` is strictly `undefined`.
3. Assert zero outbound network requests were made to `evil.example`.
