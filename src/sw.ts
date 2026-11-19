/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { clientsClaim } from 'workbox-core';
import { db } from './db/database';

declare let self: ServiceWorkerGlobalScope;

// Immediately activate new service worker and take control of all active tabs
self.skipWaiting();
clientsClaim();

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Intercept /epub-res/{bookId}/{...path} and serve directly from IndexedDB book_resources (ADR-003)
registerRoute(
  ({ url }) => url.pathname.startsWith('/epub-res/'),
  async ({ url }) => {
    try {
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

      return new Response(record.data as BodyInit, {
        status: 200,
        headers: {
          'Content-Type': record.mediaType,
          'Content-Length': String(record.byteLength),
          'Cache-Control': 'private, max-age=3600',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy':
            "default-src 'none'; style-src 'self' 'unsafe-inline' blob: data:; img-src 'self' blob: data:; font-src 'self' blob: data:; script-src 'none'; connect-src 'none'; frame-ancestors 'self';",
        },
      });
    } catch (err) {
      return new Response(`Error loading resource: ${(err as Error).message}`, { status: 500 });
    }
  },
);
