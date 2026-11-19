import React from 'react';
import type { FootnoteContent } from '../../engine/footnotes';
import { X, BookOpen } from 'lucide-react';

interface FootnotePopoverProps {
  footnote: FootnoteContent;
  onClose: () => void;
}

export const FootnotePopover: React.FC<FootnotePopoverProps> = ({ footnote, onClose }) => {
  const content = footnote.html?.trim() || '<p class="text-stone-400 italic">No footnote content found.</p>';

  return (
    <div className="fixed inset-x-4 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] sm:inset-auto sm:right-8 sm:bottom-16 sm:w-96 p-4 bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-2xl shadow-2xl z-40 animate-popover">
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-stone-200 dark:border-stone-800">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
          <BookOpen className="w-3.5 h-3.5" />
          <span>{footnote.title || 'Footnote'}</span>
        </div>
        <button
          onClick={onClose}
          className="p-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-lg transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div
        className="text-sm leading-relaxed text-stone-800 dark:text-stone-200 max-h-48 overflow-y-auto pr-1"
        dangerouslySetInnerHTML={{ __html: content }}
      />
    </div>
  );
};
