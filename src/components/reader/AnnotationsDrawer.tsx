import React, { useState } from 'react';
import type { AnnotationRecord, AnnotationType, TextAnchor } from '../../types/domain';
import { X, Bookmark, Highlighter, MessageSquare, Download, Trash2, ArrowUpRight } from 'lucide-react';

interface AnnotationsDrawerProps {
  isOpen: boolean;
  bookTitle: string;
  annotations: AnnotationRecord[];
  onJumpToAnchor: (anchor: TextAnchor) => void;
  onDeleteAnnotation: (id: string) => void;
  onClose: () => void;
}

export const AnnotationsDrawer: React.FC<AnnotationsDrawerProps> = ({
  isOpen,
  bookTitle,
  annotations,
  onJumpToAnchor,
  onDeleteAnnotation,
  onClose,
}) => {
  const [filter, setFilter] = useState<'all' | AnnotationType>('all');

  if (!isOpen) return null;

  const activeAnnotations = annotations.filter((a) => !a.deletedAt);
  const filtered = activeAnnotations.filter((a) => {
    if (filter === 'all') return true;
    return a.type === filter;
  });

  const exportMarkdown = () => {
    let md = `# Annotations & Highlights: ${bookTitle}\n\n`;
    md += `*Exported on ${new Date().toLocaleDateString()} from Vigilant Memory*\n\n---\n\n`;

    for (const a of activeAnnotations) {
      md += `### ${a.chapterTitle || 'Chapter'} (Loc ${a.globalLocation})\n`;
      if (a.type === 'bookmark') {
        md += `> 🔖 Bookmark created at ${new Date(a.createdAt).toLocaleString()}\n\n`;
      } else {
        md += `> "${a.anchor.quote.exact}"\n\n`;
        if (a.note) {
          md += `**Note**: ${a.note}\n\n`;
        }
      }
      md += `---\n\n`;
    }

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bookTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_annotations.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = () => {
    const jsonStr = JSON.stringify(activeAnnotations, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bookTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_annotations.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const COLOR_BADGES: Record<string, string> = {
    yellow: 'bg-yellow-400',
    green: 'bg-emerald-400',
    blue: 'bg-sky-400',
    pink: 'bg-pink-400',
    purple: 'bg-purple-400',
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs animate-backdrop"
      />

      {/* Drawer */}
      <div className="relative w-full sm:w-96 max-h-[85vh] sm:max-h-full sm:h-full bg-stone-50 dark:bg-stone-900 border-l border-stone-200 dark:border-stone-800 shadow-2xl flex flex-col z-10 self-end sm:self-auto rounded-t-2xl sm:rounded-none pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:pb-0 animate-drawer-bottom sm:animate-drawer-right">
        <div className="flex items-center justify-between p-4 border-b border-stone-200 dark:border-stone-800">
          <div className="flex items-center gap-2">
            <Highlighter className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
              Annotations ({activeAnnotations.length})
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center justify-between px-4 py-2 border-b border-stone-200 dark:border-stone-800 text-xs">
          <div className="flex gap-1">
            <button
              onClick={() => setFilter('all')}
              className={`px-2.5 py-1 rounded-lg font-medium transition ${
                filter === 'all'
                  ? 'bg-amber-600 text-white'
                  : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/50 dark:hover:bg-stone-800/50'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setFilter('highlight')}
              className={`px-2.5 py-1 rounded-lg font-medium transition ${
                filter === 'highlight'
                  ? 'bg-amber-600 text-white'
                  : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/50 dark:hover:bg-stone-800/50'
              }`}
            >
              Highlights
            </button>
            <button
              onClick={() => setFilter('note')}
              className={`px-2.5 py-1 rounded-lg font-medium transition ${
                filter === 'note'
                  ? 'bg-amber-600 text-white'
                  : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/50 dark:hover:bg-stone-800/50'
              }`}
            >
              Notes
            </button>
            <button
              onClick={() => setFilter('bookmark')}
              className={`px-2.5 py-1 rounded-lg font-medium transition ${
                filter === 'bookmark'
                  ? 'bg-amber-600 text-white'
                  : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/50 dark:hover:bg-stone-800/50'
              }`}
            >
              Bookmarks
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={exportMarkdown}
              title="Export as Markdown"
              className="p-1 text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 rounded transition text-[11px] flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>MD</span>
            </button>
            <button
              onClick={exportJson}
              title="Export as JSON"
              className="p-1 text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 rounded transition text-[11px] flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>JSON</span>
            </button>
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {filtered.length === 0 ? (
            <p className="text-xs text-stone-400 text-center py-8">
              No annotations in this category.
            </p>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className="p-3 bg-stone-100/60 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-800 rounded-xl space-y-2 group text-xs text-stone-800 dark:text-stone-200"
              >
                <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                  <div className="flex items-center gap-1.5 truncate">
                    {item.color && (
                      <span className={`w-2.5 h-2.5 rounded-full ${COLOR_BADGES[item.color] || 'bg-amber-400'}`} />
                    )}
                    <span className="font-semibold text-stone-700 dark:text-stone-300 truncate">
                      {item.chapterTitle || 'Chapter'}
                    </span>
                    <span>• Loc {item.globalLocation}</span>
                  </div>

                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => onJumpToAnchor(item.anchor)}
                      title="Jump to passage"
                      className="p-1 text-stone-500 hover:text-amber-600 rounded transition"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onDeleteAnnotation(item.id)}
                      title="Delete"
                      className="p-1 text-stone-500 hover:text-red-600 rounded transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {item.type === 'bookmark' ? (
                  <div className="flex items-center gap-1.5 text-stone-600 dark:text-stone-300 font-medium">
                    <Bookmark className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    <span>Bookmark saved</span>
                  </div>
                ) : (
                  <blockquote
                    onClick={() => onJumpToAnchor(item.anchor)}
                    className="italic cursor-pointer hover:text-amber-800 dark:hover:text-amber-300 pl-2 border-l-2 border-amber-500 line-clamp-3"
                  >
                    "{item.anchor.quote.exact}"
                  </blockquote>
                )}

                {item.note && (
                  <div className="flex items-start gap-1.5 pt-1 text-stone-700 dark:text-stone-300 bg-stone-200/40 dark:bg-stone-900/40 p-2 rounded-lg">
                    <MessageSquare className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    <p className="whitespace-pre-wrap">{item.note}</p>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
