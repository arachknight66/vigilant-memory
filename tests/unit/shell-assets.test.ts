// @vitest-environment node
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { collectShellAssets } from '../../scripts/shell-assets.mjs';

it('versions lazy app chunks and workers without caching recommendation EPUBs', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dogear-shell-'));
  try {
    for (const name of ['_next/static/chunks', 'workers', 'recommendations', 'fonts']) await mkdir(join(root, name), { recursive: true });
    await writeFile(join(root, 'index.html'), '<html>offline</html>');
    await writeFile(join(root, '_next/static/chunks/reader.js'), 'reader');
    await writeFile(join(root, 'workers/search.worker.js'), 'search');
    await writeFile(join(root, 'recommendations/sample.epub'), 'large book');
    await writeFile(join(root, 'fonts/reader.woff2'), 'font');
    const assets = await collectShellAssets(root);
    expect(assets.map(entry => entry.url)).toEqual(['/', '/_next/static/chunks/reader.js', '/fonts/reader.woff2', '/workers/search.worker.js']);
    await writeFile(join(root, '_next/static/chunks/reader.js'), 'new reader');
    const changed = await collectShellAssets(root);
    expect(changed[1].revision).not.toBe(assets[1].revision);
  } finally { await rm(root, { recursive: true }); }
});
