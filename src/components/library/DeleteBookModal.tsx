import React, { useState, useEffect } from 'react';
import type { LocalBookRecord } from '../../types/domain';
import { Trash2, X, ShieldCheck } from 'lucide-react';

interface DeleteBookModalProps {
  book: LocalBookRecord | null;
  isOpen: boolean;
  onConfirm: (bookId: string, permanent: boolean) => void;
  onCancel: () => void;
}

export const DeleteBookModal: React.FC<DeleteBookModalProps> = ({
  book,
  isOpen,
  onConfirm,
  onCancel,
}) => {
  const [deletePermanent, setDeletePermanent] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDeletePermanent(false);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (book) onConfirm(book.id, deletePermanent);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, book, deletePermanent, onCancel, onConfirm]);

  if (!isOpen || !book) return null;

  const title = book.metadataOverrides.title || book.title;
  const author = book.metadataOverrides.author || book.author;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs animate-backdrop"
        onClick={onCancel}
      />

      {/* Classic Apple Linen Dialog Card */}
      <div
        className="relative w-full max-w-md ibooks-linen-sheet rounded-2xl overflow-hidden z-10 animate-modal flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 pb-4 flex items-start gap-3.5 border-b border-[#8e7f6f]/30">
          <div className="w-10 h-10 rounded-xl bg-[#dc2626]/15 border border-[#dc2626]/30 text-[#b91c1c] flex items-center justify-center shrink-0 shadow-xs">
            <Trash2 className="w-5 h-5 stroke-[2]" />
          </div>
          <div className="flex-1 min-w-0 pr-4">
            <span className="text-[10px] font-sans font-bold tracking-wide uppercase text-[#b91c1c]">
              Remove Book
            </span>
            <h3 className="text-base font-serif font-bold text-[#2d241c] truncate mt-0.5 drop-shadow-[0_1px_0_rgba(255,255,255,0.8)]">
              Remove "{title}"?
            </h3>
            <p className="text-xs text-[#6b5d4f] truncate mt-0.5">by {author || 'Unknown Author'}</p>
          </div>
          <button
            onClick={onCancel}
            className="p-1.5 text-[#6b5d4f] hover:text-[#2d241c] rounded-md hover:bg-black/5 transition"
            aria-label="Cancel removal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Content */}
        <div className="p-5 space-y-3.5 text-xs text-[#4a3f35]">
          <p className="leading-relaxed">
            This book will be removed from your bookshelf. You can undo this action immediately after removal.
          </p>

          {/* Preservation Reassurance */}
          <div className="p-3 bg-[#ede4d4]/70 border border-[#8e7f6f]/25 rounded-xl flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#92400e] shrink-0 mt-0.5" />
            <div className="text-[11px] leading-relaxed text-[#5c4e40]">
              <span className="font-semibold text-[#2d241c]">Reading records preserved: </span>
              Your bookmarks, notes, vocabulary cards, and reading history remain securely stored in your local database.
            </div>
          </div>

          {/* Permanent Wipe Checkbox */}
          <label className="flex items-start gap-2.5 p-2.5 rounded-xl hover:bg-black/5 cursor-pointer transition border border-transparent">
            <input
              type="checkbox"
              checked={deletePermanent}
              onChange={(e) => setDeletePermanent(e.target.checked)}
              className="mt-0.5 rounded border-[#8e7f6f] text-red-600 focus:ring-red-500 bg-white"
            />
            <div className="text-[11px] leading-relaxed">
              <span className="font-semibold text-[#2d241c]">Purge offline assets</span>
              <p className="text-[#756758]">
                Delete unpacked chapters and search indices to free up local device storage.
              </p>
            </div>
          </label>
        </div>

        {/* Footer Actions */}
        <div className="p-3.5 bg-[#e4ded2]/80 border-t border-[#8e7f6f]/30 flex items-center justify-end gap-2">
          <button
            onClick={onCancel}
            className="px-4 py-2 ibooks-glossy-secondary rounded-xl text-xs font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={() => onConfirm(book.id, deletePermanent)}
            className="px-4 py-2 ibooks-glossy-danger rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-md"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{deletePermanent ? 'Permanently Delete' : 'Remove Book'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
