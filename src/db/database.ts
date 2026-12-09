import type { StoredBytes } from './stored-bytes';
import Dexie, { type Table } from 'dexie';
import type {
  AnnotationRecord,
  BookCollectionRecord,
  BookResourceRecord,
  BookSearchChunkRecord,
  CollectionRecord,
  DeviceReadingStateRecord,
  DictionaryCacheRecord,
  DictionaryEntryRecord,
  LocalBookRecord,
  PendingUploadRecord,
  ReadingSessionRecord,
  SyncCursorRecord,
  SyncOutboxRecord,
  UserPreferencesRecord,
  VocabularyItemRecord,
} from '../types/domain';

export type ShelfTextureFit = 'stretch' | 'cover' | 'tile';

export class VigilantMemoryDB extends Dexie {
  device_preferences!: Table<{ id: string; visualQuality: 'auto' | 'full' | 'light' }, string>;
  bookshelf_backgrounds!: Table<{ userId: string; image?: StoredBytes; texture?: StoredBytes; textureFit?: ShelfTextureFit }, string>;
  books!: Table<LocalBookRecord, string>;
  book_resources!: Table<BookResourceRecord, [string, string]>;
  book_search_chunks!: Table<BookSearchChunkRecord, [string, number]>;
  pending_uploads!: Table<PendingUploadRecord, string>;
  device_reading_states!: Table<DeviceReadingStateRecord, [string, string, string]>;
  annotations!: Table<AnnotationRecord, string>;
  collections!: Table<CollectionRecord, string>;
  book_collections!: Table<BookCollectionRecord, [string, string]>;
  vocabulary_items!: Table<VocabularyItemRecord, string>;
  dictionary_entries!: Table<DictionaryEntryRecord, string>;
  dictionary_cache!: Table<DictionaryCacheRecord, string>;
  reading_sessions!: Table<ReadingSessionRecord, string>;
  user_preferences!: Table<UserPreferencesRecord, string>;
  sync_outbox!: Table<SyncOutboxRecord, number>;
  sync_cursors!: Table<SyncCursorRecord, string>;

  constructor() {
    super('vigilant_memory_db');

    this.version(1).stores({
      // 1. Synced Book Catalog & Metadata
      books: 'id, userId, fileHash, opfIdentifier, [userId+deletedAt], [userId+readingStatus], [userId+lastReadAt], [userId+createdAt]',

      // 2. Local-Only Unpacked EPUB Assets (ADR-003)
      book_resources: '[bookId+path], bookId, mediaType',

      // 3. Local-Only Pre-Extracted Search Chunks (ADR-009)
      book_search_chunks: '[bookId+spineIndex], bookId',

      // 4. Local-Only Ephemeral Raw EPUB Upload Staging Queue (ADR-007)
      pending_uploads: 'bookId, userId, createdAt, retryCount',

      // 5. Per-Device Reading Positions (ADR-008)
      device_reading_states: '[userId+bookId+deviceId], [userId+bookId], bookId, updatedAt',

      // 6. Bookmarks, Highlights & Markdown Notes (ADR-004, ADR-012)
      annotations: 'id, userId, bookId, [bookId+spineIndex], [bookId+deletedAt], [userId+updatedAt], type, color',

      // 7. User Collections / Shelves (ADR-012)
      collections: 'id, userId, [userId+deletedAt], sortOrder',

      // 8. Many-to-Many Book <-> Collection Join Table
      book_collections: '[bookId+collectionId], userId, bookId, collectionId, [userId+deletedAt]',

      // 9. Contextual Vocabulary Cards (ADR-010)
      vocabulary_items: 'id, userId, bookId, lemma, [userId+status], [userId+deletedAt], nextReviewAt',

      // 10. Local-Only Downloadable WordNet Offline Dictionary Pack (ADR-010)
      dictionary_entries: 'lemma',

      // 11. Local-Only Enriched Online Dictionary Lookup Cache (ADR-010)
      dictionary_cache: 'lemma, cachedAt',

      // 12. Immutable Append-Only Reading Analytics Sessions (ADR-011)
      reading_sessions: 'id, userId, bookId, [userId+localDate], [userId+startedAt], localDate',

      // 13. User Preferences & Device-Class Typography Profiles (ADR-012)
      user_preferences: 'userId, updatedAt',

      // 14. Transactional Outbox Queue for Offline-First Sync (ADR-008)
      sync_outbox: '++seq, [entityType+entityId], entityType, createdAt',

      // 15. Monotonic Server Revision Cursors & Device Registry
      sync_cursors: 'key',
    });
    this.version(2).stores({ bookshelf_backgrounds: 'userId' });
    this.version(3).stores({ device_preferences: 'id' });
  }
}

export const db = new VigilantMemoryDB();
