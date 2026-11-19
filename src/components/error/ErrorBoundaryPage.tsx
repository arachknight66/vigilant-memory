import React, { useState } from 'react';
import { AlertTriangle, RefreshCw, Download, ChevronDown, ChevronUp, Home } from 'lucide-react';
import { BackupRestoreService } from '../../db/backup';

interface ErrorBoundaryPageProps {
  error: Error | null;
  onReset?: () => void;
}

export const ErrorBoundaryPage: React.FC<ErrorBoundaryPageProps> = ({ error, onReset }) => {
  const [showDetails, setShowDetails] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [backupSuccess, setBackupSuccess] = useState(false);

  const handleExportEmergencyBackup = async () => {
    setExporting(true);
    try {
      const jsonStr = await BackupRestoreService.exportJsonSnapshot();
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vigilant_emergency_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setBackupSuccess(true);
    } catch (e) {
      console.error('Emergency backup failed:', e);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-100 dark:bg-stone-950 flex flex-col items-center justify-center p-4 sm:p-6 selection:bg-amber-500 selection:text-white">
      {/* Ambient Crimson / Amber Lighting */}
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[400px] bg-radial from-amber-600/10 via-rose-600/5 to-transparent blur-3xl pointer-events-none" />

      <div className="max-w-lg w-full apple-floating-panel rounded-3xl p-6 sm:p-8 text-center space-y-6 z-10 shadow-2xl">
        {/* Apple Style Alert Icon */}
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto shadow-xs">
          <AlertTriangle className="w-8 h-8 stroke-[1.75]" />
        </div>

        {/* Heading & Reassurance */}
        <div className="space-y-2">
          <span className="text-[10px] uppercase font-mono tracking-widest text-amber-700 dark:text-amber-400 font-bold">
            System Recovery · Data Protected
          </span>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 dark:text-stone-100 tracking-tight">
            Spine Misalignment Detected
          </h1>
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed max-w-sm mx-auto">
            An unexpected disruption occurred while rendering this view. Your books, annotations, and reading positions remain safely preserved in local storage.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="pt-1 space-y-2.5">
          <button
            onClick={() => {
              if (onReset) onReset();
              else window.location.reload();
            }}
            className="w-full py-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-semibold text-xs shadow-md transition press-feedback flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Reload Reader</span>
          </button>

          <button
            onClick={handleExportEmergencyBackup}
            disabled={exporting}
            className="w-full py-2.5 bg-stone-200/80 hover:bg-stone-300 dark:bg-stone-800/80 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 rounded-xl font-medium text-xs transition press-feedback flex items-center justify-center gap-2 border border-stone-300/60 dark:border-stone-700/60"
          >
            <Download className="w-4 h-4 text-stone-500" />
            <span>{exporting ? 'Exporting...' : backupSuccess ? 'Backup Downloaded!' : 'Export Emergency Backup'}</span>
          </button>

          <button
            onClick={() => {
              window.location.hash = '';
              window.location.reload();
            }}
            className="w-full py-2 text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Return to Wooden Bookshelf</span>
          </button>
        </div>

        {/* Collapsible Diagnostic Details */}
        <div className="pt-2 text-left border-t border-stone-200/60 dark:border-stone-800/60">
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="w-full flex items-center justify-between text-[11px] font-medium text-stone-500 hover:text-stone-700 dark:hover:text-stone-300 transition"
          >
            <span>Diagnostic Details</span>
            {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {showDetails && (
            <div className="mt-2 p-3 bg-stone-900 text-stone-200 rounded-xl font-mono text-[10px] space-y-1.5 overflow-x-auto max-h-48 scrollbar-thin">
              <p className="text-amber-400 font-bold">{error?.name}: {error?.message}</p>
              <pre className="text-stone-400 whitespace-pre-wrap">{error?.stack}</pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
