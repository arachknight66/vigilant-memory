// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { transform } from 'esbuild';

it('preserves old shell generations and serves their lazy chunks to an existing reader tab', async () => {
  const source = (await readFile('src/sw.ts', 'utf8')).replace("import { db } from './db/database';", '');
  const compiled = await transform(source, { loader: 'ts', target: 'es2020' });
  const listeners: Record<string, (event: any) => void> = {};
  const oldAsset = new Response('old-reader-chunk');
  const caches = {
    keys: async () => ['dogear-shell-old', 'dogear-shell-new'],
    delete: vi.fn(),
    open: async (name: string) => ({ match: async (path: string) => name === 'dogear-shell-old' && path === '/_next/static/old.js' ? oldAsset : undefined }),
  };
  const self = {
    __WB_MANIFEST: [], location: { origin: 'https://reader.test' },
    clients: { matchAll: async () => [{ id: 'library' }, { id: 'reader' }], claim: vi.fn() },
    addEventListener: (name: string, handler: (event: any) => void) => { listeners[name] = handler; },
  };
  runInNewContext(compiled.code, { self, caches, __SHELL_VERSION__: 'new', URL, Response, Request, fetch: vi.fn() });
  let activation: Promise<void> = Promise.resolve();
  listeners.activate({ waitUntil: (promise: Promise<void>) => { activation = promise; } });
  await activation;
  expect(caches.delete).not.toHaveBeenCalled();
  let response: Promise<Response> = Promise.resolve(new Response());
  listeners.fetch({ request: new Request('https://reader.test/_next/static/old.js'), respondWith: (promise: Promise<Response>) => { response = promise; } });
  expect(await (await response).text()).toBe('old-reader-chunk');
});
