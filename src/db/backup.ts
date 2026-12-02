import { unzipSync, zipSync, Zip, ZipPassThrough } from 'fflate';
import { db } from './database';
import { importEpubBuffer } from '../engine/importer';
import type {
  AnnotationRecord,
  CollectionRecord,
  DeviceReadingStateRecord,
  LocalBookRecord,
  ReadingSessionRecord,
  UserPreferencesRecord,
  VocabularyItemRecord,
} from '../types/domain';

export interface LibraryBackupSnapshot {
  schemaVersion: 1;
  exportedAt: string;
  appVersion: string;
  books: LocalBookRecord[];
  deviceReadingStates: DeviceReadingStateRecord[];
  annotations: AnnotationRecord[];
  collections: CollectionRecord[];
  vocabularyItems: VocabularyItemRecord[];
  readingSessions: ReadingSessionRecord[];
  preferences: UserPreferencesRecord[];
}

export class BackupRestoreService {
  /**
   * Generates a portable JSON snapshot of all metadata, annotations, vocabulary, and sessions.
   */
  public static async exportJsonSnapshot(userId?: string): Promise<string> {
    const [books, deviceReadingStates, annotations, collections, vocabularyItems, readingSessions, preferences] =
      await Promise.all([
        userId ? db.books.where('userId').equals(userId).toArray() : db.books.toArray(),
        userId ? db.device_reading_states.where('userId').equals(userId).toArray() : db.device_reading_states.toArray(),
        userId ? db.annotations.where('userId').equals(userId).toArray() : db.annotations.toArray(),
        userId ? db.collections.where('userId').equals(userId).toArray() : db.collections.toArray(),
        userId ? db.vocabulary_items.where('userId').equals(userId).toArray() : db.vocabulary_items.toArray(),
        userId ? db.reading_sessions.where('userId').equals(userId).toArray() : db.reading_sessions.toArray(),
        userId ? db.user_preferences.where('userId').equals(userId).toArray() : db.user_preferences.toArray(),
      ]);

    // Strip blob objects from books JSON snapshot to keep it lightweight
    const serializableBooks = books.map((b) => ({
      ...b,
      coverThumbnail: null,
    }));

    const snapshot: LibraryBackupSnapshot = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      appVersion: '0.1.0',
      books: serializableBooks,
      deviceReadingStates,
      annotations,
      collections,
      vocabularyItems,
      readingSessions,
      preferences,
    };

