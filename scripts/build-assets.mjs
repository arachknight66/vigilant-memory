import { buildLegacyWorker } from './legacy-worker.mjs';

// Classic IIFEs work in Safari 14, which cannot start module workers.
for (const name of ['epub-import', 'search', 'backup']) {
  await buildLegacyWorker(`src/workers/${name}.worker.ts`, `public/workers/${name}.worker.js`);
}
await buildLegacyWorker('src/sw.ts', 'public/sw.js', { 'self.__WB_MANIFEST': '[]', __SHELL_VERSION__: '"development"' });
