import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ReadingStateRepository } from '../../src/db/repositories/ReadingStateRepository';
import { db } from '../../src/db/database';
import { syncEngine } from '../../src/sync/sync-engine';
import * as supabaseClientModule from '../../src/sync/supabase-client';
import type { LocalBookRecord } from '../../src/types/domain';

describe('Offline-First Sync Engine (docs/SYNC_PROTOCOL.md & ADR-007, ADR-008)', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const bookId = '22222222-2222-4222-8222-222222222222';

  beforeEach(async () => {
    await db.books.clear();
    await db.pending_uploads.clear();
    await db.sync_outbox.clear();
    await db.sync_cursors.clear();
  });

  it('syncs once per five minutes online and immediately on reconnect', async () => {
    vi.useFakeTimers();
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    const sync = vi.spyOn(syncEngine, 'runFullSync').mockResolvedValue({ success: true });
    const dispose = syncEngine.init();
    try {
      await vi.advanceTimersByTimeAsync(299_999);
      expect(sync).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(sync).toHaveBeenCalledTimes(1);
      online.mockReturnValue(false);
      await vi.advanceTimersByTimeAsync(300_000);
      expect(sync).toHaveBeenCalledTimes(1);
      online.mockReturnValue(true);
      window.dispatchEvent(new Event('online'));
      await vi.advanceTimersByTimeAsync(1);
      expect(sync).toHaveBeenCalledTimes(2);
    } finally {
      dispose();
      sync.mockRestore();
      online.mockRestore();
      vi.useRealTimers();
    }
  });

  it('keeps a newer reading position queued until it is acknowledged', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const position = {
      userId, bookId, deviceId: 'test-device', deviceName: 'Test browser',
      anchor: { cfi: '', spineIndex: 0, startCharOffset: 10, endCharOffset: 15, quote: { exact: 'words', prefix: '', suffix: '' } },
      globalLocation: 1, progressPercentage: 10, chapterTitle: 'Chapter One',
    };
    const upsert = vi.fn().mockImplementationOnce(async () => {
      await ReadingStateRepository.savePosition({ ...position, globalLocation: 2 });
      return { error: null };
    }).mockResolvedValue({ error: null });
    const client = vi.spyOn(supabaseClientModule, 'getSupabaseClient').mockReturnValue({
      auth: { getSession: async () => ({ data: { session: { user: { id: userId } } } }) },
      from: () => ({ upsert }),
    } as never);
    const upload = vi.spyOn(syncEngine, 'uploadPendingBinaries').mockResolvedValue(null);
    const pull = vi.spyOn(syncEngine, 'pullDeltaChanges').mockResolvedValue();
    const dispose = syncEngine.init();
    const outbox = db.sync_outbox.where('[entityType+entityId]')
      .equals(['device_reading_states', `${userId}:${bookId}:${position.deviceId}`]);
    try {
      await ReadingStateRepository.savePosition(position);
      expect(await db.device_reading_states.get([userId, bookId, position.deviceId])).toMatchObject({ globalLocation: 1 });
      expect(await outbox.count()).toBe(1);
      expect((await syncEngine.runFullSync()).success).toBe(false);
      expect(upsert).not.toHaveBeenCalled();

      online.mockReturnValue(true);
      window.dispatchEvent(new Event('online'));
      await vi.waitFor(() => expect(pull).toHaveBeenCalledTimes(1));
      expect(upsert.mock.calls[0][0][0]).toMatchObject({ global_location: 1 });
      expect(await outbox.count()).toBe(1);

      expect((await syncEngine.runFullSync()).success).toBe(true);
      expect(upsert.mock.calls[1][0][0]).toMatchObject({ global_location: 2 });
      expect(await outbox.count()).toBe(0);
    } finally {
      dispose();
      pull.mockRestore();
      upload.mockRestore();
      client.mockRestore();
      online.mockRestore();
      await db.device_reading_states.delete([userId, bookId, position.deviceId]);
    }
  });

  it('uploads pending EPUB binaries and cover thumbnails to Supabase Storage', async () => {
    const uploadSpy = vi.fn().mockResolvedValue({ error: null });
    const uploadToSignedUrl = vi.fn().mockResolvedValue({ error: null });
    const mockSupabase = {
      functions: {
        invoke: vi.fn()
          .mockResolvedValueOnce({ data: { error: 'Cloud storage is full.' }, error: null })
          .mockResolvedValueOnce({ data: { path: 'staging.epub', token: 'grant' }, error: null })
          .mockResolvedValueOnce({ data: { path: `${userId}/${bookId}.epub`, complete: true }, error: null }),
      },
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { user: { id: userId } } },
        }),
      },
      storage: {
        from: vi.fn().mockReturnValue({
          upload: uploadSpy,
          uploadToSignedUrl,
        }),
      },
      from: vi.fn().mockReturnValue({
        upsert: vi.fn().mockResolvedValue({ error: null }),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            gt: vi.fn().mockReturnValue({
              order: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue({ data: [], error: null }),
              }),
            }),
          }),
        }),
      }),
    };

    vi.spyOn(supabaseClientModule, 'getSupabaseClient').mockReturnValue(mockSupabase as any);

    const now = new Date().toISOString();
    const localBook: LocalBookRecord = {
      id: bookId,
      userId,
      fileHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      fileSize: 'fake-epub-bytes'.length,
      opfIdentifier: 'test-book',
      title: 'Cloud Stored Edition',
      author: 'Author',
      language: 'en',
      publisher: null,
      description: 'A test book',
      publishedDate: '2026',
      series: null,
      seriesIndex: null,
      metadataOverrides: {},
      readingStatus: 'unread',
      totalChars: 15000,
      totalLocations: 10,
      spine: [],
      toc: [],
      locationMap: [],
      canonicalPosition: null,
      coverThumbnail: new Blob(['fake-webp-bytes'], { type: 'image/webp' }),
      coverStoragePath: null,
      epubStoragePath: null,
      isDownloaded: true,
      cloudSyncStatus: 'pending_upload',
      lastReadAt: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      hlc: '001795000000000:0000:dev-1',
    };

    await db.books.put(localBook);
    await db.pending_uploads.put({
      bookId,
      userId,
      // The upload call is mocked. Keep the size through jsdom's IndexedDB clone.
      blob: { size: localBook.fileSize, type: 'application/epub+zip' } as Blob,
      createdAt: now,
      retryCount: 0,
    });

    expect(await syncEngine.uploadPendingBinaries(userId)).toBe('Cloud storage is full.');
    expect(uploadToSignedUrl).not.toHaveBeenCalled();
    expect(await db.pending_uploads.get(bookId)).toBeDefined();
    expect(await db.books.get(bookId)).toMatchObject({ isDownloaded: true, cloudSyncStatus: 'pending_upload' });

    // Retry after space is available.
    expect(await syncEngine.uploadPendingBinaries(userId)).toBeNull();

    // Verify storage calls
    expect(mockSupabase.storage.from).toHaveBeenCalledWith('epubs');
    expect(mockSupabase.storage.from).toHaveBeenCalledWith('covers');
    expect(uploadToSignedUrl).toHaveBeenCalledWith(
      'staging.epub', 'grant', expect.anything(),
      { contentType: 'application/epub+zip' },
    );
    expect(uploadSpy).toHaveBeenCalledWith(
      `${userId}/${bookId}.webp`,
      expect.anything(),
      expect.objectContaining({ contentType: 'image/webp', upsert: true }),
    );

    // Verify pending_uploads was drained to conserve local storage (ADR-007)
    const remainingPending = await db.pending_uploads.get(bookId);
    expect(remainingPending).toBeUndefined();

    // Verify book record was marked synced with storage paths
    const updatedBook = await db.books.get(bookId);
    expect(updatedBook?.cloudSyncStatus).toBe('synced');
    expect(updatedBook?.epubStoragePath).toBe(`${userId}/${bookId}.epub`);
    expect(updatedBook?.coverStoragePath).toBe(`${userId}/${bookId}.webp`);
  });

  it('drains sync_outbox and pushes entity batches to PostgreSQL tables', async () => {
    const upsertSpy = vi.fn().mockResolvedValue({ error: null });
    const mockSupabase = {
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: { session: { user: { id: userId } } },
        }),
      },
      from: vi.fn().mockReturnValue({
        upsert: upsertSpy,
      }),
    };

    vi.spyOn(supabaseClientModule, 'getSupabaseClient').mockReturnValue(mockSupabase as any);

    const now = new Date().toISOString();
    await db.books.put({
      id: bookId,
      userId,
      fileHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      fileSize: 1000,
      opfIdentifier: null,
      title: 'Pushed Book',
      author: 'Author',
      language: 'en',
      publisher: null,
      description: null,
      publishedDate: null,
      series: null,
      seriesIndex: null,
      metadataOverrides: {},
      readingStatus: 'reading',
      totalChars: 1500,
      totalLocations: 1,
      spine: [],
      toc: [],
      locationMap: [],
      canonicalPosition: null,
      coverThumbnail: null,
      coverStoragePath: null,
      epubStoragePath: `${userId}/${bookId}.epub`,
      isDownloaded: true,
      cloudSyncStatus: 'synced',
      lastReadAt: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      hlc: '001795000000000:0000:dev-1',
    });

    await db.sync_outbox.put({
      entityType: 'books',
      entityId: bookId,
      hlc: '001795000000000:0000:dev-1',
      createdAt: now,
    });

    await db.sync_outbox.put({
      entityType: 'books', entityId: bookId,
      hlc: '001795000000000:0001:dev-1', createdAt: now,
    });
    expect(await db.sync_outbox.count()).toBe(2);

    await syncEngine.pushOutboxBatch(userId);

    // Verify Supabase upsert was invoked with PostgreSQL snake_case columns
    expect(mockSupabase.from).toHaveBeenCalledWith('books');
    expect(upsertSpy).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          user_id: userId,
          id: bookId,
          title: 'Pushed Book',
          epub_storage_path: `${userId}/${bookId}.epub`,
        }),
      ]),
      { onConflict: 'user_id,id' },
    );

    expect(upsertSpy.mock.calls[0][0]).toHaveLength(1);

    // Verify outbox was cleared
    expect(await db.sync_outbox.count()).toBe(0);
  });

  it('pulls remote delta rows using monotonic server_revision cursor and advances cursor', async () => {
    const remoteServerRevision = 42;
    const mockSupabase = {
      from: vi.fn().mockImplementation((table: string) => {
        if (table === 'books') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                gt: vi.fn().mockReturnValue({
                  order: vi.fn().mockReturnValue({
                    limit: vi.fn().mockResolvedValue({
                      data: [
                        {
                          user_id: userId,
                          id: '33333333-3333-4333-8333-333333333333',
                          file_hash: '1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
                          file_size: 50000,
                          opf_identifier: 'remote-book',
                          title: 'Remote Cloud Book',
                          author: 'Remote Author',
                          language: 'en',
                          publisher: null,
                          description: 'Pulled from cloud',
                          published_date: '2026',
                          series: null,
                          series_index: null,
                          metadata_overrides: {},
                          reading_status: 'unread',
                          total_chars: 30000,
                          total_locations: 20,
                          spine: [],
                          toc: [],
                          location_map: [],
                          canonical_position: null,
                          cover_storage_path: null,
                          epub_storage_path: `${userId}/33333333-3333-4333-8333-333333333333.epub`,
                          last_read_at: null,
                          created_at: new Date().toISOString(),
                          updated_at: new Date().toISOString(),
                          deleted_at: null,
                          hlc: '001795000000000:0000:remote-device',
                          server_revision: remoteServerRevision,
                        },
                      ],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          };
        }
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              gt: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue({ data: [], error: null }),
                }),
              }),
            }),
          }),
        };
      }),
    };

    vi.spyOn(supabaseClientModule, 'getSupabaseClient').mockReturnValue(mockSupabase as any);

    await syncEngine.pullDeltaChanges(userId);

    // Verify pulled book is in Dexie marked as cloud-synced but not yet downloaded
    const pulledBook = await db.books.get('33333333-3333-4333-8333-333333333333');
    expect(pulledBook).toBeDefined();
    expect(pulledBook?.title).toBe('Remote Cloud Book');
    expect(pulledBook?.isDownloaded).toBe(false);
    expect(pulledBook?.cloudSyncStatus).toBe('synced');

    // Verify only the active account's cursor was advanced.
    const cursor = (await db.sync_cursors.toArray()).find(({ key }) => key.endsWith(userId));
    expect(cursor?.value).toBe(remoteServerRevision);
  });
});
