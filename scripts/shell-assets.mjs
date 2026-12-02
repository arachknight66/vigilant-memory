import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';

/** Only immutable application assets; never include users' EPUBs or recommendation binaries. */
export async function collectShellAssets(root) {
  const entries = [];
  async function walk(directory) {
    for (const item of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, item.name);
      if (item.isDirectory()) { await walk(path); continue; }
      const name = relative(root, path).split(sep).join('/');
      const included = name === 'index.html' || name === 'manifest.json' || name === 'recommendations.json' ||
        (/^(?:_next\/static|workers|fonts|icons)\//.test(name) && /\.(?:js|css|woff2?|png|svg|ico)$/.test(name));
      if (!included) continue;
      const bytes = await readFile(path);
      entries.push({ url: name === 'index.html' ? '/' : `/${name}`, revision: createHash('sha256').update(bytes).digest('hex') });
    }
  }
  await walk(root);
  return entries.sort((a, b) => a.url.localeCompare(b.url));
}
