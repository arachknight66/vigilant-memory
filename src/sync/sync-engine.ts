import { asBlob, blobToStoredBytes, storedSize } from '../db/stored-bytes';
import { createImportWorker } from '../engine/import-queue';
/**
 * Offline-First Background Sync Engine (docs/SYNC_PROTOCOL.md & docs/DECISIONS.md ADR-007, ADR-008, ADR-013).
 *
 * Coordinates:
 * 1. Storage binary asset uploads (epubs/{userId}/{bookId}.epub & covers/{userId}/{bookId}.webp).
 * 2. Dependency-ordered transactional outbox pushes with HLC causal ordering.
 * 3. Monotonic server_revision cursor delta pulls immune to clock skew.
 * 4. On-demand cloud book downloading and local resource unpacking.
 */

import { db } from '../db/database';
import { getSupabaseClient, getSupabaseCredentials } from './supabase-client';
import { getDefaultHlc, compareHlc } from './hlc';
import type { ImportWorkerRequest, ImportWorkerResponse } from '../workers/epub-import.worker';
import { requestEpubStorage } from './epub-storage';
import {
  SYNC_ENTITY_ORDER,
  type SyncEntityType,
  type LocalBookRecord,
  type DeviceReadingStateRecord,
  type AnnotationRecord,
  type CollectionRecord,
  type BookCollectionRecord,
  type VocabularyItemRecord,
  type ReadingSessionRecord,
  type UserPreferencesRecord,
} from '../types/domain';

export interface SyncState {
  isSyncing: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
  statusMessage: string | null;
}

type SyncStateListener = (state: SyncState) => void;

const SYNC_INTERVAL_MS = 5 * 60 * 1000;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function ensureValidUuid(id: string): string {
  if (UUID_REGEX.test(id)) return id;
  // If not a valid UUID format, map deterministically or fallback to v4
  return '00000000-0000-4000-8000-' + id.replace(/[^0-9a-f]/gi, '').padEnd(12, '0').slice(0, 12);
}

export class SyncEngine {
  private static instance: SyncEngine | null = null;
  private isSyncing = false;
  private syncTimer: ReturnType<typeof setInterval> | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private state: SyncState = {
    isSyncing: false,
    lastSyncAt: null,
    lastError: null,
    statusMessage: null,
  };
  private listeners: Set<SyncStateListener> = new Set();
  private initialized = false;
  private syncRequested = false;

  private constructor() {}

  public static getInstance(): SyncEngine {
    if (!SyncEngine.instance) {
      SyncEngine.instance = new SyncEngine();
    }
    return SyncEngine.instance;
  }

  public getSyncState(): SyncState {
    return { ...this.state };
  }

  public subscribe(listener: SyncStateListener): () => void {
    this.listeners.add(listener);
    listener(this.getSyncState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private updateState(partial: Partial<SyncState>) {
    this.state = { ...this.state, ...partial };
    this.listeners.forEach((l) => l(this.getSyncState()));
  }

  /** Attach browser sync triggers for the lifetime of the app. */
  public init(): () => void {
    if (this.initialized || typeof window === 'undefined') return () => {};
    this.initialized = true;

    const reconnect = () => this.scheduleDebouncedSync(0);
    const foreground = () => {
      if (document.visibilityState === 'visible') this.scheduleDebouncedSync(1000);
    };

    window.addEventListener('online', reconnect);
    document.addEventListener('visibilitychange', foreground);
    this.startPeriodicSync();

    return () => {
      window.removeEventListener('online', reconnect);
      document.removeEventListener('visibilitychange', foreground);
      this.stopPeriodicSync();
      if (this.debounceTimer !== null) clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
      this.initialized = false;
    };
  }

  public startPeriodicSync(intervalMs = SYNC_INTERVAL_MS): void {
    this.stopPeriodicSync();
    this.syncTimer = setInterval(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine && (typeof document === 'undefined' || !document.hidden)) {
        void this.runFullSync().catch(() => {});
      }
    }, intervalMs);
  }

  public stopPeriodicSync(): void {
    if (this.syncTimer !== null) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
  }

