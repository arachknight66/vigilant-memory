# Detailed Implementation Specification (`docs/IMPLEMENTATION.md`)

> Production-build amendment (2026-11-30): retain Next.js static export, target Chrome 90/Safari 14, and use Tailwind 3.4 plus classic workers. See [PERFORMANCE.md](PERFORMANCE.md) for the active build, adaptive rendering, offline caching, and verification requirements. Earlier Vite configuration examples below are reference material.

This document provides the concrete implementation blueprint—exact dependency versions, Vite/Workbox configuration, core algorithmic implementations for UUID v5 identity, EPUB CFI generation/resolution, Service Worker `/epub-res/` streaming, CSS multi-column geometry, and non-mutating CSS Custom Highlight rendering—so coding agents can execute Milestones 1 through 6 without ambiguity.

---

## 1. Exact Dependency Manifest (`package.json`)

Do **not** install `epubjs` or `jszip` (`ADR-001`, `ADR-003`). Use `fflate` for fast, lightweight Web Worker ZIP decompression/compression and `dompurify` + `linkedom` (for worker-compatible DOM parsing during import sanitization).

```json
{
  "name": "vigilant-memory",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "lint": "eslint ."
  },
  "dependencies": {
    "@supabase/supabase-js": "^2.49.1",
    "dexie": "^4.0.11",
    "dexie-react-hooks": "^1.1.7",
    "dompurify": "^3.2.4",
    "fflate": "^0.8.2",
    "linkedom": "^0.18.9",
    "lucide-react": "^0.475.0",
    "minisearch": "^7.1.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "react-markdown": "^9.0.3",
    "zustand": "^5.0.3"
  },
  "devDependencies": {
    "@playwright/test": "^1.50.1",
    "@tailwindcss/vite": "^4.0.6",
    "@types/dompurify": "^3.0.5",
    "@types/node": "^22.13.4",
    "@types/react": "^19.0.8",
    "@types/react-dom": "^19.0.3",
    "@vitejs/plugin-react": "^4.3.4",
    "fake-indexeddb": "^6.0.0",
    "tailwindcss": "^4.0.6",
    "typescript": "~5.7.3",
    "vite": "^6.1.0",
    "vite-plugin-pwa": "^0.21.1",
    "vitest": "^3.0.5",
    "workbox-core": "^7.3.0",
    "workbox-precaching": "^7.3.0",
    "workbox-routing": "^7.3.0"
  }
}
```

---

## 2. Vite & Custom Service Worker Configuration (`vite.config.ts` & `src/sw.ts`)

### 2.1 `vite.config.ts` (`ADR-014`)
```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: 'auto',
      manifest: {
        name: 'Dogear',
        short_name: 'Dogear',
        description: 'Offline-first personal EPUB reader with cross-device Whispersync',
        theme_color: '#F4ECD8',
        background_color: '#F4ECD8',
        display: 'standalone',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}']
      },
      devOptions: {
        enabled: true,
        type: 'module'
      }
    })
  ],
  worker: {
    format: 'es'
  }
});
```

### 2.2 Custom Service Worker Virtual Resource Handler (`src/sw.ts`) (`ADR-003`)
```ts
/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { db } from './db/database';

declare let self: ServiceWorkerGlobalScope;

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Intercept /epub-res/{bookId}/{...path} and serve directly from IndexedDB book_resources
registerRoute(
  ({ url }) => url.pathname.startsWith('/epub-res/'),
  async ({ url }) => {
    const relative = decodeURIComponent(url.pathname.slice('/epub-res/'.length));
    const slashIdx = relative.indexOf('/');
    if (slashIdx === -1) {
      return new Response('Bad EPUB resource URL', { status: 400 });
    }
    const bookId = relative.slice(0, slashIdx);
    const assetPath = relative.slice(slashIdx + 1);

    const record = await db.book_resources.get([bookId, assetPath]);
    if (!record) {
      return new Response('Resource not found', { status: 404 });
    }

    return new Response(record.data, {
      status: 200,
      headers: {
        'Content-Type': record.mediaType,
        'Content-Length': String(record.byteLength),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          "default-src 'none'; style-src 'self' 'unsafe-inline' blob: data:; img-src 'self' blob: data:; font-src 'self' blob: data:; script-src 'none'; connect-src 'none'; frame-ancestors 'self';"
      }
    });
  }
);
```

