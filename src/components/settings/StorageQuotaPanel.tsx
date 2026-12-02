import { BookRepository } from '../../db/repositories/BookRepository';
import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { getSupabaseClient } from '../../sync/supabase-client';
import { requestEpubStorage } from '../../sync/epub-storage';
import { syncEngine } from '../../sync/sync-engine';
import { HardDrive, Trash2, CheckCircle2 } from 'lucide-react';

interface StorageQuotaPanelProps {
  userId?: string;
}

export const StorageQuotaPanel: React.FC<StorageQuotaPanelProps> = ({ userId = 'local' }) => {
  const allBooks =
    useLiveQuery(
      () => BookRepository.getShelf(userId, true),
      [userId],
    ) || [];
  const books = allBooks.filter((book) => !book.deletedAt);
  const [removed, setRemoved] = useState<string[]>([]);
  const [cloudUsage, setCloudUsage] = useState<{ usedBytes: number; limitBytes: number }>();
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [usageBytes, setUsageBytes] = useState<number>(0);
  const [quotaBytes, setQuotaBytes] = useState<number>(0);
  const [message, setMessage] = useState<string | null>(null);

  const refreshStorage = () => {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then((est) => {
        setUsageBytes(est.usage || 0);
        setQuotaBytes(est.quota || 0);
      });
    }
  };

  useEffect(() => {
    refreshStorage();
  }, [allBooks.length]);

  const usageMb = (usageBytes / (1024 * 1024)).toFixed(1);
  const quotaGb = (quotaBytes / (1024 * 1024 * 1024)).toFixed(1);
  const percentUsed = quotaBytes > 0 ? ((usageBytes / quotaBytes) * 100).toFixed(1) : '0';

  useEffect(() => syncEngine.subscribe((state) => {
    setLastSync(state.lastSyncAt);
    setUploadError(state.lastError);
  }), []);

  useEffect(() => {
    if (userId === 'local') return;
    const client = getSupabaseClient();
    if (!client) return;
    let active = true;
    requestEpubStorage(client, 'usage').then(({ usedBytes, limitBytes }) => {
      if (active && typeof usedBytes === 'number' && typeof limitBytes === 'number') {
        setCloudUsage({ usedBytes, limitBytes });
        setCloudError(null);
      }
    }).catch(() => {
      if (active) setCloudError('Could not load cloud usage.');
    });
    return () => { active = false; };
  }, [userId, lastSync, removed]);

  const handleRemoveCloudBook = async (bookId: string) => {
    const client = getSupabaseClient();
    if (!client || !window.confirm('Permanently remove this uploaded EPUB from cloud storage?')) return;
    try {
      await syncEngine.runFullSync();
      await requestEpubStorage(client, 'delete', bookId);
      setRemoved((previous) => [...previous, bookId]);
      syncEngine.scheduleDebouncedSync();
      setCloudError(null);
    } catch (error) {
      setCloudError(error instanceof Error ? error.message : 'Could not remove the cloud EPUB.');
    }
  };

  const handleOffloadBook = async (bookId: string, title: string) => {
    const client = getSupabaseClient();
    if (!client) return;
    try {
      const { exists } = await requestEpubStorage(client, 'exists', bookId);
      if (!exists) throw new Error('A cloud copy is required before freeing device space.');
      await db.transaction('rw', [db.books, db.book_resources, db.book_search_chunks], async () => {
        const book = await db.books.get(bookId);
        if (!book || book.deletedAt || book.userId !== userId || book.cloudSyncStatus !== 'synced') {
          throw new Error('This book is no longer ready to offload.');
        }
        await db.book_resources.where('bookId').equals(bookId).delete();
        await db.book_search_chunks.where('bookId').equals(bookId).delete();
        await db.books.where('id').equals(bookId).modify((book) => { book.isDownloaded = false; });
      });
      setCloudError(null);
    } catch (error) {
      setCloudError(error instanceof Error ? error.message : 'Could not free device space.');
      return;
    }

    setMessage(`Offloaded local resources for "${title}". Metadata and annotations are preserved.`);
    refreshStorage();
    setTimeout(() => setMessage(null), 3000);
  };

  return (
    <div className="bg-stone-100/50 dark:bg-stone-800/40 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-5 sm:p-6 space-y-5 text-xs text-stone-800 dark:text-stone-200">
      <div className="flex items-center gap-2 pb-3 border-b border-stone-200 dark:border-stone-800">
        <HardDrive className="w-5 h-5 text-amber-600" />
        <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">
          Storage and downloads
        </h3>
      </div>

      {userId !== 'local' && (
        <div className="space-y-2">
          <h4 className="font-semibold">Cloud storage</h4>
          <p>{cloudUsage
            ? `${(cloudUsage.usedBytes / 1048576).toFixed(1)} MiB of ${(cloudUsage.limitBytes / 1048576).toFixed(0)} MiB used`
            : 'Usage unavailable'}</p>
          {uploadError && <p role="status">{uploadError}</p>}
          {allBooks.filter((book) => book.deletedAt && book.epubStoragePath && !removed.includes(book.id)).map((book) => (
            <button key={book.id} type="button" className="block underline" onClick={() => handleRemoveCloudBook(book.id)}>
              Free cloud space by removing {book.metadataOverrides.title || book.title}
            </button>
          ))}
        </div>
      )}
      {cloudError && <p role="alert">{cloudError}</p>}
      <h4 className="font-semibold">On-device storage</h4>
      {/* Storage Gauge */}
      <div className="space-y-2 p-4 bg-stone-100 dark:bg-stone-900/60 rounded-2xl border border-stone-200 dark:border-stone-800">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-stone-700 dark:text-stone-300">
            {usageMb} MB of {quotaGb} GB used
          </span>
          <span className="text-stone-400 font-mono">{percentUsed}%</span>
        </div>

        <div className="w-full bg-stone-200 dark:bg-stone-800 h-2 rounded-full overflow-hidden">
          <div
            className="bg-amber-600 h-full transition-all duration-300"
            style={{ width: `${Math.max(1, parseFloat(percentUsed))}%` }}
          />
        </div>
        <p className="text-[11px] text-stone-500">
          Books and other reading files stored on this device for offline use.
        </p>
      </div>

      {/* Book storage list */}
      <div className="space-y-3">
        <h4 className="font-semibold text-stone-900 dark:text-stone-100">Downloaded books</h4>

        {books.length === 0 ? (
          <p className="text-stone-400 text-center py-4">No books currently stored.</p>
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {books.map((b) => (
              <div
                key={b.id}
                className="p-2.5 bg-stone-100/60 dark:bg-stone-900/60 rounded-xl border border-stone-200 dark:border-stone-800 flex items-center justify-between"
              >
                <div className="truncate max-w-[70%]">
                  <p className="font-medium text-stone-900 dark:text-stone-100 truncate">
                    {b.metadataOverrides.title || b.title}
                  </p>
                  <p className="text-[10px] text-stone-400 font-mono">
                    {(b.fileSize / (1024 * 1024)).toFixed(2)} MB • {b.isDownloaded ? 'Downloaded' : 'Cloud / Offloaded'}
                  </p>
                </div>

                {b.isDownloaded && b.cloudSyncStatus === 'synced' && b.epubStoragePath && (
                  <button
                    onClick={() => handleOffloadBook(b.id, b.metadataOverrides.title || b.title)}
                    title="Offload EPUB chapter resources to free space"
                    className="px-2.5 py-1 bg-stone-200/80 hover:bg-stone-300 dark:bg-stone-800 text-stone-700 dark:text-stone-300 rounded-lg text-[11px] flex items-center gap-1 transition"
                  >
                    <Trash2 className="w-3 h-3 text-stone-400" />
                    <span>Free Space</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {message && (
        <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 rounded-xl text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
    </div>
  );
};
