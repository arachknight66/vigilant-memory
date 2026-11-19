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
        className="fixed inset-0 bg-stone-950/75 backdrop-blur-md animate-backdrop"
        onClick={onCancel}
      />

      {/* Modal Card */}
      <div
        className="relative w-full max-w-md bg-stone-900/95 border border-stone-800 rounded-3xl shadow-[0_25px_60px_-15px_rgba(0,0,0,0.75)] backdrop-blur-xl overflow-hidden z-10 animate-modal text-stone-100 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Ribbon */}
        <div className="p-6 pb-4 flex items-start gap-3.5 border-b border-stone-800">
          <div className="w-10 h-10 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-400 flex items-center justify-center shrink-0 shadow-xs">
            <Trash2 className="w-5 h-5 stroke-[2]" />
          </div>
          <div className="flex-1 min-w-0 pr-6">
            <span className="text-[10px] uppercase font-mono tracking-wider font-bold text-red-400">
              Remove Book
            </span>
            <h3 className="text-lg font-serif font-bold text-stone-100 truncate mt-0.5">
              Remove "{title}"?
            </h3>
            <p className="text-xs text-stone-400 truncate mt-0.5">by {author || 'Unknown Author'}</p>
          </div>
          <button
            onClick={onCancel}
            className="absolute top-5 right-5 p-1 text-stone-400 hover:text-stone-200 rounded-lg hover:bg-stone-800 transition"
            aria-label="Cancel removal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Content */}
        <div className="p-6 space-y-4 text-xs text-stone-300">
          <p className="leading-relaxed">
            This book will be removed from your active bookshelf. You can undo this action immediately after removal.
          </p>

          {/* Preservation Reassurance */}
          <div className="p-3 bg-stone-800/50 border border-stone-800 rounded-2xl flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-[11px] leading-relaxed text-stone-400">
              <span className="font-semibold text-stone-200">Reading records safe: </span>
              Your bookmarks, highlights, vocabulary items, and reading analytics remain preserved in your offline database.
            </div>
          </div>

          {/* Permanent Wipe Checkbox */}
          <label className="flex items-start gap-2.5 p-3 rounded-2xl hover:bg-stone-800/40 cursor-pointer transition border border-transparent hover:border-stone-800">
            <input
              type="checkbox"
              checked={deletePermanent}
              onChange={(e) => setDeletePermanent(e.target.checked)}
              className="mt-0.5 rounded border-stone-700 text-red-600 focus:ring-red-500 bg-stone-800"
            />
            <div className="text-[11px] leading-relaxed">
              <span className="font-semibold text-stone-200">Purge offline assets & cache</span>
              <p className="text-stone-500">
                Permanently purge all unpacked chapters, fonts, images, and full-text search indexes from IndexedDB to reclaim storage space.
              </p>
            </div>
          </label>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-stone-950/60 border-t border-stone-800/80 flex items-center justify-end gap-2.5">
          <button
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-xs font-medium text-stone-300 hover:bg-stone-800 transition press-feedback"
          >
            Cancel (Esc)
          </button>
          <button
            onClick={() => onConfirm(book.id, deletePermanent)}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 text-white shadow-md flex items-center gap-1.5 transition press-feedback"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{deletePermanent ? 'Permanently Delete' : 'Remove Book'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
