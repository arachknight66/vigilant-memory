import React from 'react';
import { Copy, RefreshCw, X } from 'lucide-react';
import type { ImportDuplicatePolicy } from '../../engine/importer';

interface DuplicateModalProps {
  isOpen: boolean;
  matchType: 'exact_hash' | 'fuzzy_metadata';
  existingTitle: string;
  onResolve: (action: ImportDuplicatePolicy) => void;
  onCancel: () => void;
}

export const DuplicateModal: React.FC<DuplicateModalProps> = ({
  isOpen,
  matchType,
  existingTitle,
  onResolve,
  onCancel,
}) => {
  if (!isOpen) return null;

  const isExact = matchType === 'exact_hash';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        onClick={onCancel}
        className="fixed inset-0 bg-stone-900/50 backdrop-blur-xs animate-backdrop"
      />

      <div className="relative w-full max-w-md bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl shadow-2xl p-6 z-10 space-y-4 animate-modal text-stone-900 dark:text-stone-100">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
            <Copy className="w-5 h-5" />
            <h3 className="font-bold text-base">Duplicate Detected</h3>
          </div>
          <button
            onClick={onCancel}
            className="p-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
          {isExact ? (
            <>
              An identical edition of <strong className="font-semibold text-stone-800 dark:text-stone-100">"{existingTitle}"</strong> already exists in your library with matching file hash.
            </>
          ) : (
            <>
              A book with matching title and author (<strong className="font-semibold text-stone-800 dark:text-stone-100">"{existingTitle}"</strong>) was found in your library.
            </>
          )}
        </p>

        <div className="pt-2 flex flex-col gap-2">
          <button
            onClick={() => onResolve('replace_existing')}
            className="w-full py-2.5 px-4 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 shadow-xs transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Replace Existing Copy</span>
          </button>

          <button
            onClick={() => onResolve('import_separate')}
            className="w-full py-2.5 px-4 bg-stone-200 hover:bg-stone-300 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-medium transition"
          >
            Import as Separate Copy
          </button>

          <button
            onClick={onCancel}
            className="w-full py-2 text-stone-500 hover:text-stone-700 dark:hover:text-stone-300 text-xs transition"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