  /**
   * Schedules a debounced sync pass (useful when multiple writes occur in quick succession).
   */
  public scheduleDebouncedSync(delayMs = 1500): void {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (this.debounceTimer !== null) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      this.runFullSync().catch(() => {});
    }, delayMs);
  }

  /**
   * Primary entry point: Runs complete synchronization cycle.
   */
  public async runFullSync(): Promise<{ success: boolean; error?: string }> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { success: false, error: 'Device is offline' };
    }

    if (this.isSyncing) {
      this.syncRequested = true;
      return { success: true };
    }

    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, error: 'Supabase client not configured' };

    this.isSyncing = true;
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (!session?.user) return { success: false, error: 'User is not authenticated' };

      const userId = session.user.id;
      this.updateState({ isSyncing: true, lastError: null, statusMessage: 'Connecting to Cloud...' });

      // 1. Upload Pending EPUB Binaries & Cover Thumbnails
      this.updateState({ statusMessage: 'Uploading book files to Cloud Storage...' });
      const uploadError = await this.uploadPendingBinaries(userId);

      // 2. Push Outbox Batch
      this.updateState({ statusMessage: 'Pushing outbox changes...' });
      await this.pushOutboxBatch(userId);

      // 3. Pull Delta Changes via Server Monotonic Sequence
      this.updateState({ statusMessage: 'Pulling remote changes...' });
      await this.pullDeltaChanges(userId);

      const now = new Date().toISOString();
      this.updateState({
        isSyncing: false,
        lastSyncAt: now,
        lastError: uploadError,
        statusMessage: uploadError || 'Cloud sync complete',
      });

      return uploadError ? { success: false, error: uploadError } : { success: true };
    } catch (err: any) {
      const errorMessage = err?.message || 'Sync failed';
      console.error('[SyncEngine] Error during full sync:', err);
      this.updateState({
        isSyncing: false,
        lastError: errorMessage,
        statusMessage: `Sync failed: ${errorMessage}`,
      });
      return { success: false, error: errorMessage };
    } finally {
      this.isSyncing = false;
      if (this.syncRequested) {
        this.syncRequested = false;
        this.scheduleDebouncedSync(300);
      }
      setTimeout(() => {
        if (!this.isSyncing) {
          this.updateState({ statusMessage: null });
        }
      }, 3000);
    }
  }

  /**
   * Phase 1: Uploads raw .epub binaries to storage bucket `epubs` and covers to `covers`.
   */
  public async uploadPendingBinaries(userId: string): Promise<string | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return 'Cloud storage is unavailable.';

    let uploadError: string | null = null;
    const pendingList = await db.pending_uploads.where('userId').equals(userId).toArray();
    for (const pending of pendingList) {
      try {
        const book = await db.books.get(pending.bookId);
        if (!book || book.userId !== userId || book.deletedAt) continue;
        const epubSize = storedSize(pending.blob);
        if (!epubSize || epubSize !== book.fileSize) {
          throw new Error('The original EPUB is needed to finish cloud sync.');
        }
        const grant = await requestEpubStorage(supabase, 'reserve', book.id, epubSize);
        let completed = grant;
        if (!grant.complete) {
          if (!grant.path || !grant.token) throw new Error('Cloud upload grant was incomplete.');
          const { error } = await supabase.storage.from('epubs').uploadToSignedUrl(grant.path, grant.token, asBlob(pending.blob, 'application/epub+zip'), {
            contentType: 'application/epub+zip',
          });
          completed = await requestEpubStorage(supabase, 'complete', book.id, epubSize)
            .catch((completionError) => { throw error ? new Error('Upload interrupted. Retry cloud sync.') : completionError; });
        }
        if (!completed.complete || !completed.path) throw new Error('Cloud upload is incomplete.');
        const epubPath = completed.path;

        // Upload Cover thumbnail if present
        let coverPath: string | null = null;
        if (book.coverThumbnail) {
          coverPath = `${userId}/${pending.bookId}.webp`;
          const { error: coverError } = await supabase.storage
            .from('covers')
            .upload(coverPath, asBlob(book.coverThumbnail, 'image/webp'), {
              contentType: 'image/webp',
              upsert: true,
            });
          if (coverError) {
            console.warn('[SyncEngine] Cover upload warning:', coverError);
          }
        }

        const now = new Date().toISOString();
        const hlc = getDefaultHlc().now();

        await db.transaction('rw', [db.books, db.sync_outbox, db.pending_uploads], async () => {
          const current = await db.books.get(book.id);
          if (!current || current.deletedAt || current.userId !== userId || current.fileHash !== book.fileHash) return;
          await db.books.put({
            ...current,
            epubStoragePath: epubPath,
            ...(coverPath ? { coverStoragePath: coverPath } : {}),
            cloudSyncStatus: 'synced',
            updatedAt: now,
            hlc,
          });
          await db.sync_outbox.put({ entityType: 'books', entityId: book.id, hlc, createdAt: now });
          await db.pending_uploads.delete(book.id);
        });
      } catch (error) {
        uploadError ??= error instanceof Error ? error.message : 'Cloud upload failed.';
        await db.pending_uploads.update(pending.bookId, { retryCount: pending.retryCount + 1 });
      }
    }
    return uploadError;
  }

  /**
   * Phase 2: Drains `sync_outbox` in dependency order and upserts to Supabase PostgreSQL.
   */
  public async pushOutboxBatch(userId: string): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const outboxItems = await db.sync_outbox.orderBy('seq').limit(100).toArray();
    if (outboxItems.length === 0) return;

    const grouped = new Map<string, typeof outboxItems>();
    for (const item of outboxItems) {
      const key = `${item.entityType}:${item.entityId}`;
      const entries = grouped.get(key);
      if (entries) entries.push(item);
      else grouped.set(key, [item]);
    }

    const successfulSeqs: number[] = [];
    const failedTables: SyncEntityType[] = [];
    for (const entityType of SYNC_ENTITY_ORDER) {
      const items = Array.from(grouped.values(), (entries) => entries[0])
        .filter((item) => item.entityType === entityType);
      if (items.length === 0) continue;

      try {
        switch (entityType) {
          case 'books': {
            const rows: any[] = [];
            const itemSeqs: number[] = [];
            for (const item of items) {
              const book = await db.books.get(item.entityId);
              if (book && book.userId === userId && (book.deletedAt || book.epubStoragePath)) {
                rows.push({
                  user_id: book.userId,
                  id: book.id,
                  file_hash: book.fileHash,
                  file_size: book.fileSize,
                  opf_identifier: book.opfIdentifier,
                  title: book.title,
                  author: book.author,
                  language: book.language || 'en',
                  publisher: book.publisher,
                  description: book.description,
                  published_date: book.publishedDate,
                  series: book.series,
                  series_index: book.seriesIndex,
                  metadata_overrides: book.metadataOverrides || {},
                  reading_status: book.readingStatus,
                  total_chars: book.totalChars,
                  total_locations: book.totalLocations,
                  spine: book.spine,
                  toc: book.toc,
                  location_map: book.locationMap,
                  canonical_position: book.canonicalPosition,
                  cover_storage_path: book.coverStoragePath,
                  epub_storage_path: book.epubStoragePath,
                  last_read_at: book.lastReadAt,
                  created_at: book.createdAt,
                  updated_at: book.updatedAt,
                  deleted_at: book.deletedAt,
                  hlc: book.hlc,
                });
                if (item.seq !== undefined) itemSeqs.push(item.seq);
              }
            }
            if (rows.length > 0) {
              const { error } = await supabase.from('books').upsert(rows, { onConflict: 'user_id,id' });
              if (error) throw error;
              successfulSeqs.push(...itemSeqs);
            }
            break;
          }

          case 'collections': {
            const rows: any[] = [];
            const itemSeqs: number[] = [];
            for (const item of items) {
              const col = await db.collections.get(item.entityId);
              if (col && col.userId === userId) {
                rows.push({
                  user_id: col.userId,
                  id: col.id,
                  name: col.name,
                  description: col.description,
                  sort_order: col.sortOrder,
                  created_at: col.createdAt,
                  updated_at: col.updatedAt,
                  deleted_at: col.deletedAt,
                  hlc: col.hlc,
                });
                if (item.seq !== undefined) itemSeqs.push(item.seq);
              }
            }
            if (rows.length > 0) {
              const { error } = await supabase.from('collections').upsert(rows, { onConflict: 'user_id,id' });
              if (error) throw error;
              successfulSeqs.push(...itemSeqs);
            }
            break;
          }

          case 'book_collections': {
            const rows: any[] = [];
            const itemSeqs: number[] = [];
            for (const item of items) {
              const [bId, cId] = item.entityId.split(':');
              const bc = await db.book_collections.get([bId, cId]);
              if (bc && bc.userId === userId) {
                rows.push({
                  user_id: bc.userId,
                  book_id: bc.bookId,
                  collection_id: bc.collectionId,
                  created_at: bc.createdAt,
                  updated_at: bc.updatedAt,
                  deleted_at: bc.deletedAt,
                  hlc: bc.hlc,
                });
                if (item.seq !== undefined) itemSeqs.push(item.seq);
              }
            }
            if (rows.length > 0) {
              const { error } = await supabase
                .from('book_collections')
                .upsert(rows, { onConflict: 'user_id,book_id,collection_id' });
              if (error) throw error;
              successfulSeqs.push(...itemSeqs);
            }
            break;
          }

          case 'device_reading_states': {
            const rows: any[] = [];
            const itemSeqs: number[] = [];
            for (const item of items) {
              const [uId, bId, dId] = item.entityId.split(':');
              const state = await db.device_reading_states.get([uId || userId, bId, dId]);
              if (state && state.userId === userId) {
                rows.push({
                  user_id: state.userId,
                  book_id: state.bookId,
                  device_id: ensureValidUuid(state.deviceId),
                  device_name: state.deviceName,
                  anchor: state.anchor,
                  global_location: state.globalLocation,
                  progress_percentage: state.progressPercentage,
                  chapter_title: state.chapterTitle,
                  updated_at: state.updatedAt,
                  hlc: state.hlc,
                });
                if (item.seq !== undefined) itemSeqs.push(item.seq);
              }
            }
            if (rows.length > 0) {
              const { error } = await supabase
                .from('device_reading_states')
                .upsert(rows, { onConflict: 'user_id,book_id,device_id' });
              if (error) throw error;
              successfulSeqs.push(...itemSeqs);
            }
            break;
          }

          case 'annotations': {
            const rows: any[] = [];
            const itemSeqs: number[] = [];
            for (const item of items) {
              const ann = await db.annotations.get(item.entityId);
              if (ann && ann.userId === userId) {
                rows.push({
                  user_id: ann.userId,
                  id: ann.id,
                  book_id: ann.bookId,
                  spine_index: ann.spineIndex,
                  type: ann.type,
                  color: ann.color,
                  note: ann.note,
                  chapter_title: ann.chapterTitle,
                  global_location: ann.globalLocation,
                  anchor: ann.anchor,
                  created_at: ann.createdAt,
                  updated_at: ann.updatedAt,
                  deleted_at: ann.deletedAt,
                  hlc: ann.hlc,
                });
                if (item.seq !== undefined) itemSeqs.push(item.seq);
              }
            }
            if (rows.length > 0) {
              const { error } = await supabase.from('annotations').upsert(rows, { onConflict: 'user_id,id' });
              if (error) throw error;
              successfulSeqs.push(...itemSeqs);
            }
            break;
          }

          case 'vocabulary_items': {
            const rows: any[] = [];
            const itemSeqs: number[] = [];
            for (const item of items) {
              const voc = await db.vocabulary_items.get(item.entityId);
              if (voc && voc.userId === userId) {
                rows.push({
                  user_id: voc.userId,
                  id: voc.id,
                  book_id: voc.bookId,
                  book_title: voc.bookTitle,
                  word: voc.word,
                  lemma: voc.lemma,
                  part_of_speech: voc.partOfSpeech,
                  phonetics: voc.phonetics,
                  definition: voc.definition,
                  context_sentence: voc.contextSentence,
                  user_notes: voc.userNotes,
                  anchor: voc.anchor,
                  status: voc.status,
                  review_count: voc.reviewCount,
                  next_review_at: voc.nextReviewAt,
                  created_at: voc.createdAt,
                  updated_at: voc.updatedAt,
                  deleted_at: voc.deletedAt,
                  hlc: voc.hlc,
                });
                if (item.seq !== undefined) itemSeqs.push(item.seq);
              }
            }
            if (rows.length > 0) {
              const { error } = await supabase.from('vocabulary_items').upsert(rows, { onConflict: 'user_id,id' });
              if (error) throw error;
              successfulSeqs.push(...itemSeqs);
            }
            break;
          }

          case 'reading_sessions': {
            const rows: any[] = [];
            const itemSeqs: number[] = [];
            for (const item of items) {
              const sess = await db.reading_sessions.get(item.entityId);
              if (sess && sess.userId === userId) {
                rows.push({
                  user_id: sess.userId,
                  id: sess.id,
                  book_id: sess.bookId,
                  device_id: ensureValidUuid(sess.deviceId),
                  started_at: sess.startedAt,
                  ended_at: sess.endedAt,
                  local_date: sess.localDate,
                  timezone: sess.timezone,
                  active_duration_seconds: Math.max(15, Math.min(86400, sess.activeDurationSeconds)),
                  pages_turned: sess.pagesTurned,
                  characters_read: sess.charactersRead,
                  words_read: sess.wordsRead,
                  start_global_location: sess.startGlobalLocation,
                  end_global_location: sess.endGlobalLocation,
                  created_at: sess.startedAt,
                });
                if (item.seq !== undefined) itemSeqs.push(item.seq);
              }
            }
            if (rows.length > 0) {
              const { error } = await supabase.from('reading_sessions').upsert(rows, { onConflict: 'user_id,id' });
              if (error) throw error;
              successfulSeqs.push(...itemSeqs);
            }
            break;
          }

          case 'user_preferences': {
            const rows: any[] = [];
            const itemSeqs: number[] = [];
            for (const item of items) {
              const pref = await db.user_preferences.get(item.entityId);
              if (pref && pref.userId === userId) {
                rows.push({
                  user_id: pref.userId,
                  theme: pref.theme,
                  daily_goal_minutes: pref.dailyGoalMinutes,
                  typography_mobile: pref.typographyMobile,
                  typography_desktop: pref.typographyDesktop,
                  updated_at: pref.updatedAt,
                  hlc: pref.hlc,
                });
                if (item.seq !== undefined) itemSeqs.push(item.seq);
              }
            }
            if (rows.length > 0) {
              const { error } = await supabase.from('user_preferences').upsert(rows, { onConflict: 'user_id' });
              if (error) throw error;
              successfulSeqs.push(...itemSeqs);
            }
            break;
          }
        }
      } catch (tableErr) {
        failedTables.push(entityType);
        console.warn(`[SyncEngine] Error pushing outbox for ${entityType}:`, tableErr);
      }
    }

    const accepted = new Set(successfulSeqs);
    const acknowledged = Array.from(grouped.values())
      .filter(([item]) => item.seq !== undefined && accepted.has(item.seq))
      .flat();
    if (acknowledged.length) {
      await db.transaction('rw', db.sync_outbox, async () => {
        const seqs = acknowledged.map((item) => item.seq!);
        const current = await db.sync_outbox.bulkGet(seqs);
        const drained = seqs.filter((_, index) => current[index]?.hlc === acknowledged[index].hlc);
        await db.sync_outbox.bulkDelete(drained);
      });
    }
    if (failedTables.length) throw new Error(`Could not sync ${failedTables.join(', ')}. Try again.`);
  }

  /**
   * Phase 3: Pulls delta changes using PostgreSQL's server_revision cursor.
   */
  public async pullDeltaChanges(userId: string): Promise<void> {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const backend = getSupabaseCredentials()?.url ?? 'default';
    const cursorKey = `revision:${backend}:${userId}`;
    const cursorRecord = await db.sync_cursors.get(cursorKey);
    let currentCursor = typeof cursorRecord?.value === 'number' ? cursorRecord.value : 0;
    let maxRevisionObserved = currentCursor;

    // 1. Books
    const { data: remoteBooks, error: booksErr } = await supabase
      .from('books')
      .select('*')
      .eq('user_id', userId)
      .gt('server_revision', currentCursor)
      .order('server_revision', { ascending: true })
      .limit(500);

    if (booksErr) throw booksErr;
    if (remoteBooks) {
      for (const row of remoteBooks) {
        if (!row.id || !row.user_id) continue;
        const local = await db.books.get(row.id);
        const shouldApply = !local || compareHlc(row.hlc, local.hlc) >= 0;

        if (shouldApply) {
          // If remote book has cover_storage_path and local has no coverThumbnail, fetch it
          let coverBlob = local?.coverThumbnail || null;
          if (!coverBlob && row.cover_storage_path) {
            try {
              const { data: blobData } = await supabase.storage.from('covers').download(row.cover_storage_path);
              if (blobData) coverBlob = await blobToStoredBytes(blobData);
            } catch {
              // Non-blocking cover fetch
            }
          }

          const mergedBook: LocalBookRecord = {
            id: row.id,
            userId: row.user_id,
            fileHash: row.file_hash,
            fileSize: Number(row.file_size),
            opfIdentifier: row.opf_identifier,
            title: row.title,
            author: row.author,
            language: row.language,
            publisher: row.publisher,
            description: row.description,
            publishedDate: row.published_date,
            series: row.series,
            seriesIndex: row.series_index ? Number(row.series_index) : null,
            metadataOverrides: row.metadata_overrides || {},
            readingStatus: row.reading_status,
            totalChars: row.total_chars,
            totalLocations: row.total_locations,
            spine: row.spine || [],
            toc: row.toc || [],
            locationMap: row.location_map || [],
            canonicalPosition: row.canonical_position,
            coverThumbnail: coverBlob,
            coverStoragePath: row.cover_storage_path,
            epubStoragePath: row.epub_storage_path,
            isDownloaded: local?.isDownloaded ?? false,
            cloudSyncStatus: 'synced',
            lastReadAt: row.last_read_at,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            deletedAt: row.deleted_at,
            hlc: row.hlc,
          };

          await db.books.put(mergedBook);
        }

        if (row.server_revision > maxRevisionObserved) {
          maxRevisionObserved = row.server_revision;
        }
      }
    }

    // 2. Collections
    const { data: remoteCols } = await supabase
      .from('collections')
      .select('*')
      .eq('user_id', userId)
      .gt('server_revision', currentCursor)
      .order('server_revision', { ascending: true })
      .limit(500);

    if (remoteCols) {
      for (const row of remoteCols) {
        if (!row.id || !row.user_id) continue;
        const local = await db.collections.get(row.id);
        if (!local || compareHlc(row.hlc, local.hlc) >= 0) {
          const col: CollectionRecord = {
            id: row.id,
            userId: row.user_id,
            name: row.name,
            description: row.description,
            sortOrder: row.sort_order,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            deletedAt: row.deleted_at,
            hlc: row.hlc,
          };
          await db.collections.put(col);
        }
        if (row.server_revision > maxRevisionObserved) maxRevisionObserved = row.server_revision;
      }
    }

    // 3. Book Collections
    const { data: remoteBCols } = await supabase
      .from('book_collections')
      .select('*')
      .eq('user_id', userId)
      .gt('server_revision', currentCursor)
      .order('server_revision', { ascending: true })
      .limit(500);

    if (remoteBCols) {
      for (const row of remoteBCols) {
        if (!row.book_id || !row.collection_id) continue;
        const local = await db.book_collections.get([row.book_id, row.collection_id]);
        if (!local || compareHlc(row.hlc, local.hlc) >= 0) {
          const bc: BookCollectionRecord = {
            userId: row.user_id,
            bookId: row.book_id,
            collectionId: row.collection_id,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            deletedAt: row.deleted_at,
            hlc: row.hlc,
          };
          await db.book_collections.put(bc);
        }
        if (row.server_revision > maxRevisionObserved) maxRevisionObserved = row.server_revision;
      }
    }

    // 4. Device Reading States
    const { data: remoteStates } = await supabase
      .from('device_reading_states')
      .select('*')
      .eq('user_id', userId)
      .gt('server_revision', currentCursor)
      .order('server_revision', { ascending: true })
      .limit(500);

    if (remoteStates) {
      for (const row of remoteStates) {
        if (!row.user_id || !row.book_id || !row.device_id) continue;
        const local = await db.device_reading_states.get([row.user_id, row.book_id, row.device_id]);
        if (!local || compareHlc(row.hlc, local.hlc) >= 0) {
          const state: DeviceReadingStateRecord = {
            userId: row.user_id,
            bookId: row.book_id,
            deviceId: row.device_id,
            deviceName: row.device_name,
            anchor: row.anchor,
            globalLocation: row.global_location,
            progressPercentage: Number(row.progress_percentage),
            chapterTitle: row.chapter_title,
            updatedAt: row.updated_at,
            hlc: row.hlc,
          };
          await db.device_reading_states.put(state);
        }
        if (row.server_revision > maxRevisionObserved) maxRevisionObserved = row.server_revision;
      }
    }

    // 5. Annotations
    const { data: remoteAnns } = await supabase
      .from('annotations')
      .select('*')
      .eq('user_id', userId)
      .gt('server_revision', currentCursor)
      .order('server_revision', { ascending: true })
      .limit(500);

    if (remoteAnns) {
      for (const row of remoteAnns) {
        if (!row.id || !row.user_id) continue;
        const local = await db.annotations.get(row.id);
        if (!local || compareHlc(row.hlc, local.hlc) >= 0) {
          const ann: AnnotationRecord = {
            id: row.id,
            userId: row.user_id,
            bookId: row.book_id,
            spineIndex: row.spine_index,
            type: row.type,
            color: row.color,
            note: row.note,
            chapterTitle: row.chapter_title,
            globalLocation: row.global_location,
            anchor: row.anchor,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            deletedAt: row.deleted_at,
            hlc: row.hlc,
          };
          await db.annotations.put(ann);
        }
        if (row.server_revision > maxRevisionObserved) maxRevisionObserved = row.server_revision;
      }
    }

    // 6. Vocabulary Items
    const { data: remoteVocs } = await supabase
      .from('vocabulary_items')
      .select('*')
      .eq('user_id', userId)
      .gt('server_revision', currentCursor)
      .order('server_revision', { ascending: true })
      .limit(500);

    if (remoteVocs) {
      for (const row of remoteVocs) {
        if (!row.id || !row.user_id) continue;
        const local = await db.vocabulary_items.get(row.id);
        if (!local || compareHlc(row.hlc, local.hlc) >= 0) {
          const item: VocabularyItemRecord = {
            id: row.id,
            userId: row.user_id,
            bookId: row.book_id,
            bookTitle: row.book_title,
            word: row.word,
            lemma: row.lemma,
            partOfSpeech: row.part_of_speech,
            phonetics: row.phonetics,
            definition: row.definition,
            contextSentence: row.context_sentence,
            userNotes: row.user_notes,
            anchor: row.anchor,
            status: row.status,
            reviewCount: row.review_count,
            nextReviewAt: row.next_review_at,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            deletedAt: row.deleted_at,
            hlc: row.hlc,
          };
          await db.vocabulary_items.put(item);
        }
        if (row.server_revision > maxRevisionObserved) maxRevisionObserved = row.server_revision;
      }
    }

    // 7. Reading Sessions (Append-only immutable)
    const { data: remoteSessions } = await supabase
      .from('reading_sessions')
      .select('*')
      .eq('user_id', userId)
      .gt('server_revision', currentCursor)
      .order('server_revision', { ascending: true })
      .limit(500);

    if (remoteSessions) {
      for (const row of remoteSessions) {
        if (!row.id || !row.user_id) continue;
        const local = await db.reading_sessions.get(row.id);
        if (!local) {
          const sess: ReadingSessionRecord = {
            id: row.id,
            userId: row.user_id,
            bookId: row.book_id,
            deviceId: row.device_id,
            startedAt: row.started_at,
            endedAt: row.ended_at,
            localDate: row.local_date,
            timezone: row.timezone,
            activeDurationSeconds: row.active_duration_seconds,
            pagesTurned: row.pages_turned,
            charactersRead: row.characters_read,
            wordsRead: row.words_read,
            startGlobalLocation: row.start_global_location,
            endGlobalLocation: row.end_global_location,
          };
          await db.reading_sessions.put(sess);
        }
        if (row.server_revision > maxRevisionObserved) maxRevisionObserved = row.server_revision;
      }
    }

    // 8. User Preferences
    const { data: remotePrefs } = await supabase
      .from('user_preferences')
      .select('*')
      .eq('user_id', userId)
      .gt('server_revision', currentCursor)
      .order('server_revision', { ascending: true })
      .limit(10);

    if (remotePrefs && remotePrefs.length > 0) {
      for (const row of remotePrefs) {
        if (!row.user_id) continue;
        const local = await db.user_preferences.get(row.user_id);
        if (!local || compareHlc(row.hlc, local.hlc) >= 0) {
          const pref: UserPreferencesRecord = {
            userId: row.user_id,
            theme: row.theme,
            dailyGoalMinutes: row.daily_goal_minutes,
            typographyMobile: row.typography_mobile,
            typographyDesktop: row.typography_desktop,
            updatedAt: row.updated_at,
            hlc: row.hlc,
          };
          await db.user_preferences.put(pref);
        }
        if (row.server_revision > maxRevisionObserved) maxRevisionObserved = row.server_revision;
      }
    }

    // Advance cursor if changes were processed
    if (maxRevisionObserved > currentCursor) {
      await db.sync_cursors.put({ key: cursorKey, value: maxRevisionObserved });
    }
  }

  /**
   * Downloads a book from Supabase Storage on-demand if not yet downloaded on this device (ADR-007 §3).
   */
  public async downloadCloudBook(
    bookId: string,
    onProgress?: (percent: number) => void,
  ): Promise<{ success: boolean; error?: string }> {
    const book = await db.books.get(bookId);
    if (!book) return { success: false, error: 'Book record not found' };

    if (book.isDownloaded) return { success: true };

    const supabase = getSupabaseClient();
    if (!supabase) return { success: false, error: 'Supabase client not available' };

    const storagePath = book.epubStoragePath || `${book.userId}/${book.id}.epub`;

    onProgress?.(15);
    const { data: blob, error } = await supabase.storage.from('epubs').download(storagePath);

    if (error || !blob) {
      return { success: false, error: error?.message || 'Download failed' };
    }

    onProgress?.(50);
    try {
      const buffer = await blob.arrayBuffer();
      const worker = await createImportWorker();
      try {
        await new Promise<void>((resolve, reject) => {
          const request: ImportWorkerRequest = {
            type: 'IMPORT_EPUB_BUFFER',
            requestId: crypto.randomUUID(),
            userId: book.userId,
            fileName: storagePath,
            cacheBookId: bookId,
            buffer,
          };
          worker.onmessage = ({ data }: MessageEvent<ImportWorkerResponse>) => {
            if (data.requestId !== request.requestId) return;
            if (data.type === 'IMPORT_PROGRESS') onProgress?.(50 + Math.round(data.percent / 2));
            else if (data.type === 'IMPORT_SUCCESS') resolve();
            else if (data.type === 'IMPORT_ERROR') reject(new Error(data.message));
          };
          worker.onerror = () => reject(new Error('The EPUB processing worker failed.'));
          worker.onmessageerror = () => reject(new Error('Could not read the EPUB worker response.'));
          worker.postMessage(request, [buffer]);
        });
      } finally {
        worker.terminate();
      }
      return { success: true };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Book processing failed' };
    }
  }
}

export const syncEngine = SyncEngine.getInstance();
