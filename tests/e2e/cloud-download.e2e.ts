import { expect, test } from '@playwright/test';
import { buildGoldenEpub2Alice } from '../fixtures/build-golden-epubs';

test('a cloud-only shelf book retries a failed download and opens its chapter', async ({ page }) => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const bytes = Array.from(buildGoldenEpub2Alice());
  const backend = 'https://vm-test.supabase.co';
  await page.addInitScript(({ userId, backend }) => {
    localStorage.setItem('vigilant_supabase_url', backend);
    localStorage.setItem('vigilant_supabase_anon_key', 'fixture-key');
    localStorage.setItem('sb-vm-test-auth-token', JSON.stringify({
      access_token: 'fixture-token',
      refresh_token: 'fixture-refresh-token',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: userId, email: 'reader@example.test' },
    }));
  }, { userId, backend });
  let downloads = 0;
  await page.route(`${backend}/**`, async (route) => {
    const headers = { 'access-control-allow-origin': '*' };
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/storage/v1/object/')) {
      downloads++;
      if (downloads === 1) {
        await route.fulfill({ status: 404, headers, json: { message: 'Book temporarily unavailable' } });
      } else {
        await route.fulfill({ headers, contentType: 'application/epub+zip', body: Buffer.from(bytes) });
      }
      return;
    }
    await route.fulfill({ headers, json: [] });
  });

  await page.goto('/#library');
  await expect(page.getByRole('heading', { name: 'Books', exact: true })).toBeVisible();
  await page.evaluate(async ({ bytes, userId }) => {
    const worker = new Worker('/workers/epub-import.worker.js', { type: 'module' });
    const bookId = await new Promise<string>((resolve, reject) => {
      worker.onerror = reject;
      worker.onmessage = ({ data }) => {
        if (data.type === 'IMPORT_SUCCESS') resolve(data.bookId);
        if (data.type === 'IMPORT_ERROR') reject(new Error(data.message));
      };
      worker.postMessage({
        type: 'IMPORT_EPUB_BUFFER', requestId: 'fixture', userId,
        fileName: 'alice.epub', buffer: Uint8Array.from(bytes).buffer,
      });
    }).finally(() => worker.terminate());

    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('vigilant_memory_db');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['books', 'book_resources', 'book_search_chunks', 'pending_uploads', 'sync_outbox'], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      for (const name of ['book_resources', 'book_search_chunks', 'pending_uploads', 'sync_outbox']) {
        tx.objectStore(name).clear();
      }
      const books = tx.objectStore('books');
      const request = books.get(bookId);
      request.onsuccess = () => books.put({
        ...request.result, isDownloaded: false, cloudSyncStatus: 'synced',
        epubStoragePath: `${userId}/${bookId}.epub`,
      });
    }).finally(() => db.close());
  }, { bytes, userId });
  await page.reload();
  await page.getByRole("img", { name: "Alice's Adventures in Wonderland" }).click();
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.frameLocator('iframe[title="EPUB Chapter Viewport"]').getByText('Chapter I: Down the Rabbit-Hole')).toBeVisible();
  const chapter = page.frameLocator('iframe[title="EPUB Chapter Viewport"]');
  expect(await chapter.locator('html').evaluate((html) => html.baseURI)).toContain('/epub-res/');
  await expect.poll(() => chapter.locator('link[rel="stylesheet"]').evaluate((link) =>
    Boolean((link as HTMLLinkElement).sheet),
  )).toBe(true);
  expect(downloads).toBe(2);
});