---

## 3. Core Algorithmic Implementations

### 3.1 Deterministic Content-Addressed Book Identity (`src/engine/unpacker.ts`) (`ADR-006`)
Computes `fileHash` (SHA-256 hex) and deterministic UUID v5 `bookId` using standard Web Crypto (`crypto.subtle`):

```ts
// Project-fixed namespace UUID for deterministic EPUB UUID v5 generation
const EPUB_UUID_NAMESPACE_BYTES = new Uint8Array([
  0x6b, 0xa7, 0xb8, 0x10, 0x9d, 0xad, 0x11, 0xd1,
  0x80, 0xb4, 0x00, 0xc0, 0x4f, 0xd4, 0x30, 0xc8
]);

export async function computeFileHashAndBookId(buffer: ArrayBuffer): Promise<{
  fileHash: string;
  bookId: string;
}> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashBytes = new Uint8Array(hashBuffer);
  const fileHash = Array.from(hashBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  // UUID v5 (SHA-1 of namespaceBytes + nameBytes)
  const nameBytes = new TextEncoder().encode(fileHash);
  const combined = new Uint8Array(EPUB_UUID_NAMESPACE_BYTES.length + nameBytes.length);
  combined.set(EPUB_UUID_NAMESPACE_BYTES, 0);
  combined.set(nameBytes, EPUB_UUID_NAMESPACE_BYTES.length);

  const sha1Buffer = await crypto.subtle.digest('SHA-1', combined);
  const v5 = new Uint8Array(sha1Buffer.slice(0, 16));
  v5[6] = (v5[6] & 0x0f) | 0x50; // Version 5
  v5[8] = (v5[8] & 0x3f) | 0x80; // RFC 4122 Variant

  const hex = Array.from(v5).map((b) => b.toString(16).padStart(2, '0')).join('');
  const bookId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;

  return { fileHash, bookId };
}
```

### 3.2 Dual-Anchor EPUB CFI Generator & 3-Tier Resolver (`src/engine/cfi.ts`) (`ADR-004`)

#### A. Generating a Canonical `TextAnchor` from a DOM `Range`
```ts
export function rangeToTextAnchor(
  doc: Document,
  range: Range,
  spineIndex: number,
  spineIdref: string
): TextAnchor {
  const spineStep = `/6/${2 * (spineIndex + 1)}[${escapeCfiAssertion(spineIdref)}]!`;
  const startPath = nodeOffsetToCfiPath(doc.documentElement, range.startContainer, range.startOffset);
  const endPath = range.collapsed
    ? startPath
    : nodeOffsetToCfiPath(doc.documentElement, range.endContainer, range.endOffset);

  const cfi = range.collapsed
    ? `epubcfi(${spineStep}${startPath})`
    : formatRangeCfi(spineStep, startPath, endPath);

  const { startCharOffset, endCharOffset, fullText } = computeCharOffsets(doc.body, range);
  const exact = range.collapsed
    ? fullText.slice(startCharOffset, startCharOffset + 96)
    : fullText.slice(startCharOffset, endCharOffset).slice(0, 512);
  const prefix = fullText.slice(Math.max(0, startCharOffset - 32), startCharOffset);
  const suffix = fullText.slice(
    range.collapsed ? startCharOffset + exact.length : endCharOffset,
    (range.collapsed ? startCharOffset + exact.length : endCharOffset) + 32
  );

  return {
    cfi,
    spineIndex,
    startCharOffset,
    endCharOffset,
    quote: { exact, prefix, suffix }
  };
}

function nodeOffsetToCfiPath(root: Element, targetNode: Node, offset: number): string {
  const steps: string[] = [];
  let curr: Node | null = targetNode;

  if (curr.nodeType === Node.TEXT_NODE) {
    const parent = curr.parentNode!;
    let textPosition = 1;
    for (let i = 0; i < parent.childNodes.length; i++) {
      const sibling = parent.childNodes[i];
      if (sibling === curr) break;
      if (sibling.nodeType === Node.ELEMENT_NODE) {
        textPosition += 2;
      }
    }
    steps.unshift(`/${textPosition}:${offset}`);
    curr = parent;
  } else if (curr.nodeType === Node.ELEMENT_NODE && offset > 0) {
    // Point anchor pointing at element child index
    steps.unshift(`/${2 * offset}`);
  }

  while (curr && curr !== root && curr.parentElement) {
    const parent = curr.parentElement;
    const elementIndex = Array.from(parent.children).indexOf(curr as Element);
    const idAttr = (curr as Element).id ? `[${escapeCfiAssertion((curr as Element).id)}]` : '';
    steps.unshift(`/${2 * (elementIndex + 1)}${idAttr}`);
    curr = parent;
  }

  return steps.join('');
}
```

