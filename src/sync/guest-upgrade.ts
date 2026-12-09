import { storedSize, toStoredBytes } from '../db/stored-bytes';
import { db } from '../db/database';
import { getDefaultHlc } from './hlc';
import { OutboxRepository } from '../db/repositories/OutboxRepository';
import { zipSync } from 'fflate';

export interface UpgradeSummary {
  bookCount: number;
  annotationCount: number;
  vocabularyCount: number;
  sessionCount: number;
}

/**
 * Adopts local guest records (userId = 'local') into an authenticated user account (ADR-013).
 */
export async function upgradeGuestToAuthenticatedUser(authenticatedUserId: string): Promise<UpgradeSummary> {
  const clock = getDefaultHlc();
  let bookCount = 0;
  let annotationCount = 0;
  let vocabularyCount = 0;
  let sessionCount = 0;

  await db.transaction(
    'rw',
    [
      db.books,
      db.book_resources,
      db.device_reading_states,
      db.annotations,
      db.collections,
      db.book_collections,
      db.vocabulary_items,
      db.reading_sessions,
      db.user_preferences,
      db.pending_uploads,
      db.sync_outbox,
    ],
    async () => {
      const now = new Date().toISOString();

      // 1. Adopt Books
      const localBooks = await db.books.where('userId').equals('local').toArray();
      bookCount = localBooks.length;

      for (const book of localBooks) {
        const hlc = clock.now();
        await (db.books as any).where('id').equals(book.id).modify({
          userId: authenticatedUserId,
          cloudSyncStatus: 'pending_upload',
          updatedAt: now,
          hlc,
        });

        // Stage binary in pending_uploads if not already present or reconstruct from book_resources
        const hasUpload = await db.pending_uploads.get(book.id);
        if (!hasUpload || storedSize(hasUpload.blob) === 0) {
          const resources = await db.book_resources.where('bookId').equals(book.id).toArray();
          let blob: ArrayBuffer;
          if (resources.length > 0) {
            const epubEntries: Record<string, [Uint8Array, { level: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 }]> = {
              mimetype: [new TextEncoder().encode('application/epub+zip'), { level: 0 }],
            };
            for (const res of resources) {
              if (res.path === 'mimetype') continue;
              epubEntries[res.path] = [res.data, { level: 6 }];
            }
            const epubBytes = zipSync(epubEntries);
            blob = toStoredBytes(epubBytes);
          } else {
            blob = new ArrayBuffer(0);
          }

          await db.pending_uploads.put({
            bookId: book.id,
            userId: authenticatedUserId,
            blob,
            createdAt: now,
            retryCount: 0,
          });
        }

        await OutboxRepository.enqueue('books', book.id, hlc);
      }

      // 2. Adopt Device Reading States
      const localStates = await db.device_reading_states.where('userId').equals('local').toArray();
      for (const state of localStates) {
        const hlc = clock.now();
        await db.device_reading_states.delete(['local', state.bookId, state.deviceId]);
        await db.device_reading_states.put({
          ...state,
          userId: authenticatedUserId,
          updatedAt: now,
          hlc,
        });
        await OutboxRepository.enqueue(
          'device_reading_states',
          `${authenticatedUserId}:${state.bookId}:${state.deviceId}`,
          hlc,
        );
      }

      // 3. Adopt Annotations
      const localAnnotations = await db.annotations.where('userId').equals('local').toArray();
      annotationCount = localAnnotations.length;
      for (const ann of localAnnotations) {
        const hlc = clock.now();
        await db.annotations.update(ann.id, {
          userId: authenticatedUserId,
          updatedAt: now,
          hlc,
        });
        await OutboxRepository.enqueue('annotations', ann.id, hlc);
      }

      // 4. Adopt Collections
      const localCollections = await db.collections.where('userId').equals('local').toArray();
      for (const col of localCollections) {
        const hlc = clock.now();
        await db.collections.update(col.id, {
          userId: authenticatedUserId,
          updatedAt: now,
          hlc,
        });
        await OutboxRepository.enqueue('collections', col.id, hlc);
      }

      // 5. Adopt Vocabulary Items
      const localVocab = await db.vocabulary_items.where('userId').equals('local').toArray();
      vocabularyCount = localVocab.length;
      for (const vocab of localVocab) {
        const hlc = clock.now();
        await db.vocabulary_items.update(vocab.id, {
          userId: authenticatedUserId,
          updatedAt: now,
          hlc,
        });
        await OutboxRepository.enqueue('vocabulary_items', vocab.id, hlc);
      }

      // 6. Adopt Reading Sessions
      const localSessions = await db.reading_sessions.where('userId').equals('local').toArray();
      sessionCount = localSessions.length;
      for (const sess of localSessions) {
        const hlc = clock.now();
        await db.reading_sessions.update(sess.id, {
          userId: authenticatedUserId,
        });
        await OutboxRepository.enqueue('reading_sessions', sess.id, hlc);
      }

      // 7. Adopt User Preferences
      const localPrefs = await db.user_preferences.get('local');
      if (localPrefs) {
        const hlc = clock.now();
        await db.user_preferences.put({
          ...localPrefs,
          userId: authenticatedUserId,
          updatedAt: now,
          hlc,
        });
        await OutboxRepository.enqueue('user_preferences', authenticatedUserId, hlc);
      }
    },
  );

  return {
    bookCount,
    annotationCount,
    vocabularyCount,
    sessionCount,
  };
}
