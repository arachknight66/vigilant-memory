import { buildLegacyWorker } from './legacy-worker.mjs';
import { createHash } from 'node:crypto';
import { collectShellAssets } from './shell-assets.mjs';

const entries = await collectShellAssets('out');
if (!entries.some(entry => entry.url === '/')) throw new Error('Static export is missing index.html');
const version = createHash('sha256').update(JSON.stringify(entries)).digest('hex').slice(0, 16);
await buildLegacyWorker('src/sw.ts', 'out/sw.js', {
  'self.__WB_MANIFEST': JSON.stringify(entries), __SHELL_VERSION__: JSON.stringify(version),
});
console.log(`Offline shell: ${entries.length} versioned assets; recommendation EPUBs excluded.`);
