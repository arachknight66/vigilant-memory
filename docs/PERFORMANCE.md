# Older-device performance

## Supported target and build

The approved optimization target is 5–7-year-old smartphones, Chrome 90 and Safari 14, while retaining the Next.js static export. This supersedes the Vite-only build examples in the original specifications. Vite remains a test/development reference, not the production build.

The production build is:

1. Compile classic import, search, and backup workers plus a development service worker.
2. Export Next.js into `out/` using the explicit Browserslist floor.
3. Hash exported shell assets and compile the production service worker against that manifest.
4. Emit `out/bundle-report.json` with raw and gzipped chunk sizes.

Tailwind 3.4 replaces Tailwind 4 because the latter requires newer CSS engines. Existing size, blur, shadow, radius, and outline utilities have compatibility aliases. The hand-authored styles include fallbacks for aspect ratio, dynamic viewport units, container queries, and color mixing. Workers use IIFEs, with a Babel destructuring pass for Safari 14's destructuring bug. Window and worker entrypoints install only the runtime fallbacks used by this app: secure UUID generation, array `.at`, `Object.hasOwn`, and abort checks. Import dialogs are upgraded on the actual element when native dialog methods are missing.

Actual browser compatibility must be tested, not inferred from a user-agent string. The older Chromium smoke runner supports `LEGACY_CHROMIUM_PATH` and an optional `LEGACY_PLAYWRIGHT_MODULE` for a runner compatible with archived browser versions. Physical Safari 14 testing remains required; current Playwright WebKit is not Safari 14.

## Rendering and data boundaries

`visualQuality: 'auto' | 'full' | 'light'` is a device-local Dexie preference in the additive version-3 `device_preferences` table. It is not synced or included in portable domain snapshots. Auto selects light when memory/CPU hints are missing, memory is at most 4 GB, CPU count is at most four, or data saving is enabled. Full/light overrides persist on this device. Reduced-motion preferences always apply.

Light mode replaces live backdrop blur with themed opaque surfaces and removes decorative entrance blur, staggered card motion, and expensive shadow transitions. Themes, custom imagery, font size, column count, illustrations, selection, and reading features remain available. No device identifier or performance telemetry is transmitted.

Top-level screens are demand loaded. Capable devices may prefetch the reader after the library settles; constrained devices do not. Lightweight reader drawers stay in the reader chunk so an already-open book retains its tools if the network disappears and a service worker is unavailable. Heavy search and archive engines remain in workers.

The shelf retains metadata summaries instead of full book records. Covers are fetched for mounted cards and their URLs revoked on cleanup. Grid/list rendering measures the actual workspace scroller and retains two viewports of overscan in either direction. Keyboard focus, responsive columns, list mode, filtering, sorting, and scroll restoration are preserved. Profile and storage views also use metadata projections. IndexedDB still decodes individual source records during cursor projection; summaries avoid retaining their spine/maps/cover blobs, without duplicating the authoritative domain table.

## Reading and background work

- Page movement captures a cheap canonical DOM range immediately. Anchor serialization and persistence settle afterward, with explicit flushing on hide, chapter transition, and exit. Resize uses that captured range to retain the sentence even before a deferred save.
- Canonical chapter text indexes and annotation ranges use weak document/body keys. Layout changes refresh geometry without wrapping text. Old browsers paint visible SVG rectangles for highlights and search matches.
- Location calculations live in a parser-free module so opening the reader does not import the worker-safe XML parser.
- Search requests have IDs, readiness/error messages, cancellation, release, and stale-result protection. The client terminates its worker on close/book switch. One book index is retained; cross-library scans use keyset batches of eight chapters and cancellation yields.
- All import entrypoints share a worker slot. They release it on termination, errors, cancellation, or worker construction failure.
- Backup/restore run in a dedicated worker. ZIP export reconstructs one book at a time into an incremental outer archive and returns a Blob. Restore inflates one nested EPUB at a time. The final output archive and input archive still require storage/memory proportional to their compressed size; this is not an unlimited streaming-to-disk exporter.
- Periodic sync does not start passes in hidden tabs. Existing sync requests and the outbox correctness protocol are preserved. Binary upload processing remains sequential.

## Offline lifecycle

The shell manifest covers exported JS/CSS (including lazy chunks), worker bundles, available bundled fonts, PNG/SVG icons, the web manifest, root HTML, and the small recommendation catalog. Recommendation EPUB binaries and remote account data are excluded. Installation fetches assets sequentially.

New workers wait for the existing update prompt. Acceptance is only offered outside the reader. Old hashed shell assets remain available to another open reader tab; obsolete generations are reclaimed during activation when no other window needs them. The online recommendation catalog bypasses shell caching so catalog updates are not coupled to application releases; offline uses the installed catalog. Downloaded EPUB resources continue to come from IndexedDB with restrictive CSP and no-store responses.

## Verification and remaining gates

Run:

```sh
npm run test
npm run build
npm run test:e2e
npm run test:performance
npm run test:legacy
```

`test:performance` uses six-times CPU throttling, a 1,000-book shelf, a 100,000-word search fixture, missing-platform-API simulation, real worker imports/backups, offline reload, page turning, SVG search highlighting, and repeated reader open/close cycles with post-GC document counts. It writes `low-end-metrics.json` under `test-results/`. Timing starts at the actual click and iframe render, excluding Playwright's actionability waiting. The benchmark does not represent a measured physical phone or every supported EPUB shape.

Older-device targets: offline library reload ≤2 s, downloaded book render ≤750 ms, same-chapter page response p95 ≤50 ms, warmed search ≤100 ms, and stable retained document counts after repeated reading cycles. Original stricter PRD budgets remain the goals for their original device cohort.

The initial interactive-library JS/CSS target remains **180 KiB gzipped**. The observed implementation is still above this target; bundle reports and browser measurements expose that gap rather than silently redefining the budget. Further reductions require work on the remaining Next.js/auth boot path. CI runs deterministic tests/build and browser flows; hosted-runner performance samples are uploaded separately because its CPU is not the physical-device acceptance baseline.

Known pre-existing sync conflict/cursor and canonical-sanitization audit findings are separate work. This optimization does not claim to repair those protocols. Full physical Safari 14/older-phone testing, a representative 500-annotation book benchmark, and complete security/performance corpus sign-off remain release gates.

### Recorded validation — 2026-11-30

- 108 Vitest tests passed across 30 files; production static export and type validation passed.
- Nine browser flows passed across desktop Chromium, mobile Chromium, and service-worker-blocked Chromium.
- Archived Chromium 90.0.4430.0 passed library, import dialog, classic EPUB worker, reader, worker search, and actual offline reload smoke checks.
- Six-times CPU throttling: 476 ms cached offline reload, 570 ms book render, 13–20 ms sampled page turns, 2–8 ms warmed search, and two retained documents both before and after five reader reopen cycles.
- Interactive-library startup assets: 272,333 bytes gzipped (about 266 KiB), above the 184,320-byte goal. This remains an open budget gap.
- The local WebKit binary cannot launch because host libraries are missing; no physical Safari 14 validation was performed. CI installs browser dependencies, but its current WebKit coverage still does not replace that older-device gate.
