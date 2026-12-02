/// <reference lib="webworker" />
import { db } from './db/database';

declare let self: ServiceWorkerGlobalScope & { __WB_MANIFEST: { url: string; revision: string }[] };
declare const __SHELL_VERSION__: string;
const shellAssets = self.__WB_MANIFEST as { url: string; revision: string }[];
const shellCache = `dogear-shell-${__SHELL_VERSION__}`;
const shellPaths = new Set(shellAssets.map(entry => entry.url));

// Install sequentially: parallel fetch/decode of every lazy chunk can overwhelm old phones.
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(shellCache);
    for (const entry of shellAssets) {
      const response = await fetch(new Request(entry.url, { cache: 'reload' }));
      if (!response.ok) throw new Error(`Could not prepare offline asset: ${entry.url}`);
      await cache.put(entry.url, response);
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Another tab may still be reading with an older runtime. Keep its lazy chunks.
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.length <= 1) {
      for (const name of await caches.keys()) {
        if (name.startsWith('dogear-shell-') && name !== shellCache) await caches.delete(name);
      }
    }
    await self.clients.claim();
  })());
});

// A newer worker waits until the reader explicitly accepts the update.
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return;
  if (url.pathname.startsWith('/epub-res/')) {
    event.respondWith((async () => {
      try {
        const relative = decodeURIComponent(url.pathname.slice('/epub-res/'.length));
        const slash = relative.indexOf('/');
        if (slash < 1) return new Response('Bad EPUB resource URL', { status: 400 });
        const record = await db.book_resources.get([relative.slice(0, slash), relative.slice(slash + 1)]);
        if (!record) return new Response('Resource not found', { status: 404 });
        return new Response(record.data as BodyInit, { headers: {
          'Content-Type': record.mediaType,
          'Content-Length': String(record.byteLength),
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
          'Content-Security-Policy': "default-src 'none'; style-src 'self' 'unsafe-inline' blob: data:; img-src 'self' blob: data:; font-src 'self' blob: data:; media-src 'none'; script-src 'none'; connect-src 'none'; frame-ancestors 'self';",
        } });
      } catch {
        return new Response('Could not load EPUB resource', { status: 500 });
      }
    })());
    return;
  }
  // The catalog can change independently of app releases. Use its cached copy only offline.
  if (url.pathname === '/recommendations.json' && self.navigator.onLine) return;
  const path = url.pathname === '/index.html' ? '/' : url.pathname;
  if (shellPaths.has(path) || path.startsWith('/_next/static/')) {
    event.respondWith((async () => {
      const cached = await (await caches.open(shellCache)).match(path);
      if (cached) return cached;
      // Only immutable hashed assets may fall back to an older app generation.
      if (path.startsWith('/_next/static/')) {
        for (const name of await caches.keys()) {
          if (!name.startsWith('dogear-shell-') || name === shellCache) continue;
          const previous = await (await caches.open(name)).match(path);
          if (previous) return previous;
        }
      }
      return fetch(event.request);
    })());
  }
});
