import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/database';
import { ReadingStateRepository } from '../../src/db/repositories/ReadingStateRepository';
import { OutboxRepository } from '../../src/db/repositories/OutboxRepository';
import type { LocalBookRecord } from '../../src/types/domain';

describe('Transactional Outbox Coalescing (ADR-008)', () => {
  it('coalesces 25 rapid page turns into a single outbox record per entity', async () => {
    const userId = 'user-sync-test';
    const bookId = 'book-123';
    const deviceId = 'device-laptop';

    // Seed book record
    const dummyBook: LocalBookRecord = {
      id: bookId,
      userId,
      fileHash: 'abcdef',
      fileSize: 1000,
      opfIdentifier: null,
      title: 'Outbox Test Book',
      author: 'Author',
      language: 'en',
      publisher: null,
      description: null,
      publishedDate: null,
      series: null,
      seriesIndex: null,
      metadataOverrides: {},
      readingStatus: 'reading',
      totalChars: 30000,
      totalLocations: 20,
      spine: [],
      toc: [],
      locationMap: [],
      canonicalPosition: null,
      coverThumbnail: null,
      coverStoragePath: null,
      epubStoragePath: null,
      isDownloaded: true,
      cloudSyncStatus: 'synced',
      lastReadAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deletedAt: null,
      hlc: '001:0000:dev',
    };
    await db.books.put(dummyBook);

    // Perform 25 rapid page turns
    for (let i = 1; i <= 25; i++) {
      await ReadingStateRepository.savePosition({
        userId,
        bookId,
        deviceId,
        deviceName: 'Laptop',
        anchor: {
          cfi: `epubcfi(/6/2!/4/2/${i}:0)`,
          spineIndex: 0,
          startCharOffset: i * 500,
          endCharOffset: i * 500,
          quote: { exact: `Page ${i}`, prefix: '', suffix: '' },
        },
        globalLocation: i,
        progressPercentage: i * 4,
        chapterTitle: `Chapter ${i}`,
      });
    }

    // 1. Verify device_reading_states holds the 25th position
    const latestState = await db.device_reading_states.get([userId, bookId, deviceId]);
    expect(latestState).toBeDefined();
    expect(latestState?.globalLocation).toBe(25);
    expect(latestState?.progressPercentage).toBe(100);

    // 2. Verify sync_outbox contains exactly 1 coalesced record for device_reading_states and 1 for books
    const outboxEntries = await OutboxRepository.getBatch(100);
    const readingStateEntries = outboxEntries.filter(
      (e) => e.entityType === 'device_reading_states',
    );
    const bookEntries = outboxEntries.filter((e) => e.entityType === 'books');

    expect(readingStateEntries.length).toBe(1);
    expect(bookEntries.length).toBe(1);
  });
});
