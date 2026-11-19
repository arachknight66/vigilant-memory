import React, { useState, useEffect, useRef } from 'react';
import { BookSearchEngine, type SearchHit } from '../../engine/search-engine';
import { Search, X, Loader2, ArrowUpRight } from 'lucide-react';

interface SearchDrawerProps {
  isOpen: boolean;
  bookId: string;
  onSelectHit: (hit: SearchHit) => void;
  onClose: () => void;
}

export const SearchDrawer: React.FC<SearchDrawerProps> = ({
  isOpen,
  bookId,
  onSelectHit,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchHit[]>([]);
  const [isIndexing, setIsIndexing] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const engineRef = useRef<BookSearchEngine | null>(null);

  // Initialize engine on open or bookId change
  useEffect(() => {
    if (!isOpen) return;

    let active = true;
    setIsIndexing(true);

    const engine = new BookSearchEngine(bookId);
    engineRef.current = engine;

    engine
      .buildIndex()
      .then(() => {
        if (active) setIsIndexing(false);
      })
      .catch((err) => {
        console.error('Failed to build search index:', err);
        if (active) setIsIndexing(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, bookId]);

  // Debounced search
  useEffect(() => {
    if (!engineRef.current || isIndexing || !query.trim()) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const hits = await engineRef.current!.search(query.trim(), 40);
        setResults(hits);
      } catch (err) {
        console.error('Search error:', err);
      } finally {
        setIsSearching(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [query, isIndexing]);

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
            <Search className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
              In-Book Search
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Input */}
        <div className="p-3 border-b border-stone-200 dark:border-stone-800">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              autoFocus
              placeholder="Search words, phrases..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  onClose();
                }
              }}
              className="w-full pl-9 pr-8 py-2 bg-stone-200/50 dark:bg-stone-800/50 border border-stone-300 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 placeholder-stone-400 focus:outline-hidden focus:ring-2 focus:ring-amber-600"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-2.5 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto p-4">
          {isIndexing ? (
            <div className="py-12 flex flex-col items-center justify-center text-stone-400 text-xs gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-amber-600" />
              <span>Indexing book for instant offline search...</span>
            </div>
          ) : isSearching ? (
            <div className="py-12 flex items-center justify-center text-stone-400 text-xs">
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
              <span>Searching...</span>
            </div>
          ) : query.trim() && results.length === 0 ? (
            <div className="py-12 text-center text-stone-400 text-xs">
              No occurrences found for "{query}".
            </div>
          ) : !query.trim() ? (
            <div className="py-12 text-center text-stone-400 text-xs">
              Type keywords above to search all chapters offline.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400 px-1">
                {results.length} occurrences found
              </div>
              {results.map((hit, idx) => (
                <div
                  key={`${hit.spineIndex}-${idx}`}
                  onClick={() => onSelectHit(hit)}
                  className="p-3 bg-stone-100/60 dark:bg-stone-800/50 hover:bg-amber-50/60 dark:hover:bg-amber-950/30 border border-stone-200 dark:border-stone-800 hover:border-amber-300 dark:hover:border-amber-800 rounded-xl cursor-pointer transition text-xs space-y-1.5 group"
                >
                  <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                    <span className="font-semibold text-stone-700 dark:text-stone-300 truncate">
                      {hit.chapterTitle || `Chapter ${hit.spineIndex + 1}`}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-stone-400 group-hover:text-amber-600 transition" />
                  </div>
                  <p className="text-stone-700 dark:text-stone-300 line-clamp-3 leading-relaxed">
                    {hit.excerpt}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
