import React, { useState, useRef } from 'react';
import { BackupRestoreService } from '../../db/backup';
import { Archive, Download, Upload, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

export const BackupRestorePanel: React.FC = () => {
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExportJson = async () => {
    setExporting(true);
    setMessage(null);
    try {
      const jsonStr = await BackupRestoreService.exportJsonSnapshot();
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vigilant_memory_backup_${new Date().toISOString().slice(0, 10)}.json`;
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
      const zipBytes = await BackupRestoreService.exportFullZipArchive();
      const blob = new Blob([zipBytes as BlobPart], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vigilant_memory_full_archive_${new Date().toISOString().slice(0, 10)}.zip`;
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
      const res = await BackupRestoreService.restoreBackup(buffer);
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

  return (
    <div className="bg-stone-100/50 dark:bg-stone-800/40 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-5 sm:p-6 space-y-5 text-xs text-stone-800 dark:text-stone-200">
      <div className="flex items-center gap-2 pb-3 border-b border-stone-200 dark:border-stone-800">
        <Archive className="w-5 h-5 text-amber-600" />
        <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">
          Data Backup & Portability
        </h3>
      </div>

      <p className="text-[11px] text-stone-500">
        You own 100% of your reading data. Export portable JSON snapshots or complete ZIP archives containing all books, highlights, vocabulary, and reading sessions.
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
            <p className="font-semibold text-stone-900 dark:text-stone-100">Metadata & Notes (.json)</p>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Lightweight snapshot of library, reading positions, annotations, and vocabulary.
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
            <p className="font-semibold text-stone-900 dark:text-stone-100">Full Archive (.zip)</p>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Complete archive containing the JSON snapshot plus all raw EPUB binaries.
            </p>
          </div>
        </button>
      </div>

      {/* Restore Section */}
      <div className="pt-2 border-t border-stone-200 dark:border-stone-800 space-y-3">
        <h4 className="font-semibold text-stone-900 dark:text-stone-100">Restore Library</h4>
        <p className="text-[11px] text-stone-500">
          Restore from any previously exported `.json` or `.zip` backup. Records merge idempotently without duplicating books.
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
