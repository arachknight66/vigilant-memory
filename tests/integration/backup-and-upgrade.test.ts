import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/database';
import { BackupRestoreService } from '../../src/db/backup';
import { upgradeGuestToAuthenticatedUser } from '../../src/sync/guest-upgrade';
import { importEpubBuffer } from '../../src/engine/importer';
import { buildGoldenEpub2Alice } from '../fixtures/build-golden-epubs';
import { AnnotationRepository } from '../../src/db/repositories/AnnotationRepository';
import { VocabularyRepository } from '../../src/db/repositories/VocabularyRepository';

describe('Guest Upgrade & Portable Backup/Restore (ADR-013, ADR-014)', () => {
  it('adopts local guest records when user signs in with Supabase Auth', async () => {
    // 1. Import a book in local guest mode
    const buffer = buildGoldenEpub2Alice();
    const importRes = await importEpubBuffer(buffer, { userId: 'local' });
    expect('isDuplicate' in importRes).toBe(false);
    if ('isDuplicate' in importRes) return;

    // 2. Add an annotation and vocabulary item in guest mode
    await AnnotationRepository.create({
      userId: 'local',
      bookId: importRes.bookId,
      spineIndex: 0,
      type: 'highlight',
      color: 'yellow',
      note: 'Guest note',
      chapterTitle: 'Chapter 1',
      globalLocation: 1,
      anchor: {
        cfi: 'epubcfi(/6/2!/4/2:0)',
        spineIndex: 0,
        startCharOffset: 0,
        endCharOffset: 10,
        quote: { exact: 'Alice was', prefix: '', suffix: '' },
      },
    });

    await VocabularyRepository.saveWord({
      userId: 'local',
      bookId: importRes.bookId,
      bookTitle: 'Alice',
      word: 'curious',
      lemma: 'curious',
      partOfSpeech: 'adj',
      phonetics: null,
      definition: 'eager to know',
      contextSentence: 'Curious Alice',
      anchor: {
        cfi: 'epubcfi(/6/2!/4/2:0)',
        spineIndex: 0,
        startCharOffset: 0,
        endCharOffset: 10,
        quote: { exact: 'Curious', prefix: '', suffix: '' },
      },
    });

    // 3. Upgrade to authenticated user
    const authUserId = 'auth-user-999';
    const summary = await upgradeGuestToAuthenticatedUser(authUserId);

    expect(summary.bookCount).toBe(1);
    expect(summary.annotationCount).toBe(1);
    expect(summary.vocabularyCount).toBe(1);

    // Verify all records were adopted
    const books = await db.books.where('userId').equals(authUserId).toArray();
    expect(books.length).toBe(1);
    expect(books[0].cloudSyncStatus).toBe('pending_upload');

    const annotations = await db.annotations.where('userId').equals(authUserId).toArray();
    expect(annotations.length).toBe(1);

    const vocab = await db.vocabulary_items.where('userId').equals(authUserId).toArray();
    expect(vocab.length).toBe(1);

    // Guest records should no longer exist
    const oldBooks = await db.books.where('userId').equals('local').toArray();
    expect(oldBooks.length).toBe(0);
  });

  it('exports and restores full portable ZIP backup archive with EPUB binaries', async () => {
    // 1. Setup sample data
    const buffer = buildGoldenEpub2Alice();
    const importRes = await importEpubBuffer(buffer);
    if ('isDuplicate' in importRes) return;

    await AnnotationRepository.create({
      userId: 'local',
      bookId: importRes.bookId,
      spineIndex: 0,
      type: 'highlight',
      color: 'green',
      note: 'Portable Note',
      chapterTitle: 'Chapter 1',
      globalLocation: 1,
      anchor: {
        cfi: 'epubcfi(/6/2!/4/2:0)',
        spineIndex: 0,
        startCharOffset: 0,
        endCharOffset: 10,
        quote: { exact: 'Alice was', prefix: '', suffix: '' },
      },
    });

    // 2. Export full ZIP backup
    const zipBytes = await BackupRestoreService.exportFullZipArchive();
    expect(zipBytes.byteLength).toBeGreaterThan(1000);

    // 3. Clear all database tables to simulate disaster / new device
    await db.transaction('rw', db.tables, async () => {
      for (const table of db.tables) {
        await table.clear();
      }
    });

    const emptyBooks = await db.books.toArray();
    expect(emptyBooks.length).toBe(0);

    // 4. Restore from backup ZIP
    const stats = await BackupRestoreService.restoreBackup(zipBytes);
    expect(stats.restoredBooks).toBe(1);
    expect(stats.restoredAnnotations).toBe(1);

    // 5. Verify restored state and resources
    const restoredBook = await db.books.get(importRes.bookId);
    expect(restoredBook).toBeDefined();
    expect(restoredBook?.title).toBe("Alice's Adventures in Wonderland");
    expect(restoredBook?.isDownloaded).toBe(true);

    const resources = await db.book_resources.where('bookId').equals(importRes.bookId).toArray();
    expect(resources.length).toBeGreaterThan(0);

    const annotations = await db.annotations.where('bookId').equals(importRes.bookId).toArray();
    expect(annotations.length).toBe(1);
    expect(annotations[0].note).toBe('Portable Note');
  });
});
