import React, { useState, useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { LocalBookRecord, ReadingStatus } from '../../types/domain';
import { BookRepository } from '../../db/repositories/BookRepository';
import { BookCard } from './BookCard';
import { ImportDropzone } from './ImportDropzone';
import { MetadataModal } from './MetadataModal';
import { DuplicateModal } from './DuplicateModal';
import {
  Search,
  Plus,
  LayoutGrid,
  List,
  BookOpen,
  Clock,
  CheckCircle2,
  ChevronDown,
  Sparkles,
  Edit2,
  Check,
  X,
} from 'lucide-react';
import type { ImportDuplicatePolicy } from '../../engine/importer';
import type { ImportWorkerRequest, ImportWorkerResponse } from '../../workers/epub-import.worker';
import { seedClassicLibrary } from '../../utils/sampleLibrary';

interface LibraryViewProps {
  onOpenBook: (bookId: string) => void;
}

type SortOption = 'lastRead' | 'title' | 'author' | 'progress';

export const LibraryView: React.FC<LibraryViewProps> = ({ onOpenBook }) => {
  const books = useLiveQuery(() => BookRepository.getAll(), []) || [];

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ReadingStatus>('all');
  const [sortOption, setSortOption] = useState<SortOption>('lastRead');
  const [isGridView, setIsGridView] = useState(true);
  const [showImport, setShowImport] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [collectionsOpen, setCollectionsOpen] = useState(false);
  const [showSearchInput, setShowSearchInput] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);

  // Dynamic shelf column count measured from container width (not window width)
  const containerRef = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState<number>(5);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = entry.contentRect.width;
        if (width < 450) {
          setColumns(2);
        } else if (width < 660) {
          setColumns(3);
        } else if (width < 960) {
          setColumns(4);
        } else if (width < 1260) {
          setColumns(5);
        } else {
          setColumns(6);
        }
      }
    });

    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Modals
  const [editingBook, setEditingBook] = useState<LocalBookRecord | null>(null);
  const [duplicateData, setDuplicateData] = useState<{
    matchType: 'exact_hash' | 'fuzzy_metadata';
    existingBookId: string;
    existingTitle: string;
    buffer: ArrayBuffer;
    fileName: string;
  } | null>(null);

  // Handle loading sample classic books
  const handleLoadClassics = async () => {
    try {
      setIsSeeding(true);
      await seedClassicLibrary();
    } finally {
      setIsSeeding(false);
    }
  };

  // Filter & sort books
  const filteredBooks = books.filter((b) => {
    if (b.deletedAt) return false;

    // Status filter
    if (statusFilter !== 'all' && b.readingStatus !== statusFilter) {
      return false;
    }

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const title = (b.metadataOverrides.title || b.title).toLowerCase();
      const author = (b.metadataOverrides.author || b.author).toLowerCase();
      const series = (b.metadataOverrides.series || b.series || '').toLowerCase();
      const tags = (b.metadataOverrides.tags || []).join(' ').toLowerCase();

      return title.includes(q) || author.includes(q) || series.includes(q) || tags.includes(q);
    }

    return true;
  });

  // Sort books
  const sortedBooks = [...filteredBooks].sort((a, b) => {
    switch (sortOption) {
      case 'lastRead':
        return new Date(b.lastReadAt || b.updatedAt).getTime() - new Date(a.lastReadAt || a.updatedAt).getTime();
      case 'title':
        return (a.metadataOverrides.title || a.title).localeCompare(b.metadataOverrides.title || b.title);
      case 'author':
        return (a.metadataOverrides.author || a.author).localeCompare(b.metadataOverrides.author || b.author);
      case 'progress':
        return (
          (b.canonicalPosition?.progressPercentage || 0) -
          (a.canonicalPosition?.progressPercentage || 0)
        );
      default:
        return 0;
    }
  });

  // Handle duplicate policy resolution from modal
  const handleResolveDuplicate = (policy: ImportDuplicatePolicy) => {
    if (!duplicateData) return;

    const { buffer, fileName, existingBookId } = duplicateData;
    const worker = new Worker(
      new URL('../../workers/epub-import.worker.ts', import.meta.url),
      { type: 'module' },
    );

    const requestId = crypto.randomUUID();
    worker.onmessage = (e: MessageEvent<ImportWorkerResponse>) => {
      const res = e.data;
      if (res.requestId === requestId && res.type === 'IMPORT_SUCCESS') {
        worker.terminate();
        setDuplicateData(null);
      }
    };

    const req: ImportWorkerRequest = {
      type: 'IMPORT_EPUB_BUFFER',
      requestId,
      userId: 'local',
      fileName,
      buffer,
      duplicatePolicy: policy,
      replaceTargetBookId: policy === 'replace_existing' ? existingBookId : undefined,
    };

    worker.postMessage(req, [buffer]);
  };

  // Chunk books into shelf rows of size `columns`
  const shelfRows: (LocalBookRecord | null)[][] = [];
  for (let i = 0; i < sortedBooks.length; i += columns) {
    const row: (LocalBookRecord | null)[] = sortedBooks.slice(i, i + columns);
    while (row.length < columns) {
      row.push(null);
    }
    shelfRows.push(row);
  }

  // Ensure minimum of 4 shelves rendered so the bookcase is always full
  while (shelfRows.length < 4) {
    shelfRows.push(new Array(columns).fill(null));
  }

  // Label for active collection
  const collectionLabels = {
    all: 'Books',
    reading: 'Reading',
    unread: 'Unread',
    completed: 'Finished',
  };

  return (
    <div
      ref={containerRef}
      aria-label="Library Bookshelf"
      className="relative min-h-screen w-full ibooks-bookshelf-container flex flex-col justify-start select-none pb-24"
    >
      {/* Vertical Wood Stile Pillars (Cabinet Uprights) */}
      <div className="ibooks-stile-left" />
      <div className="ibooks-stile-right" />

      {/* Classic Steve Jobs / Scott Forstall iBooks Wooden Header Bar */}
      <header className="sticky top-0 z-30 ibooks-header px-3 sm:px-6 py-2.5 pt-[calc(0.625rem+env(safe-area-inset-top,0px))] flex items-center justify-between gap-1.5 sm:gap-2">
        {/* Left Side: Store/Classics & Collections Dropdown */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 z-10">
          {/* Classics Seeder Button */}
          <button
            onClick={handleLoadClassics}
            disabled={isSeeding}
            className="ibooks-btn px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm"
            title="Load classic books from screenshot"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-900" />
            <span className="hidden lg:inline">{isSeeding ? 'Loading...' : 'Classics'}</span>
          </button>

          {/* Collections Dropdown */}
          <div className="relative">
            <button
              onClick={() => setCollectionsOpen(!collectionsOpen)}
              className="ibooks-btn px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm"
              title="Collections"
            >
              <span className="truncate max-w-[80px] sm:max-w-none">{collectionLabels[statusFilter]}</span>
              <ChevronDown className="w-3.5 h-3.5 text-stone-800 shrink-0" />
            </button>

            {collectionsOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setCollectionsOpen(false)}
                />
                <div className="absolute left-0 mt-1.5 w-48 bg-stone-900/95 border border-amber-900/40 rounded-xl shadow-2xl p-1.5 z-50 text-stone-200 text-xs backdrop-blur-md animate-modal">
                  <div className="px-2.5 py-1 text-[10px] font-bold text-amber-300 uppercase tracking-wider">
                    Collections
                  </div>
                  <button
                    onClick={() => {
                      setStatusFilter('all');
                      setCollectionsOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition ${
                      statusFilter === 'all'
                        ? 'bg-amber-700/50 text-amber-100 font-semibold'
                        : 'hover:bg-stone-800 text-stone-300'
                    }`}
                  >
                    <span>All Books</span>
                    <span className="text-[10px] opacity-70">{books.length}</span>
                  </button>

                  <button
                    onClick={() => {
                      setStatusFilter('reading');
                      setCollectionsOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition ${
                      statusFilter === 'reading'
                        ? 'bg-amber-700/50 text-amber-100 font-semibold'
                        : 'hover:bg-stone-800 text-stone-300'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-400" />
                      <span>Reading</span>
                    </span>
                    <span className="text-[10px] opacity-70">
                      {books.filter((b) => b.readingStatus === 'reading').length}
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      setStatusFilter('unread');
                      setCollectionsOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition ${
                      statusFilter === 'unread'
                        ? 'bg-amber-700/50 text-amber-100 font-semibold'
                        : 'hover:bg-stone-800 text-stone-300'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-blue-400" />
                      <span>Unread</span>
                    </span>
                    <span className="text-[10px] opacity-70">
                      {books.filter((b) => b.readingStatus === 'unread').length}
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      setStatusFilter('completed');
                      setCollectionsOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition ${
                      statusFilter === 'completed'
                        ? 'bg-amber-700/50 text-amber-100 font-semibold'
                        : 'hover:bg-stone-800 text-stone-300'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Finished</span>
                    </span>
                    <span className="text-[10px] opacity-70">
                      {books.filter((b) => b.readingStatus === 'completed').length}
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Center: Embossed Letterpress Title (visible on >= sm screens to prevent mobile header crowding) */}
        <div className="hidden sm:block flex-1 text-center min-w-0 px-1 pointer-events-none">
          <h1 className="ibooks-title text-base sm:text-xl md:text-2xl font-bold tracking-tight truncate">
            {collectionLabels[statusFilter]}
          </h1>
        </div>

        {/* Right Side: View Switcher, Search, Import & Edit */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 z-10">
          {/* Search Toggle */}
          <div className="relative">
            {showSearchInput ? (
              <div className="flex items-center bg-stone-900/40 rounded-lg border border-amber-950/60 px-2 py-1">
                <Search className="w-3.5 h-3.5 text-stone-800 dark:text-amber-200/80 mr-1.5" />
                <input
                  type="text"
                  placeholder="Search books..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoFocus
                  className="w-20 sm:w-32 bg-transparent text-xs text-stone-900 dark:text-stone-100 placeholder-stone-600 focus:outline-hidden"
                />
                <button
                  onClick={() => {
                    setShowSearchInput(false);
                    setSearchQuery('');
                  }}
                  className="text-stone-600 hover:text-stone-900"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowSearchInput(true)}
                className="ibooks-btn p-1.5 rounded-lg"
                title="Search Library"
              >
                <Search className="w-4 h-4 text-stone-800" />
              </button>
            )}
          </div>

          {/* Segmented Grid / List Control */}
          <div className="flex items-center rounded-lg overflow-hidden border border-[#582b05] shadow-xs">
            <button
              onClick={() => setIsGridView(true)}
              className={`p-1.5 transition ${
                isGridView ? 'ibooks-btn-active' : 'ibooks-btn rounded-none'
              }`}
              title="Grid View (Bookshelf)"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setIsGridView(false)}
              className={`p-1.5 transition ${
                !isGridView ? 'ibooks-btn-active' : 'ibooks-btn rounded-none'
              }`}
              title="List View"
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Import Button */}
          <button
            onClick={() => setShowImport(!showImport)}
            className="ibooks-btn px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 shadow-sm"
            title="Import EPUB"
          >
            <Plus className="w-3.5 h-3.5 text-stone-800" />
            <span className="hidden lg:inline">Import</span>
          </button>

          {/* Edit Mode Button */}
          <button
            onClick={() => setIsEditMode(!isEditMode)}
            className={`ibooks-btn px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition ${
              isEditMode ? 'ibooks-btn-active ring-1 ring-amber-400' : ''
            }`}
            title="Edit Bookshelf"
          >
            {isEditMode ? (
              <>
                <Check className="w-3.5 h-3.5 text-amber-200" />
                <span className="hidden lg:inline">Done</span>
              </>
            ) : (
              <>
                <Edit2 className="w-3.5 h-3.5 text-stone-800" />
                <span className="hidden lg:inline">Edit</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Import Dropzone Drawer */}
      {showImport && (
        <div className="px-6 py-4 max-w-4xl mx-auto w-full animate-modal">
          <div className="bg-stone-900/90 rounded-2xl p-4 shadow-2xl border border-amber-800/40 backdrop-blur-md">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-stone-800">
              <h3 className="font-serif font-bold text-amber-200 text-sm">
                Add DRM-Free EPUB to Bookshelf
              </h3>
              <button
                onClick={() => setShowImport(false)}
                className="text-stone-400 hover:text-stone-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ImportDropzone
              onImportComplete={() => setShowImport(false)}
              onDuplicateDetected={(data) => setDuplicateData(data)}
            />
          </div>
        </div>
      )}

      {/* Main Content: Bookshelf Grid OR Parchment List */}
      <div className="flex-1 w-full">
        {isGridView ? (
          /* Multi-tier Skeuomorphic Wooden Bookshelf */
          <div className="flex flex-col w-full">
            {shelfRows.map((row, rowIndex) => (
              <div
                key={`shelf-row-${rowIndex}`}
                className="relative w-full flex flex-col justify-end pt-8 pb-0"
              >
                {/* Row of Books standing on the shelf plane */}
                <div className="flex items-end justify-around px-4 sm:px-10 z-10 min-h-[185px] sm:min-h-[225px] md:min-h-[255px]">
                  {row.map((book, bookIdx) =>
                    book ? (
                      <BookCard
                        key={book.id}
                        book={book}
                        index={rowIndex * columns + bookIdx}
                        isEditMode={isEditMode}
                        onOpen={onOpenBook}
                        onEditMetadata={(b) => setEditingBook(b)}
                        onStatusChange={(id, st) => BookRepository.updateReadingStatus(id, st)}
                        onDelete={(id) => BookRepository.softDelete(id)}
                      />
                    ) : (
                      /* Empty slot placeholder keeps book alignment even across rows */
                      <div
                        key={`empty-${bookIdx}`}
                        className="w-28 sm:w-34 md:w-38 lg:w-42 invisible select-none pointer-events-none"
                      />
                    )
                  )}
                </div>

                {/* Empty State Plaque on the 2nd shelf if no books exist */}
                {sortedBooks.length === 0 && rowIndex === 1 && (
                  <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-20 flex justify-center px-4 pointer-events-auto">
                    <div className="bg-stone-900/85 border border-amber-700/60 shadow-2xl rounded-2xl p-6 text-center max-w-sm backdrop-blur-md">
                      <BookOpen className="w-10 h-10 text-amber-500 mx-auto mb-2" />
                      <h3 className="font-serif font-bold text-base text-amber-100">
                        Your library is empty
                      </h3>
                      <p className="text-xs text-stone-300 mt-1 mb-4">
                        Drag and drop an EPUB, or load the classic starter collection to fill your shelf.
                      </p>
                      <button
                        onClick={handleLoadClassics}
                        disabled={isSeeding}
                        className="ibooks-btn px-4 py-2 rounded-xl text-xs font-semibold shadow-md flex items-center gap-1.5 mx-auto"
                      >
                        <Sparkles className="w-4 h-4 text-amber-900" />
                        <span>{isSeeding ? 'Loading Books...' : 'Load Classic Books'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 3D Shelf Surface Floor (where books stand) */}
                <div className="ibooks-shelf-surface" />

                {/* 3D Shelf Ledge Front Lip & Drop Shadow */}
                <div className="ibooks-shelf-ledge" />
              </div>
            ))}
          </div>
        ) : (
          /* Classic Parchment List View */
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
            <div className="ibooks-parchment rounded-2xl shadow-xl border border-amber-900/30 overflow-hidden">
              <div className="p-4 border-b border-amber-900/20 flex items-center justify-between">
                <span className="font-serif font-bold text-sm text-amber-950">
                  {sortedBooks.length} {sortedBooks.length === 1 ? 'Title' : 'Titles'}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-stone-600">Sort by:</span>
                  <select
                    value={sortOption}
                    onChange={(e) => setSortOption(e.target.value as SortOption)}
                    className="bg-stone-100 border border-stone-300 rounded-lg px-2 py-1 text-xs cursor-pointer"
                  >
                    <option value="lastRead">Recent</option>
                    <option value="title">Title</option>
                    <option value="author">Author</option>
                    <option value="progress">Progress</option>
                  </select>
                </div>
              </div>

              <div className="divide-y divide-amber-900/10">
                {sortedBooks.map((book) => (
                  <div
                    key={book.id}
                    onClick={() => onOpenBook(book.id)}
                    className="p-4 hover:bg-amber-900/5 transition cursor-pointer flex items-center justify-between"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-10 h-14 bg-stone-800 rounded-xs shrink-0 overflow-hidden shadow-xs">
                        {book.coverThumbnail ? (
                          <img
                            src={URL.createObjectURL(book.coverThumbnail)}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-amber-900/80 flex items-center justify-center text-[8px] text-amber-200 font-serif text-center p-0.5">
                            {(book.metadataOverrides.title || book.title).slice(0, 10)}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-serif font-bold text-sm text-stone-900 truncate">
                          {book.metadataOverrides.title || book.title}
                        </h4>
                        <p className="text-xs text-stone-600 truncate">
                          {book.metadataOverrides.author || book.author}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-6 shrink-0 text-xs">
                      <span className="capitalize text-stone-600">{book.readingStatus}</span>
                      <span className="font-mono text-stone-800 font-bold">
                        {book.canonicalPosition?.progressPercentage || 0}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Edit Metadata Modal */}
      {editingBook && (
        <MetadataModal
          book={editingBook}
          onClose={() => setEditingBook(null)}
        />
      )}

      {/* Duplicate Resolution Modal */}
      {duplicateData && (
        <DuplicateModal
          isOpen={true}
          matchType={duplicateData.matchType}
          existingTitle={duplicateData.existingTitle}
          onResolve={handleResolveDuplicate}
          onCancel={() => setDuplicateData(null)}
        />
      )}
    </div>
  );
};
