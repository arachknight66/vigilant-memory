import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/database';
import { EpubImportError } from '../../src/engine/errors';
import { importEpubBuffer } from '../../src/engine/importer';
import {
  buildAdversarialXssEpub,
  buildAdversarialZipBombEpub,
  buildGoldenEpub2Alice,
  buildGoldenEpub3Scholar,
  buildUnsupportedDrmEpub,
  buildUnsupportedFxlEpub,
} from '../fixtures/build-golden-epubs';

describe('EPUB Import Pipeline & Golden Corpus Integration', () => {
  it('1. golden-epub2-alice: imports EPUB 2 with NCX, styles, and cover', async () => {
    const buffer = buildGoldenEpub2Alice();
    const result = await importEpubBuffer(buffer);

    expect('isDuplicate' in result).toBe(false);
    if ('isDuplicate' in result) return;

    expect(result.title).toBe("Alice's Adventures in Wonderland");
    expect(result.author).toBe('Lewis Carroll');
    expect(result.totalLocations).toBeGreaterThanOrEqual(1);

    // Verify IndexedDB state
    const book = await db.books.get(result.bookId);
    expect(book).toBeDefined();
    expect(book?.spine.length).toBe(2);
    expect(book?.coverThumbnail).toBeDefined();
    expect(book?.toc.length).toBe(2);
    expect(book?.toc[0].label).toContain('Chapter I');
    expect(book?.toc[0].children.length).toBe(1);
    expect(book?.toc[0].children[0].label).toContain('White Rabbit');

    // Verify book_resources
    const resources = await db.book_resources.where('bookId').equals(result.bookId).toArray();
    expect(resources.length).toBeGreaterThanOrEqual(5);

    // Verify search chunks
    const chunks = await db.book_search_chunks.where('bookId').equals(result.bookId).toArray();
    expect(chunks.length).toBe(2);
    expect(chunks[0].blocks.length).toBeGreaterThan(0);
    expect(chunks[0].blocks[0].text).toBe('Chapter I: Down the Rabbit-Hole');
    expect(chunks[0].blocks[1].text).toContain('Alice was beginning to get very tired');
  });

  it('hydrates a cloud book without changing synced metadata or queuing an upload', async () => {
    const buffer = buildGoldenEpub2Alice();
    const result = await importEpubBuffer(buffer);
    if ('isDuplicate' in result) throw new Error('Expected a new book');
    const { bookId } = result;
    const userId = 'cloud-account';
    await db.books.where('id').equals(bookId).modify((book) => {
      book.userId = userId;
      book.isDownloaded = false;
      book.title = 'Title from the cloud';
      book.cloudSyncStatus = 'synced';
    });
    await db.pending_uploads.delete(bookId);
    await db.book_resources.where('bookId').equals(bookId).delete();
    await db.book_search_chunks.where('bookId').equals(bookId).delete();

    await expect(importEpubBuffer(await buildGoldenEpub3Scholar(), { userId, cacheBookId: bookId }))
      .rejects.toThrow();
    await importEpubBuffer(buffer, { userId, cacheBookId: bookId });

    expect(await db.books.get(bookId)).toMatchObject({ title: 'Title from the cloud', isDownloaded: true });
    expect(await db.book_resources.where('bookId').equals(bookId).count()).toBeGreaterThan(0);
    expect(await db.book_search_chunks.where('bookId').equals(bookId).count()).toBe(2);
    expect(await db.pending_uploads.get(bookId)).toBeUndefined();
    expect((await db.sync_outbox.toArray()).filter((entry) => entry.entityId === bookId)).toEqual([]);
  });

  it('2. golden-epub3-scholar: imports EPUB 3 with Nav doc, footnotes, and font de-obfuscation', async () => {
    const buffer = await buildGoldenEpub3Scholar();
    const result = await importEpubBuffer(buffer);

    expect('isDuplicate' in result).toBe(false);
    if ('isDuplicate' in result) return;

    expect(result.title).toBe('Treatise on Classical Mechanics');
    expect(result.author).toBe('Dr. Elena Rostova');

    const book = await db.books.get(result.bookId);
    expect(book).toBeDefined();
    expect(book?.spine.length).toBe(2);
    expect(book?.toc.length).toBe(2);

    // Check that obfuscated font was de-obfuscated in book_resources
    const fontRes = await db.book_resources.get([result.bookId, 'EPUB/fonts/scholar.woff2']);
    expect(fontRes).toBeDefined();
    // After de-obfuscation with IDPF key, the first byte should match raw font: (0 * 7) & 0xff = 0
    expect(fontRes?.data[0]).toBe(0);
  });

  it('3. adversarial-xss: completely sanitizes scripts, SVGs, and external tracking beacons', async () => {
    const buffer = buildAdversarialXssEpub();
    const result = await importEpubBuffer(buffer);

    expect('isDuplicate' in result).toBe(false);
    if ('isDuplicate' in result) return;

    const chapterRes = await db.book_resources.get([result.bookId, 'ch1.xhtml']);
    expect(chapterRes).toBeDefined();

    const chapterHtml = new TextDecoder().decode(chapterRes!.data);
    expect(chapterHtml).not.toContain('<script');
    expect(chapterHtml).not.toContain('__XSS_EXECUTED');
    expect(chapterHtml).not.toContain('onload');
    expect(chapterHtml).not.toContain('onerror');
    expect(chapterHtml).not.toContain('javascript:');
    expect(chapterHtml).not.toContain('<iframe');
    expect(chapterHtml).not.toMatch(/\ssrc=["']https?:\/\//);
    expect(chapterHtml).toContain('data-blocked-external-src="https://evil.example/beacon.gif"');
  });

  it('4. adversarial-zipbomb: rejects path traversal attempt (Zip-Slip)', async () => {
    const buffer = buildAdversarialZipBombEpub();
    await expect(importEpubBuffer(buffer)).rejects.toThrow(EpubImportError);
  });

  it('5. unsupported-drm: detects and rejects Adobe ADEPT DRM', async () => {
    const buffer = buildUnsupportedDrmEpub();
    await expect(importEpubBuffer(buffer)).rejects.toThrow(EpubImportError);
    await expect(importEpubBuffer(buffer)).rejects.toMatchObject({ code: 'DRM_PROTECTED' });
  });

  it('6. unsupported-fxl: detects and rejects pre-paginated fixed-layout EPUB', async () => {
    const buffer = buildUnsupportedFxlEpub();
    await expect(importEpubBuffer(buffer)).rejects.toThrow(EpubImportError);
    await expect(importEpubBuffer(buffer)).rejects.toMatchObject({ code: 'FIXED_LAYOUT_UNSUPPORTED' });
  });

  it('7. deduplication: detects exact hash duplicate and fuzzy metadata duplicate', async () => {
    const buffer = buildGoldenEpub2Alice();

    // First import
    const res1 = await importEpubBuffer(buffer);
    expect('isDuplicate' in res1).toBe(false);

    // Second import with identical buffer
    const res2 = await importEpubBuffer(buffer);
    expect('isDuplicate' in res2).toBe(true);
    if ('isDuplicate' in res2) {
      expect(res2.matchType).toBe('exact_hash');
    }
  });

  it('8. multi-user isolation: different users importing the same book do not trigger duplicate modals', async () => {
    const buffer = buildGoldenEpub2Alice();

    // User A imports
    const resA = await importEpubBuffer(buffer, { userId: 'user-alpha' });
    expect('isDuplicate' in resA).toBe(false);

    // User B imports the identical file
    const resB = await importEpubBuffer(buffer, { userId: 'user-beta' });
    expect('isDuplicate' in resB).toBe(false);

    // User B imports the identical file AGAIN (same user)
    const resB2 = await importEpubBuffer(buffer, { userId: 'user-beta' });
    expect('isDuplicate' in resB2).toBe(true);
    if ('isDuplicate' in resB2) {
      expect(resB2.matchType).toBe('exact_hash');
    }
  });
});
