import { expect, test } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { buildGoldenEpub2Alice } from '../fixtures/build-golden-epubs';

const userId = '44444444-4444-4444-8444-444444444444';
const backend = 'https://vm-perf.supabase.co';

test('older-device fallbacks, bounded shelf, worker search, backup and offline cold reload', async ({ page, context }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ userId, backend }) => {
    localStorage.setItem('vigilant_supabase_url', backend);
    localStorage.setItem('vigilant_supabase_anon_key', 'fixture-key');
    localStorage.setItem(`dogear-setup:${userId}`, 'done');
    localStorage.setItem('sb-vm-perf-auth-token', JSON.stringify({
      access_token: 'fixture-token', refresh_token: 'fixture-refresh',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: userId, email: 'reader@example.test' },
    }));
    Object.defineProperty(navigator, 'deviceMemory', { value: 2 });
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 4 });
    // Exercise missing APIs, not just an older user-agent string.
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    const Dialog = window.HTMLDialogElement;
    Object.defineProperty(Dialog.prototype, 'showModal', { value: undefined, configurable: true, writable: true });
    Object.defineProperty(Dialog.prototype, 'close', { value: undefined, configurable: true, writable: true });
    Object.defineProperty(window, 'HTMLDialogElement', { value: undefined, configurable: true });
    Object.defineProperty(window, 'Highlight', { value: undefined, configurable: true });
    const NativeWorker = window.Worker;
    window.Worker = class extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        if (options?.type === 'module') throw new Error('Module workers unavailable');
        super(url, options);
      }
    };
  }, { userId, backend });
  await page.route(`${backend}/**`, route => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: [] }));
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.goto('/#library');
  await expect(page.getByRole('button', { name: 'Search Library', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-visual-quality', 'light');
  const resources = await page.evaluate(() => performance.getEntriesByType('resource').map(entry => new URL(entry.name).pathname));
  const bundleReport = JSON.parse(await readFile('out/bundle-report.json', 'utf8')) as { files: { path: string; gzipBytes: number }[] };
  const startupGzipBytes = bundleReport.files.filter(file => resources.includes(file.path)).reduce((total, file) => total + file.gzipBytes, 0);

  await page.getByRole('button', { name: 'Add a book', exact: true }).click();
  await expect(page.locator('dialog[open]')).toBeVisible();
  await page.keyboard.press('Escape');
  // Import through the classic worker, then seed a large shelf without duplicating EPUB resources.
  const archive = unzipSync(buildGoldenEpub2Alice());
  archive['OEBPS/Text/chapter1.xhtml'] = strToU8(strFromU8(archive['OEBPS/Text/chapter1.xhtml']).replace('</body>',
    Array.from({ length: 100 }, (_, index) => `<p>Alice followed the rabbit through the garden and counted ${index} flowers, enjoying the quiet morning before continuing to the next turn of the path.</p>`).join('') + '</body>'));
  const bookId = await page.evaluate(async ({ bytes, userId }) => {
    const worker = new Worker('/workers/epub-import.worker.js');
    const id = await new Promise<string>((resolve, reject) => {
      worker.onerror = () => reject(new Error('Import worker failed'));
      worker.onmessage = ({ data }) => {
        if (data.type === 'IMPORT_SUCCESS') resolve(data.bookId);
        if (data.type === 'IMPORT_ERROR') reject(new Error(data.message));
      };
      const buffer = Uint8Array.from(bytes).buffer;
      worker.postMessage({ type: 'IMPORT_EPUB_BUFFER', requestId: 'perf', userId, fileName: 'alice.epub', buffer }, [buffer]);
    }).finally(() => worker.terminate());
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('vigilant_memory_db'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(['books', 'book_search_chunks'], 'readwrite');
      const store = transaction.objectStore('books');
      const request = store.get(id);
      request.onsuccess = () => {
        for (let index = 0; index < 999; index++) store.put({ ...request.result, id: `shelf-${index}`, title: `Shelf book ${index}`, isDownloaded: false, coverThumbnail: null });
        // 100k varied words, split into blocks, for the worker-only search benchmark.
        const blocks = Array.from({ length: 1000 }, (_, index) => ({ blockIndex: index, startCharOffset: index * 1000, endCharOffset: (index + 1) * 1000,
          text: Array.from({ length: 100 }, (_, word) => `word${index * 100 + word}`).join(' ') + ' rabbit' }));
        transaction.objectStore('book_search_chunks').put({ bookId: 'search-benchmark', spineIndex: 0, chapterTitle: 'Benchmark', text: blocks.map(block => block.text).join(' '), blocks });
      };
      transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error);
    }).finally(() => db.close());
    return id;
  }, { bytes: Array.from(zipSync(archive)), userId });
  // A local reload makes the native-IDB seeded fixture visible to Dexie's live queries.
  await page.reload();
  await expect(page.getByText('1000 books', { exact: true })).toBeVisible();
  expect(await page.locator('[data-selected-book]').count()).toBeLessThan(100);
  await page.locator('main').evaluate(main => { main.scrollTop = 40000; });
  await expect.poll(() => page.locator('[data-selected-book]').count()).toBeLessThan(100);

  const search = await page.evaluate(async () => {
    const worker = new Worker('/workers/search.worker.js');
    const request = (message: object) => new Promise<any>((resolve, reject) => {
      worker.onmessage = ({ data }) => data.type === 'SEARCH_ERROR' ? reject(new Error(data.message)) : resolve(data);
      worker.onerror = () => reject(new Error('Search worker failed'));
      worker.postMessage(message);
    });
    try {
      await request({ type: 'WARMUP_BOOK_INDEX', requestId: 'warm', bookId: 'search-benchmark' });
      const timings: number[] = [];
      for (let index = 0; index < 5; index++) {
        const result = await request({ type: 'QUERY_BOOK', requestId: `query-${index}`, bookId: 'search-benchmark', query: 'word54321', limit: 10 });
        if (!result.results.length) throw new Error('Missing search result');
        timings.push(result.durationMs);
      }
      return timings;
    } finally { worker.terminate(); }
  });
  expect(Math.max(...search)).toBeLessThanOrEqual(100);
  await page.goto('/#settings');
  await page.getByText('Advanced settings', { exact: true }).click();
  await page.getByRole('group', { name: 'Visual quality' }).getByRole('button', { name: 'Full' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-visual-quality', 'full');
  await page.getByRole('group', { name: 'Visual quality' }).getByRole('button', { name: 'Light' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Back up reading history/ }).click();
  expect((await download).suggestedFilename()).toMatch(/\.json$/);

  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.goto('/#library');
  const bootStart = Date.now();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Search Library', exact: true })).toBeVisible();
  const offlineBootMs = Date.now() - bootStart;
  await expect(page.locator('html')).toHaveAttribute('data-visual-quality', 'light');
  expect(offlineBootMs).toBeLessThanOrEqual(2000);
  await page.getByRole('button', { name: 'Search Library', exact: true }).click();
  await page.getByPlaceholder('Search...', { exact: true }).fill("Alice's Adventures");
  await page.evaluate(() => {
    document.addEventListener('click', event => {
      if ((event.target as Element).closest('.ibooks-book-item')) {
        performance.clearMarks('book-open-start');
        performance.mark('book-open-start');
      }
    }, true);
    document.addEventListener('load', event => {
      if (!(event.target instanceof HTMLIFrameElement)) return;
      requestAnimationFrame(() => {
        if (performance.getEntriesByName('book-open-start').length) performance.measure('book-open', 'book-open-start');
      });
    }, true);
  });
  await page.getByRole('img', { name: "Alice's Adventures in Wonderland" }).click();
  const chapter = page.frameLocator('iframe');
  await expect(chapter.getByText('Chapter I: Down the Rabbit-Hole', { exact: true })).toBeVisible();
  const bookOpenMs = await page.evaluate(() => performance.getEntriesByName('book-open', 'measure').at(-1)?.duration ?? Infinity);
  expect(bookOpenMs).toBeLessThanOrEqual(750);
  const pageTurnMs = await page.evaluate(async () => {
    const doc = document.querySelector('iframe')!.contentDocument!;
    const body = doc.body;
    const win = doc.defaultView!;
    const timings: number[] = [];
    for (let index = 0; index < 5; index++) {
      const previous = win.scrollX;
      const start = performance.now();
      body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      if (win.scrollX <= previous) throw new Error('Page did not turn');
      timings.push(performance.now() - start);
    }
    return timings;
  });
  expect(Math.max(...pageTurnMs)).toBeLessThanOrEqual(50);
  console.log(JSON.stringify({ startupGzipBytes, offlineBootMs, bookOpenMs, pageTurnMs, warmSearchMs: search }));
  // Sandbox forbids injected child scripts; disable this API from the same-origin parent.
  await page.evaluate(() => Object.defineProperty(document.querySelector('iframe')!.contentWindow!, 'Highlight', { value: undefined, configurable: true }));
  await page.locator('body').press('f');
  await page.getByPlaceholder('Search words, phrases...').fill('rabbit');
  await expect(page.getByText(/occurrences found/)).toBeVisible();
  await page.locator('.space-y-3 > div.cursor-pointer').first().click();
  await expect(chapter.locator('#__vm_highlight_overlay rect').first()).toBeAttached();
  await expect(chapter.locator('mark')).toHaveCount(0);
  await cdp.send('HeapProfiler.collectGarbage');
  const memoryBefore = await cdp.send('Memory.getDOMCounters');
  for (let cycle = 0; cycle < 5; cycle++) {
    await page.getByRole('button', { name: 'Show reading controls' }).focus();
    await page.getByTitle('Back to Library (Esc)').click();
    await page.getByRole('button', { name: 'Search Library', exact: true }).click();
    await page.getByPlaceholder('Search...', { exact: true }).fill("Alice's Adventures");
    await page.getByRole('img', { name: "Alice's Adventures in Wonderland" }).click();
    await expect(chapter.locator('body')).toContainText('Alice');
  }
  await cdp.send('HeapProfiler.collectGarbage');
  const memoryAfter = await cdp.send('Memory.getDOMCounters');
  expect(memoryAfter.documents).toBeLessThanOrEqual(memoryBefore.documents + 2);
  expect(bookId).toBeTruthy();
  expect(errors).toEqual([]);
  const metrics = { cpuThrottle: 6, startupGzipBytes, startupBudgetBytes: 180 * 1024, offlineBootMs, bookOpenMs, pageTurnMs, warmSearchMs: search, documentsBefore: memoryBefore.documents, documentsAfter: memoryAfter.documents };
  const metricsPath = testInfo.outputPath('low-end-metrics.json');
  await writeFile(metricsPath, JSON.stringify(metrics, null, 2));
  await testInfo.attach('low-end-metrics', { path: metricsPath, contentType: 'application/json' });
  console.log(JSON.stringify(metrics));
});
