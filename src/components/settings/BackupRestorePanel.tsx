import { BookRepository } from '../../db/repositories/BookRepository';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { formatLocalDateYYYYMMDD } from '../../engine/heartbeat';
import React, { useState, useRef } from 'react';
import { BackupClient } from '../../db/backup-client';
import { Archive, Download, Upload, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

export const BackupRestorePanel: React.FC<{ userId?: string }> = ({ userId = 'local' }) => {
  const activeBooks = useLiveQuery(() => BookRepository.getShelf(userId), [userId]) ?? [];
  const annotations = useLiveQuery(() => db.annotations.where('userId').equals(userId).filter((note) => !note.deletedAt).toArray(), [userId]) ?? [];

  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const client = useRef<BackupClient | null>(null);
  const runBackup = (request: Parameters<BackupClient['run']>[0]) => {
    client.current ??= new BackupClient();
    return client.current.run(request);
  };
  React.useEffect(() => () => client.current?.dispose(), []);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExportJson = async () => {
    setExporting(true);
    setMessage(null);
    try {
      const result = await runBackup({ type: 'EXPORT_JSON', userId });
      if (result.type !== 'EXPORT') throw new Error('Unexpected backup response.');
      const blob = result.blob;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dogear_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMessage({ text: 'Metadata snapshot exported successfully!' });
    } catch (err: any) {
      setMessage({ text: err.message || 'Export failed.', error: true });
    } finally {
      setExporting(false);
    }
  };

  const handleExportZip = async () => {
    setExporting(true);
    setMessage(null);
    try {
      const result = await runBackup({ type: 'EXPORT_ZIP', userId });
      if (result.type !== 'EXPORT') throw new Error('Unexpected backup response.');
      const blob = result.blob;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dogear_full_archive_${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      setMessage({ text: 'Full library archive exported successfully!' });
    } catch (err: any) {
      setMessage({ text: err.message || 'Full archive export failed.', error: true });
    } finally {
      setExporting(false);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];

    setRestoring(true);
    setMessage(null);

    try {
      const buffer = await file.arrayBuffer();
      const result = await runBackup({ type: 'RESTORE', buffer });
      if (result.type !== 'RESTORE') throw new Error('Unexpected restore response.');
      const res = result.stats;
      setMessage({
        text: `Restore complete: ${res.restoredBooks} books, ${res.restoredAnnotations} annotations, and ${res.restoredVocabulary} vocabulary items restored!`,
      });
    } catch (err: any) {
      setMessage({ text: err.message || 'Failed to restore backup.', error: true });
    } finally {
      setRestoring(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExportNotesMarkdown = () => {
    let md = `# Inglenook — Reading notes\n\n`;
    md += `*Exported on ${new Date().toLocaleDateString()}*\n\n---\n\n`;

    const groupedByBook: Record<string, typeof annotations> = {};
    for (const ann of annotations) {
      if (!groupedByBook[ann.bookId]) groupedByBook[ann.bookId] = [];
      groupedByBook[ann.bookId].push(ann);
    }

    for (const [bookId, anns] of Object.entries(groupedByBook)) {
      const book = activeBooks.find((b) => b.id === bookId);
      const title = book?.metadataOverrides.title || book?.title || 'Unknown Book';
      const author = book?.metadataOverrides.author || book?.author || 'Unknown Author';

      md += `## ${title}\n*by ${author}*\n\n`;
      for (const ann of anns) {
        if (ann.type === 'bookmark') {
          md += `- **Bookmark** at Chapter ${ann.spineIndex + 1}\n`;
        } else {
          md += `> "${ann.anchor.quote.exact}"\n\n`;
          if (ann.note) {
            md += `  **Note:** *${ann.note}*\n\n`;
          }
        }
      }
      md += `\n---\n\n`;
    }

    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reading-notes-${formatLocalDateYYYYMMDD()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-stone-100/50 dark:bg-stone-800/40 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-5 sm:p-6 space-y-5 text-xs text-stone-800 dark:text-stone-200">
      <div className="flex items-center gap-2 pb-3 border-b border-stone-200 dark:border-stone-800">
        <Archive className="w-5 h-5 text-amber-600" />
        <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">
          Library backups
        </h3>
      </div>

      <p className="text-[11px] text-stone-500">
        Save a copy of your reading history or restore a previous Inglenook backup.
      </p>

      {/* Export Options */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          onClick={handleExportJson}
          disabled={exporting || restoring}
          className="p-4 bg-stone-100 dark:bg-stone-900/60 hover:bg-stone-200/70 dark:hover:bg-stone-800/80 border border-stone-200 dark:border-stone-800 rounded-2xl flex flex-col items-start gap-2 text-left transition shadow-xs"
        >
          <div className="p-2 bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-400 rounded-xl">
            <Download className="w-4 h-4" />
          </div>
          <div>
            <p className="font-semibold text-stone-900 dark:text-stone-100">Back up reading history</p>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Save your book list, progress, notes, and saved words as a JSON file.
            </p>
          </div>
        </button>

        <button
          onClick={handleExportZip}
          disabled={exporting || restoring}
          className="p-4 bg-stone-100 dark:bg-stone-900/60 hover:bg-stone-200/70 dark:hover:bg-stone-800/80 border border-stone-200 dark:border-stone-800 rounded-2xl flex flex-col items-start gap-2 text-left transition shadow-xs"
        >
          <div className="p-2 bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-400 rounded-xl">
            <Archive className="w-4 h-4" />
          </div>
          <div>
            <p className="font-semibold text-stone-900 dark:text-stone-100">Back up books and reading history</p>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Save your reading history and books available on this device as a ZIP file.
            </p>
          </div>
        </button>
      </div>

      <button type="button" onClick={handleExportNotesMarkdown} disabled={!annotations.length}
        className="min-h-11 px-4 rounded-xl border border-stone-400/50 disabled:opacity-50"
      >
        Download reading notes (.md)
      </button>
      {!annotations.length && <p>Highlights, notes, and bookmarks you save will be available here.</p>}

      {/* Restore Section */}
      <div className="pt-2 border-t border-stone-200 dark:border-stone-800 space-y-3">
        <h4 className="font-semibold text-stone-900 dark:text-stone-100">Restore Library</h4>
        <p className="text-[11px] text-stone-500">
          Choose an Inglenook backup to add it to your library.
        </p>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.zip"
          onChange={handleRestoreFile}
          className="hidden"
        />

        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={exporting || restoring}
          className="px-4 py-2 bg-stone-200 hover:bg-stone-300 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-medium flex items-center gap-2 transition"
        >
          {restoring ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
              <span>Restoring records...</span>
            </>
          ) : (
            <>
              <Upload className="w-4 h-4" />
              <span>Select Backup File (.json / .zip)</span>
            </>
          )}
        </button>
      </div>

      {message && (
        <div
          className={`p-3 rounded-xl flex items-center gap-2 ${
            message.error
              ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900'
              : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
          }`}
        >
          {message.error ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}
    </div>
  );
};
