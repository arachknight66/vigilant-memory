import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { expect, test } from '@playwright/test';
import { buildGoldenEpub2Alice } from '../fixtures/build-golden-epubs';

test('a cloud-only shelf book retries, opens, and turns pages', async ({ page, hasTouch, context, serviceWorkers }) => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const archive = unzipSync(buildGoldenEpub2Alice());
  const chapterPath = 'OEBPS/Text/chapter1.xhtml';
  const paragraphs = Array.from({ length: 80 }, (_, index) =>
    `<p>Alice followed the rabbit through the garden. She paused by the hedge and counted ${index} white flowers before continuing down the path.</p>`,
  ).join('');
  archive[chapterPath] = strToU8(strFromU8(archive[chapterPath]).replace('</body>', paragraphs + '<img src="../Images/cover.jpg" alt="Chapter illustration"/></body>'));
  const styles = 'OEBPS/Styles/main.css';
  archive[styles] = strToU8(strFromU8(archive[styles]) + '\nbody { max-width: 36rem; width: 100%; }');
  const bytes = Array.from(zipSync(archive));
  const backend = 'https://vm-test.supabase.co';
  await page.addInitScript(({ userId, backend }) => {
    localStorage.setItem('vigilant_supabase_url', backend);
    localStorage.setItem('vigilant_supabase_anon_key', 'fixture-key');
    localStorage.setItem(`dogear-setup:${userId}`, 'done');
    localStorage.setItem('dogear-reading-sounds', 'on');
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
  await expect(page.getByRole('button', { name: 'Search Library', exact: true })).toBeVisible();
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
  await page.goto('/#profile');
  await expect(page.getByRole('heading', { name: 'My profile' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Product Tour' })).toHaveCount(0);
  await expect(page.getByText('reader@example.test', { exact: true }).last()).toBeVisible();
  await page.getByRole('button', { name: 'Add your name' }).click();
  await page.getByLabel('Your name').fill('Maya');
  await page.getByRole('button', { name: 'Save name' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Maya' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Library backups' })).toHaveCount(0);
  await page.goto('/#settings');
  await page.getByText('Advanced settings', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Library backups' })).toBeVisible();
  await expect(page.getByText('Connected to Supabase', { exact: true })).toBeHidden();
  await expect(page.getByRole('switch', { name: 'Reading sounds' })).toHaveCount(0);
  await page.evaluate(() => {
    const original = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const count = Number(document.documentElement.dataset.paperSounds ?? 0);
      document.documentElement.dataset.paperSounds = String(count + 1);
      return original.apply(this, args);
    };
  });
  await page.goto('/#library');
  const shelf = page.locator('.dogear-shelf-row').first();
  await expect(shelf).toBeVisible();
  const shelfPosition = (await shelf.boundingBox())?.y;
  const importButton = page.getByRole('button', { name: 'Add a book', exact: true });
  await importButton.click();
  const importDialog = page.getByRole('dialog', { name: 'Add a book' });
  await expect(importDialog.getByRole('button', { name: 'Choose EPUB' })).toBeVisible();
  expect((await shelf.boundingBox())?.y).toBe(shelfPosition);
  await importDialog.locator('input[type="file"]').setInputFiles({
    name: 'invalid.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Not an EPUB'),
  });
  await expect(importDialog.getByRole('alert')).toContainText('.epub');
  await page.keyboard.press('Escape');
  await expect(importDialog).toBeHidden();
  await expect(importButton).toBeFocused();
  await page.getByRole("img", { name: "Alice's Adventures in Wonderland" }).click();
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.frameLocator('iframe[title="EPUB Chapter Viewport"]').getByText('Chapter I: Down the Rabbit-Hole')).toBeVisible();
  const chapter = page.frameLocator('iframe[title="EPUB Chapter Viewport"]');
  await expect.poll(() => chapter.locator('link[rel="stylesheet"]').evaluate((link) =>
    Boolean((link as HTMLLinkElement).sheet),
  )).toBe(true);
  const viewport = page.locator('iframe[title="EPUB Chapter Viewport"]');
  const bounds = await viewport.boundingBox();
  if (!bounds) throw new Error('Reader viewport is missing');
  if (!hasTouch) await chapter.getByText('Chapter I: Down the Rabbit-Hole', { exact: true }).click();
  let currentBounds = bounds;
  const nextPage = () => hasTouch
    ? page.touchscreen.tap(currentBounds.x + currentBounds.width * 0.92, currentBounds.y + currentBounds.height * 0.5)
    : page.keyboard.press('ArrowRight');
  const visiblePassages = () => chapter.locator('html').evaluate((html) => {
    const doc = html.ownerDocument;
    return [...doc.querySelectorAll('p')].filter((paragraph) => {
      const bounds = paragraph.getBoundingClientRect();
      // A paragraph may continue across pages, so count any part on screen.
      return bounds.right > 1 && bounds.left < html.clientWidth - 1 && bounds.bottom > 0 && bounds.top < html.clientHeight;
    }).map((paragraph) => paragraph.textContent);
  });
  if (serviceWorkers === 'block') await context.setOffline(true);
  const textBleedsIntoEdges = () => chapter.locator('body').evaluate((body) => {
    const doc = body.ownerDocument;
    const width = doc.documentElement.clientWidth;
    const walker = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    const range = doc.createRange();
    while (walker.nextNode()) {
      if (!walker.currentNode.textContent?.trim()) continue;
      range.selectNodeContents(walker.currentNode);
      if (Array.from(range.getClientRects()).some(({ left, right }) =>
        (left < 10 && right > 0) || (left < width && right > width - 10),
      )) return true;
    }
    return false;
  });
  const firstPassages = await visiblePassages();
  expect(firstPassages.length).toBeGreaterThan(0);
  await nextPage();
  await expect.poll(visiblePassages).not.toEqual(firstPassages);
  await expect(page.locator('html')).not.toHaveAttribute('data-paper-sounds', /.+/);
  expect(await textBleedsIntoEdges()).toBe(false);
  if (hasTouch) {
    const original = page.viewportSize()!;
    const beforeResize = await visiblePassages();
    await page.setViewportSize({ width: original.height, height: original.width });
    await expect.poll(async () => (await visiblePassages()).some((passage) => beforeResize.includes(passage))).toBe(true);
    await page.setViewportSize(original);
    await expect.poll(async () => (await visiblePassages()).some((passage) => beforeResize.includes(passage))).toBe(true);
    currentBounds = (await viewport.boundingBox())!;
  }
  for (let turn = 0; turn < 80; turn++) {
    const passages = await visiblePassages();
    if (passages.some((passage) => passage?.includes('79 white flowers'))) break;
    expect(passages.length).toBeGreaterThan(0);
    await nextPage();
    await expect.poll(visiblePassages).not.toEqual(passages);
  }
  // At the chapter end the final spread remains on the same viewport-wide
  // grid, even when the last column contains only a few paragraphs.
  const alignmentError = await chapter.locator('html').evaluate((html) => {
    const win = html.ownerDocument.defaultView!;
    return Math.abs(win.scrollX - Math.round(win.scrollX / html.clientWidth) * html.clientWidth);
  });
  expect(alignmentError).toBeLessThanOrEqual(1);
  expect(await textBleedsIntoEdges()).toBe(false);

  expect((await visiblePassages()).some((passage) => passage?.includes('79 white flowers'))).toBe(true);
  while (await chapter.getByText('Chapter I: Down the Rabbit-Hole', { exact: true }).count() > 0) {
    const offset = await chapter.locator('html').evaluate((html) => html.ownerDocument.defaultView!.scrollX);
    await nextPage();
    await expect.poll(async () => {
      try {
        if (await chapter.getByText('Chapter I: Down the Rabbit-Hole', { exact: true }).count() === 0) return true;
        return await chapter.locator('html').evaluate((html) => html.ownerDocument.defaultView!.scrollX) > offset;
      } catch {
        // Iframe navigated to Chapter II mid-poll, destroying the previous execution context.
        return false;
      }
    }).toBe(true);
  }
  await expect(chapter.getByText('Chapter II: The Pool of Tears', { exact: true })).toBeVisible();
  if (hasTouch) await page.touchscreen.tap(bounds.x + bounds.width * .08, bounds.y + bounds.height * .5);
  else {
    await chapter.getByText('Chapter II: The Pool of Tears', { exact: true }).click();
    await page.keyboard.press('ArrowLeft');
  }
  await expect(chapter.getByText('Chapter I: Down the Rabbit-Hole', { exact: true })).toBeAttached();
  await expect.poll(async () => (await visiblePassages().catch(() => [])).some((passage) => passage?.includes('79 white flowers'))).toBe(true);
  if (!hasTouch && serviceWorkers !== 'block') {
    const beforeFontChange = await visiblePassages();
    await page.getByRole('button', { name: 'Show reading controls' }).focus();
    await page.getByTitle('Typography & Themes (A)').click();
    const size = page.locator('input[type=range][min="13"][max="36"]');
    await size.fill('24');
    await expect.poll(() => chapter.locator('body').evaluate((body) =>
      body.ownerDocument.defaultView!.getComputedStyle(body).fontSize,
    )).toBe('24px');
    await expect.poll(async () => (await visiblePassages()).some((passage) => beforeFontChange.includes(passage))).toBe(true);
    await page.keyboard.press('Escape');
    const beforeReopening = await visiblePassages();
    await page.getByTitle('Back to Library (Esc)').click();
    await page.getByRole('img', { name: "Alice's Adventures in Wonderland" }).click();
    await expect.poll(async () => (await visiblePassages().catch(() => []))
      .some((passage) => beforeReopening.includes(passage))).toBe(true);
  }
  if (serviceWorkers === 'block') {
    await chapter.locator('html').evaluate((html) => {
      html.ownerDocument.defaultView!.scrollTo = () => {};
    });

    await page.keyboard.press('ArrowLeft');
    await expect(page.getByRole('button', { name: 'Read by scrolling' })).toBeVisible();
    await page.getByRole('button', { name: 'Read by scrolling' }).click();
    await expect.poll(() => chapter.locator('html').evaluate((html) =>
      html.ownerDocument.defaultView!.getComputedStyle(html).overflowY,
    )).toBe('auto');
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open('vigilant_memory_db');
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['books', 'book_resources'], 'readwrite');
        const keys = tx.objectStore('books').getAllKeys();
        keys.onsuccess = () => tx.objectStore('book_resources').delete([keys.result[0], 'OEBPS/Text/chapter2.xhtml']);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      }).finally(() => db.close());
    });
    await page.locator('body').press('t');
    await page.getByTitle('Chapter II: The Pool of Tears', { exact: true }).click();
    const unavailable = page.getByRole('alert').filter({ hasText: 'This chapter is unavailable.' });
    await expect(unavailable.getByRole('button', { name: 'Retry' })).toBeVisible();
    await expect(unavailable.getByRole('button', { name: 'Contents' })).toBeVisible();

  }
  expect(downloads).toBe(2);
});
