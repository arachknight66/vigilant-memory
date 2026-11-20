import React from 'react';
import { Copy, RefreshCw, X, BookOpen } from 'lucide-react';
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
      {/* Dimmed Warm Backdrop */}
      <div
        onClick={onCancel}
        className="fixed inset-0 bg-black/60 backdrop-blur-xs animate-backdrop"
      />

      {/* Classic Apple Linen Dialog Sheet */}
      <div className="relative w-full max-w-md ibooks-linen-sheet rounded-2xl p-6 z-10 space-y-4 animate-modal">
        <div className="flex items-start justify-between border-b border-[#8e7f6f]/30 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#b45309]/15 border border-[#b45309]/30 text-[#92400e] flex items-center justify-center shadow-xs">
              <Copy className="w-4 h-4 stroke-[2]" />
            </div>
            <div>
              <h3 className="font-serif font-bold text-base text-[#2d241c] drop-shadow-[0_1px_0_rgba(255,255,255,0.8)]">
                Duplicate Detected
              </h3>
              <p className="text-[11px] text-[#6b5d4f] font-sans">
                {isExact ? 'Matching checksum edition' : 'Matching title & author'}
              </p>
            </div>
          </div>
          <button
            onClick={onCancel}
            className="p-1.5 text-[#6b5d4f] hover:text-[#2d241c] rounded-md hover:bg-black/5 transition"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Book Representation Card */}
        <div className="p-3.5 bg-[#ede4d4]/60 border border-[#8e7f6f]/25 rounded-xl flex items-center gap-3">
          <div className="w-9 h-12 bg-[#4a2810] rounded-xs shadow-md border border-[#2a1406] flex items-center justify-center shrink-0 text-[#f3c47e]">
            <BookOpen className="w-4 h-4 opacity-75" />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="font-serif font-bold text-xs text-[#2d241c] truncate">
              {existingTitle}
            </h4>
            <p className="text-[11px] text-[#705e4d] mt-0.5 leading-normal">
              {isExact
                ? 'An identical edition is already present on your shelf.'
                : 'A book with identical metadata already exists.'}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-1 flex flex-col gap-2">
          <button
            onClick={() => onResolve('replace_existing')}
            className="w-full py-2.5 px-4 ibooks-glossy-primary rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-md"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Replace Existing Copy</span>
          </button>

          <button
            onClick={() => onResolve('import_separate')}
            className="w-full py-2.5 px-4 ibooks-glossy-secondary rounded-xl text-xs font-medium cursor-pointer"
          >
            Import as Separate Copy
          </button>

          <button
            onClick={onCancel}
            className="w-full py-2 text-[#705e4d] hover:text-[#2d241c] text-xs font-medium transition cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