#### B. Resolving a `TextAnchor` back to a DOM `Range` (3-Tier Cascade)
```ts
export function textAnchorToRange(doc: Document, anchor: TextAnchor): Range | null {
  // Tier 1: Canonical EPUB CFI resolution
  const cfiRange = tryResolveCfiToRange(doc, anchor.cfi);
  if (cfiRange) {
    const isRangeAnchor = anchor.endCharOffset > anchor.startCharOffset;
    if (!isRangeAnchor || normalizeWs(cfiRange.toString()).startsWith(normalizeWs(anchor.quote.exact).slice(0, 64))) {
      return cfiRange;
    }
  }

  // Tier 2: Character offset resolution in canonical body.textContent
  const offsetRange = tryResolveCharOffsetsToRange(doc.body, anchor.startCharOffset, anchor.endCharOffset);
  if (offsetRange) {
    const isRangeAnchor = anchor.endCharOffset > anchor.startCharOffset;
    if (!isRangeAnchor || normalizeWs(offsetRange.toString()).startsWith(normalizeWs(anchor.quote.exact).slice(0, 64))) {
      return offsetRange;
    }
  }

  // Tier 3: TextQuote context match (prefix + exact + suffix)
  const fullText = doc.body.textContent ?? '';
  const matchedSpan = findBestQuoteMatch(fullText, anchor.quote, anchor.startCharOffset);
  if (matchedSpan) {
    return tryResolveCharOffsetsToRange(doc.body, matchedSpan.start, matchedSpan.end);
  }

  return cfiRange ?? offsetRange;
}
```

### 3.3 Non-Mutating CSS Custom Highlight Renderer (`src/engine/highlights.ts`) (`ADR-004`)
```ts
const HIGHLIGHT_COLORS = ['yellow', 'green', 'blue', 'pink', 'purple'] as const;

export function syncChapterHighlights(
  iframeWin: Window & typeof globalThis,
  iframeDoc: Document,
  annotations: AnnotationRecord[],
  activeSearchAnchor?: TextAnchor | null
): Map<string, { annotation: AnnotationRecord; rects: DOMRect[] }> {
  const hitMap = new Map<string, { annotation: AnnotationRecord; rects: DOMRect[] }>();
  const colorRanges: Record<string, Range[]> = {
    yellow: [], green: [], blue: [], pink: [], purple: []
  };

  for (const ann of annotations) {
    if (ann.deletedAt || ann.type === 'bookmark' || !ann.color) continue;
    const range = textAnchorToRange(iframeDoc, ann.anchor);
    if (!range) continue;
    colorRanges[ann.color]?.push(range);
    hitMap.set(ann.id, {
      annotation: ann,
      rects: Array.from(range.getClientRects())
    });
  }

  // Register via CSS Custom Highlight API when supported
  if ('CSS' in iframeWin && 'highlights' in iframeWin.CSS) {
    for (const color of HIGHLIGHT_COLORS) {
      const regName = `hl-${color}`;
      if (colorRanges[color].length > 0) {
        const highlight = new (iframeWin as any).Highlight(...colorRanges[color]);
        (iframeWin.CSS as any).highlights.set(regName, highlight);
      } else {
        (iframeWin.CSS as any).highlights.delete(regName);
      }
    }

    if (activeSearchAnchor) {
      const searchRange = textAnchorToRange(iframeDoc, activeSearchAnchor);
      if (searchRange) {
        (iframeWin.CSS as any).highlights.set(
          'hl-search-match',
          new (iframeWin as any).Highlight(searchRange)
        );
      }
    } else {
      (iframeWin.CSS as any).highlights.delete('hl-search-match');
    }
  }

  return hitMap;
}
```

