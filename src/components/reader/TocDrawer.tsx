import React, { useState } from 'react';
import type { TocItem } from '../../types/domain';
import { X, ChevronRight, ChevronDown, BookOpen } from 'lucide-react';

interface TocDrawerProps {
  isOpen: boolean;
  toc: TocItem[];
  currentChapterHref: string;
  onSelectChapter: (href: string) => void;
  onClose: () => void;
}

export const TocDrawer: React.FC<TocDrawerProps> = ({
  isOpen,
  toc,
  currentChapterHref,
  onSelectChapter,
  onClose,
}) => {
  if (!isOpen) return null;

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
            <BookOpen className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
              Table of Contents
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {toc.length === 0 ? (
            <p className="text-xs text-stone-400 p-4 text-center">No Table of Contents available.</p>
          ) : (
            <div className="space-y-1">
              {toc.map((item, idx) => (
                <TocNode
                  key={`${item.id}-${idx}`}
                  item={item}
                  currentChapterHref={currentChapterHref}
                  onSelectChapter={onSelectChapter}
                  depth={0}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface TocNodeProps {
  item: TocItem;
  currentChapterHref: string;
  onSelectChapter: (href: string) => void;
  depth: number;
}

const TocNode: React.FC<TocNodeProps> = ({ item, currentChapterHref, onSelectChapter, depth }) => {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = item.children && item.children.length > 0;
  const isCurrent =
    item.href === currentChapterHref ||
    currentChapterHref.endsWith(item.href) ||
    item.href.endsWith(currentChapterHref);

  return (
    <div>
      <div
        className={`flex items-center gap-1.5 py-1.5 px-2 rounded-xl text-xs transition cursor-pointer ${
          isCurrent
            ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 font-semibold'
            : 'text-stone-700 dark:text-stone-300 hover:bg-stone-200/50 dark:hover:bg-stone-800/50'
        }`}
        style={{ paddingLeft: `${8 + depth * 16}px` }}
      >
        {hasChildren ? (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(!expanded);
            }}
            className="p-0.5 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
          >
            {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        ) : (
          <span className="w-4" />
        )}

        <span
          onClick={() => onSelectChapter(item.href)}
          className="flex-1 truncate"
          title={item.label}
        >
          {item.label}
        </span>
      </div>

      {hasChildren && expanded && (
        <div className="space-y-0.5 mt-0.5">
          {item.children.map((sub, idx) => (
            <TocNode
              key={`${sub.id}-${idx}`}
              item={sub}
              currentChapterHref={currentChapterHref}
              onSelectChapter={onSelectChapter}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
};
