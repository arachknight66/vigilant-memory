import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { HardDrive, Trash2, CheckCircle2 } from 'lucide-react';

interface StorageQuotaPanelProps {
  userId?: string;
}

export const StorageQuotaPanel: React.FC<StorageQuotaPanelProps> = ({ userId = 'local' }) => {
  const books =
    useLiveQuery(
      () => db.books.where('userId').equals(userId).filter((b) => !b.deletedAt).toArray(),
      [userId],
    ) || [];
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
  }, [books]);

  const usageMb = (usageBytes / (1024 * 1024)).toFixed(1);
  const quotaGb = (quotaBytes / (1024 * 1024 * 1024)).toFixed(1);
  const percentUsed = quotaBytes > 0 ? ((usageBytes / quotaBytes) * 100).toFixed(1) : '0';

  const handleOffloadBook = async (bookId: string, title: string) => {
    await db.transaction('rw', [db.books, db.book_resources], async () => {
      await db.book_resources.where('bookId').equals(bookId).delete();
      await (db.books as any).where('id').equals(bookId).modify({
        isDownloaded: false,
        updatedAt: new Date().toISOString(),
      });
    });

    setMessage(`Offloaded local resources for "${title}". Metadata and annotations are preserved.`);
    refreshStorage();
    setTimeout(() => setMessage(null), 3000);
  };

  return (
    <div className="bg-stone-100/50 dark:bg-stone-800/40 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-5 sm:p-6 space-y-5 text-xs text-stone-800 dark:text-stone-200">
      <div className="flex items-center gap-2 pb-3 border-b border-stone-200 dark:border-stone-800">
        <HardDrive className="w-5 h-5 text-amber-600" />
        <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">
          Storage & Offline Cache
        </h3>
      </div>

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
          Stores EPUB resources, covers, full-text search indexes, and offline dictionary locally in IndexedDB.
        </p>
      </div>

      {/* Book storage list */}
      <div className="space-y-3">
        <h4 className="font-semibold text-stone-900 dark:text-stone-100">Cached Books</h4>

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

                {b.isDownloaded && (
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