### 3.4 Page-Turn Heartbeat & Idle/Skim Guard State Machine (`src/engine/heartbeat.ts`) (`ADR-011`)
```ts
export class ReadingHeartbeatTracker {
  private static readonly MAX_PAGE_DWELL_SECONDS = 120;
  private static readonly MIN_PAGE_DWELL_FOR_CHARS_SECONDS = 5;
  private static readonly MIN_SESSION_DURATION_SECONDS = 15;

  private sessionId = crypto.randomUUID();
  private startedAtIso = new Date().toISOString();
  private localDate = formatLocalDateYYYYMMDD(new Date());
  private timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  private lastPageEnterMs: number = performance.now();
  private currentPageCharCount = 0;
  private isPaused = false;

  public activeDurationSeconds = 0;
  public pagesTurned = 0;
  public charactersRead = 0;

  public onPageSettled(newPageVisibleChars: number, nowMs = performance.now()): void {
    this.flushCurrentPageDwell(nowMs, true);
    this.currentPageCharCount = newPageVisibleChars;
    this.lastPageEnterMs = nowMs;
  }

  public onVisibilityChanged(isHidden: boolean, nowMs = performance.now()): void {
    if (isHidden && !this.isPaused) {
      this.flushCurrentPageDwell(nowMs, false);
      this.isPaused = true;
    } else if (!isHidden && this.isPaused) {
      this.isPaused = false;
      this.lastPageEnterMs = nowMs;
    }
  }

  private flushCurrentPageDwell(nowMs: number, countAsPageTurn: boolean): void {
    if (this.isPaused) return;
    const rawElapsedSec = Math.max(0, (nowMs - this.lastPageEnterMs) / 1000);
    const creditedSec = Math.min(rawElapsedSec, ReadingHeartbeatTracker.MAX_PAGE_DWELL_SECONDS);

    this.activeDurationSeconds += Math.round(creditedSec);
    if (countAsPageTurn) {
      this.pagesTurned += 1;
    }
    if (rawElapsedSec >= ReadingHeartbeatTracker.MIN_PAGE_DWELL_FOR_CHARS_SECONDS) {
      this.charactersRead += this.currentPageCharCount;
    }
  }

  public finalizeSession(
    userId: string,
    bookId: string,
    deviceId: string,
    startGlobalLocation: number,
    endGlobalLocation: number,
    nowMs = performance.now()
  ): ReadingSessionRecord | null {
    this.flushCurrentPageDwell(nowMs, false);
    if (this.activeDurationSeconds < ReadingHeartbeatTracker.MIN_SESSION_DURATION_SECONDS) {
      return null; // Discard transient micro-sessions (< 15s)
    }
    return {
      id: this.sessionId,
      userId,
      bookId,
      deviceId,
      startedAt: this.startedAtIso,
      endedAt: new Date().toISOString(),
      localDate: this.localDate,
      timezone: this.timezone,
      activeDurationSeconds: this.activeDurationSeconds,
      pagesTurned: this.pagesTurned,
      charactersRead: this.charactersRead,
      wordsRead: Math.round(this.charactersRead / 5),
      startGlobalLocation,
      endGlobalLocation
    };
  }
}
```