    return JSON.stringify(snapshot, null, 2);
  }

  /**
   * Generates a full portable ZIP archive containing the JSON snapshot plus
   * all locally unpacked EPUB binaries (reconstructed or pending).
   */
  public static async exportFullZipArchive(userId?: string): Promise<Uint8Array> {
    return new Uint8Array(await (await this.exportFullZipBlob(userId)).arrayBuffer());
  }

  public static async exportFullZipBlob(userId?: string): Promise<Blob> {
    const chunks: BlobPart[] = [];
    let failure: Error | undefined;
    const archive = new Zip((error, data) => {
      if (error) failure = error;
      else chunks.push(data as BlobPart);
    });
    const append = (name: string, bytes: Uint8Array) => {
      const entry = new ZipPassThrough(name);
      archive.add(entry);
      entry.push(bytes, true);
      if (failure) throw failure;
    };
    append('backup.json', new TextEncoder().encode(await this.exportJsonSnapshot(userId)));
    // Keep only identifiers between iterations; reconstruct one book at a time.
    const bookIds: string[] = [];
    const query = userId ? db.books.where('userId').equals(userId) : db.books.toCollection();
    await query.each(book => { if (book.isDownloaded && !book.deletedAt) bookIds.push(book.id); });
    for (const bookId of bookIds) {
      const resources = await db.book_resources.where('bookId').equals(bookId).toArray();
      if (!resources.length) continue;
      const entries: Record<string, [Uint8Array, { level: 0 | 6 }]> = {
        mimetype: [new TextEncoder().encode('application/epub+zip'), { level: 0 }],
      };
      for (const resource of resources) {
        if (resource.path !== 'mimetype') entries[resource.path] = [resource.data, { level: 6 }];
      }
      append(`epubs/${bookId}.epub`, zipSync(entries));
    }
    archive.end();
    if (failure) throw failure;
    return new Blob(chunks, { type: 'application/zip' });
  }

  /**
   * Imports a JSON snapshot or full ZIP archive, merging records idempotently.
   */
  public static async restoreBackup(fileBuffer: ArrayBuffer | Uint8Array): Promise<{
    restoredBooks: number;
    restoredAnnotations: number;
    restoredVocabulary: number;
  }> {
    const bytes = fileBuffer instanceof Uint8Array ? fileBuffer : new Uint8Array(fileBuffer);

    // Detect if buffer is a ZIP archive (magic bytes 50 4B 03 04)
    if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
      return this.restoreZipArchive(bytes);
    }

    // Otherwise parse as JSON text
    let snapshot: LibraryBackupSnapshot;
    try {
      const text = new TextDecoder('utf-8').decode(bytes);
      snapshot = JSON.parse(text) as LibraryBackupSnapshot;
    } catch {
      throw new Error('The selected backup file is not a valid JSON or ZIP archive.');
    }

    if (!snapshot || typeof snapshot !== 'object' || snapshot.schemaVersion !== 1) {
      throw new Error('Invalid backup file structure: missing or unsupported schema version.');
    }

    return this.restoreJsonSnapshot(snapshot);
  }

  private static async restoreJsonSnapshot(snapshot: LibraryBackupSnapshot) {
    if (snapshot.schemaVersion !== 1) {
      throw new Error(`Unsupported backup schema version: ${snapshot.schemaVersion}`);
    }

    await db.transaction(
      'rw',
      [
        db.books,
        db.device_reading_states,
        db.annotations,
        db.collections,
        db.vocabulary_items,
        db.reading_sessions,
        db.user_preferences,
      ],
      async () => {
        if (snapshot.books?.length) {
          for (const book of snapshot.books) {
            const existing = await db.books.get(book.id);
            if (!existing || (book.hlc && book.hlc > existing.hlc)) {
              await db.books.put({
                ...book,
                isDownloaded: existing?.isDownloaded ?? false,
                coverThumbnail: existing?.coverThumbnail ?? null,
              });
            }
          }
        }

        if (snapshot.deviceReadingStates?.length) {
          await db.device_reading_states.bulkPut(snapshot.deviceReadingStates);
        }

        if (snapshot.annotations?.length) {
          for (const ann of snapshot.annotations) {
            const existing = await db.annotations.get(ann.id);
            if (!existing || (ann.hlc && ann.hlc > existing.hlc)) {
              await db.annotations.put(ann);
            }
          }
        }

        if (snapshot.collections?.length) {
          for (const col of snapshot.collections) {
            const existing = await db.collections.get(col.id);
            if (!existing || (col.hlc && col.hlc > existing.hlc)) {
              await db.collections.put(col);
            }
          }
        }

        if (snapshot.vocabularyItems?.length) {
          for (const vocab of snapshot.vocabularyItems) {
            const existing = await db.vocabulary_items.get(vocab.id);
            if (!existing || (vocab.hlc && vocab.hlc > existing.hlc)) {
              await db.vocabulary_items.put(vocab);
            }
          }
        }

        if (snapshot.readingSessions?.length) {
          for (const sess of snapshot.readingSessions) {
            await db.reading_sessions.put(sess);
          }
        }

        if (snapshot.preferences?.length) {
          for (const pref of snapshot.preferences) {
            await db.user_preferences.put(pref);
          }
        }
      },
    );

    return {
      restoredBooks: snapshot.books?.length || 0,
      restoredAnnotations: snapshot.annotations?.length || 0,
      restoredVocabulary: snapshot.vocabularyItems?.length || 0,
    };
  }

  private static async restoreZipArchive(zipBytes: Uint8Array) {
    const unzipped = unzipSync(zipBytes, { filter: file => file.name === 'backup.json' });
    const backupJsonBytes = unzipped['backup.json'];
    if (!backupJsonBytes) {
      throw new Error('ZIP backup archive is missing backup.json');
    }

    const text = new TextDecoder('utf-8').decode(backupJsonBytes);
    const snapshot = JSON.parse(text) as LibraryBackupSnapshot;
    const stats = await this.restoreJsonSnapshot(snapshot);

    // Inspect directory metadata without inflating every nested EPUB into memory.
    const paths: string[] = [];
    unzipSync(zipBytes, { filter: file => {
      if (file.name.startsWith('epubs/') && file.name.endsWith('.epub')) paths.push(file.name);
      return false;
    } });
    for (const path of paths) {
      const epubBytes = unzipSync(zipBytes, { filter: file => file.name === path })[path];
      if (!epubBytes) continue;
      const bookId = path.slice('epubs/'.length, -'.epub'.length);
      try {
        await importEpubBuffer(epubBytes, { duplicatePolicy: 'replace_existing', replaceTargetBookId: bookId });
      } catch {
        // Preserve existing partial-restore behavior for unsupported individual books.
      }
    }

    return stats;
  }
}
