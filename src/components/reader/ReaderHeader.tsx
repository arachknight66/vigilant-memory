import React from 'react';
import { ArrowLeft, Bookmark, List, Search, Type, Highlighter, CloudCheck, RefreshCw, WifiOff } from 'lucide-react';
import type { ReaderDrawerType } from '../../stores/useReaderUIStore';

interface ReaderHeaderProps {
  bookTitle: string;
  chapterTitle: string;
  isChromeVisible: boolean;
  isBookmarked: boolean;
  syncStatus?: 'synced' | 'syncing' | 'offline' | 'error';
  activeDrawer: ReaderDrawerType;
  onBackToLibrary: () => void;
  onToggleBookmark: () => void;
  onOpenDrawer: (drawer: ReaderDrawerType) => void;
}

export const ReaderHeader: React.FC<ReaderHeaderProps> = ({
  bookTitle,
  chapterTitle,
  isChromeVisible,
  isBookmarked,
  syncStatus = 'synced',
  activeDrawer,
  onBackToLibrary,
  onToggleBookmark,
  onOpenDrawer,
}) => {
  return (
    <header
      inert={!isChromeVisible}
      className={`dogear-reader-header fixed top-0 inset-x-0 h-[calc(3.5rem+env(safe-area-inset-top,0px))] bg-stone-50/95 dark:bg-stone-900/95 backdrop-blur-md border-b border-stone-200/80 dark:border-stone-800/80 px-2 sm:px-4 flex items-center justify-between z-30 pt-[env(safe-area-inset-top,0px)] transition-transform duration-200 ${
        isChromeVisible ? 'translate-y-0 shadow-md' : '-translate-y-full'
      }`}
      style={{ transitionTimingFunction: 'var(--ease-out)' }}
    >
      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
        <button
          onClick={onBackToLibrary}
          title="Back to Library (Esc)"
          aria-label="Back to Library"
          className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-200/60 dark:hover:bg-stone-800/60 rounded-xl transition active:scale-[0.94] press-feedback"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="min-w-0 leading-tight">
          <h1 className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100 truncate max-w-[130px] sm:max-w-md">
            {bookTitle}
          </h1>
          {chapterTitle && (
            <p className="text-[10px] sm:text-xs text-stone-500 dark:text-stone-400 truncate max-w-[130px] sm:max-w-md">
              {chapterTitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-2">
        {/* Sync Pill */}
        <div className="hidden sm:flex items-center gap-1 px-2.5 py-1 bg-stone-200/50 dark:bg-stone-800/50 rounded-full text-xs text-stone-600 dark:text-stone-400">
          {syncStatus === 'syncing' ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-600" />
              <span>Syncing</span>
            </>
          ) : syncStatus === 'offline' ? (
            <>
              <WifiOff className="w-3.5 h-3.5 text-stone-400" />
              <span>Offline</span>
            </>
          ) : (
            <>
              <CloudCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Saved</span>
            </>
          )}
        </div>

        {/* Search */}
        <button
          onClick={() => onOpenDrawer(activeDrawer === 'search' ? 'none' : 'search')}
          title="Search (F)"
          className={`p-2 rounded-xl transition active:scale-[0.94] press-feedback ${
            activeDrawer === 'search'
              ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300'
              : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-stone-800/60'
          }`}
        >
          <Search className="w-4 h-4" />
        </button>

        {/* Typography */}
        <button
          onClick={() => onOpenDrawer(activeDrawer === 'typography' ? 'none' : 'typography')}
          title="Typography & Themes (A)"
          className={`p-2 rounded-xl transition active:scale-[0.94] press-feedback ${
            activeDrawer === 'typography'
              ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300'
              : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-stone-800/60'
          }`}
        >
          <Type className="w-4 h-4" />
        </button>

        {/* Annotations */}
        <button
          onClick={() => onOpenDrawer(activeDrawer === 'annotations' ? 'none' : 'annotations')}
          title="Bookmarks & Notes (N)"
          className={`p-2 rounded-xl transition active:scale-[0.94] press-feedback ${
            activeDrawer === 'annotations'
              ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300'
              : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-stone-800/60'
          }`}
        >
          <Highlighter className="w-4 h-4" />
        </button>

        {/* Table of Contents */}
        <button
          onClick={() => onOpenDrawer(activeDrawer === 'toc' ? 'none' : 'toc')}
          title="Contents (T)"
          className={`p-2 rounded-xl transition active:scale-[0.94] press-feedback ${
            activeDrawer === 'toc'
              ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300'
              : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-stone-800/60'
          }`}
        >
          <List className="w-4 h-4" />
        </button>

        {/* Bookmark Ribbon */}
        <button
          onClick={onToggleBookmark}
          title="Toggle Bookmark (B)"
          className={`p-2 rounded-xl transition active:scale-[0.94] press-feedback ${
            isBookmarked
              ? 'text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-amber-950/80'
              : 'text-stone-600 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-stone-800/60'
          }`}
        >
          <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
        </button>
      </div>
    </header>
  );
};
