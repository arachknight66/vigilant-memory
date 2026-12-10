import { createImportWorker } from '../../engine/import-queue';
import { prepareDialog } from '../../compat/dialog';
import type { ShelfBook } from './shelf-book';
import { useShelfWindow } from './useShelfWindow';
import { ShelfCover } from './ShelfCover';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useLibraryUIStore } from '../../stores/useLibraryUIStore';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ReadingStatus } from '../../types/domain';
import type { ShelfTextureFit } from '../../db/database';
import { shelfTextureStyle } from '../settings/bookshelf-background';
import { BookRepository } from '../../db/repositories/BookRepository';
import { BookCard } from './BookCard';
import { ImportDropzone } from './ImportDropzone';
import { MetadataModal } from './MetadataModal';
import { DuplicateModal } from './DuplicateModal';
import { DeleteBookModal } from './DeleteBookModal';
import { KeyboardShortcutsModal } from '../common/KeyboardShortcutsModal';
import {
  Search,
  Plus,
  LayoutGrid,
  List,
  BookOpen,
  Clock,
  CheckCircle2,
  ChevronDown,
  Edit2,
  Check,
  X,
  Keyboard,
  RotateCcw,
  MoreVertical,
  Trash2,
  Edit3,
} from 'lucide-react';
import type { ImportDuplicatePolicy } from '../../engine/importer';
import type { ImportWorkerRequest, ImportWorkerResponse } from '../../workers/epub-import.worker';
import { ReaderSetup } from '../onboarding/ReaderSetup';
import type { Appearance } from '../settings/appearance';
import { RecommendationShelf } from './RecommendationShelf';
import { syncEngine } from '../../sync/sync-engine';
import './classic-shelf.css';

interface LibraryViewProps {
  onOpenBook: (bookId: string) => void;
  userId?: string;
  setupReady?: boolean;
  backgroundUrl?: string;
  textureUrl?: string;
  textureFit?: ShelfTextureFit;
  onChooseLook?: (preset: Appearance['preset'], keepExistingPaper: boolean) => Promise<void>;
}

type SortOption = 'lastRead' | 'title' | 'author' | 'progress';

export const LibraryView: React.FC<LibraryViewProps> = ({ onOpenBook, userId = 'local', setupReady, backgroundUrl, textureUrl, textureFit = 'stretch', onChooseLook }) => {
  const slabStyle = textureUrl ? shelfTextureStyle(textureUrl, textureFit) : undefined;
  const accountBooks = useLiveQuery(() => BookRepository.getShelf(userId), [userId]);
  const books = useMemo(() => accountBooks ?? [], [accountBooks]);
  const setupKey = `dogear-setup:${userId}`;
  const shelfKey = `dogear-recommendations-bottom:${userId}`;
  const [setupDone, setSetupDone] = useState(() => typeof window !== 'undefined' && localStorage.getItem(setupKey) === 'done');
  const [recommendationsBottom, setRecommendationsBottom] = useState(() =>
    typeof window !== 'undefined' && localStorage.getItem(shelfKey) === 'true');
  const [storageFull, setStorageFull] = useState(false);
  const [duplicateError, setDuplicateError] = useState<string | null>(null);
  const duplicateJob = useRef<AbortController | null>(null);
  useEffect(() => () => duplicateJob.current?.abort(), []);
  const restoreShelfFocus = useRef(false);
  const focusRecommendationMenu = (summary: HTMLElement | null) => {
    if (summary && restoreShelfFocus.current) {
      summary.focus();
      restoreShelfFocus.current = false;
    }
  };
  const finishSetup = () => {
    localStorage.setItem(setupKey, 'done');
    setSetupDone(true);
  };
  const checkingLibrary = Boolean(onChooseLook && !setupDone && !accountBooks?.length && (!setupReady || !accountBooks));
  const needsSetup = Boolean(onChooseLook && setupReady && accountBooks && !setupDone && !books.length);

  useEffect(() => {
    if (onChooseLook && accountBooks?.length) {
      localStorage.setItem(setupKey, 'done');
      setSetupDone(true);
    }
  }, [accountBooks?.length, onChooseLook, setupKey]);

  useEffect(() => syncEngine.subscribe(({ lastError, isSyncing }) => {
    if (!isSyncing) setStorageFull(Boolean(lastError?.includes('Cloud storage is full')));
  }), []);


  const [searchQuery, setSearchQuery] = useState('');
  const { statusFilter, setStatusFilter } = useLibraryUIStore();
  const [sortOption, setSortOption] = useState<SortOption>('lastRead');
  const [isGridView, setIsGridView] = useState(true);
  const [showImport, setShowImport] = useState(false);
  const importDialog = useRef<HTMLDialogElement>(null);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    const dialog = importDialog.current;
    if (!dialog) return;
    prepareDialog(dialog);
    if (showImport && !dialog.open) dialog.showModal();
    if (!showImport && dialog.open) dialog.close();
  }, [showImport]);
  const [isEditMode, setIsEditMode] = useState(false);
  const [collectionsOpen, setCollectionsOpen] = useState(false);
  const [showSearchInput, setShowSearchInput] = useState(false);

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

  // Modals & Keyboard states
  const [editingBook, setEditingBook] = useState<ShelfBook | null>(null);
  const [bookToDelete, setBookToDelete] = useState<ShelfBook | null>(null);
  const [undoToast, setUndoToast] = useState<{ id: string; title: string } | null>(null);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [selectedBookIndex, setSelectedBookIndex] = useState<number | null>(null);
  const [activeListMenuId, setActiveListMenuId] = useState<string | null>(null);

  const [duplicateData, setDuplicateData] = useState<{
    matchType: 'exact_hash' | 'fuzzy_metadata';
    existingBookId: string;
    existingTitle: string;
    buffer: ArrayBuffer;
    fileName: string;
  } | null>(null);

  // Auto-dismiss undo toast after 6 seconds
  useEffect(() => {
    if (!undoToast) return;
    const timer = setTimeout(() => {
      setUndoToast(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [undoToast]);

  // Handle confirming book deletion
  const handleConfirmDelete = async (bookId: string, permanent: boolean) => {
    const book = books.find((b) => b.id === bookId);
    if (!book) return;

    if (permanent) {
      await BookRepository.hardDelete(bookId);
    } else {
      await BookRepository.softDelete(bookId);
    }

    setBookToDelete(null);
    syncEngine.scheduleDebouncedSync(1000);

    if (!permanent) {
      setUndoToast({
        id: bookId,
        title: book.metadataOverrides.title || book.title,
      });
    }
  };

  // Handle undoing soft delete
  const handleUndoDelete = async () => {
    if (!undoToast) return;
    await BookRepository.restore(undoToast.id);
    setUndoToast(null);
  };

  // Filter & sort books
  const filteredBooks = useMemo(() => books.filter((b) => {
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
  }), [books, statusFilter, searchQuery]);

  // Sort books
  const sortedBooks = useMemo(() => [...filteredBooks].sort((a, b) => {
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
  }), [filteredBooks, sortOption]);

  // Desktop Keyboard Shortcuts & Navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // If focused inside text input or textarea, handle Esc then exit
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        if (e.key === 'Escape') {
          (e.target as HTMLElement).blur();
          setShowSearchInput(false);
          setSearchQuery('');
        }
        return;
      }

      // If a modal is open, do not intercept book navigation
      if (bookToDelete || editingBook || duplicateData || showImport || needsSetup || checkingLibrary) {
        return;
      }

      // Help Modal: '?' or Shift + '/'
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShowShortcutsModal((prev) => !prev);
        return;
      }

      if (showShortcutsModal) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setShowShortcutsModal(false);
        }
        return;
      }

      // Focus search: '/' or Cmd+K / Ctrl+K
      if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        setShowSearchInput(true);
        return;
      }

      if (sortedBooks.length === 0) return;

      switch (e.key) {
        case 'ArrowRight':
          e.preventDefault();
          setSelectedBookIndex((prev) =>
            prev === null ? 0 : Math.min(sortedBooks.length - 1, prev + 1)
          );
          break;

        case 'ArrowLeft':
          e.preventDefault();
          setSelectedBookIndex((prev) =>
            prev === null ? 0 : Math.max(0, prev - 1)
          );
          break;

        case 'ArrowDown':
          e.preventDefault();
          if (isGridView) {
            setSelectedBookIndex((prev) =>
              prev === null ? 0 : Math.min(sortedBooks.length - 1, prev + columns)
            );
          } else {
            setSelectedBookIndex((prev) =>
              prev === null ? 0 : Math.min(sortedBooks.length - 1, prev + 1)
            );
          }
          break;

        case 'ArrowUp':
          e.preventDefault();
          if (isGridView) {
            setSelectedBookIndex((prev) =>
              prev === null ? 0 : Math.max(0, prev - columns)
            );
          } else {
            setSelectedBookIndex((prev) =>
              prev === null ? 0 : Math.max(0, prev - 1)
            );
          }
          break;

        case 'Enter':
          if (selectedBookIndex !== null && sortedBooks[selectedBookIndex]) {
            e.preventDefault();
            onOpenBook(sortedBooks[selectedBookIndex].id);
          }
          break;

        case 'Delete':
        case 'Backspace':
          if (selectedBookIndex !== null && sortedBooks[selectedBookIndex]) {
            e.preventDefault();
            setBookToDelete(sortedBooks[selectedBookIndex]);
          }
          break;

        case 'e':
        case 'E':
          e.preventDefault();
          setIsEditMode((prev) => !prev);
          break;

        case 'g':
        case 'G':
          e.preventDefault();
          setIsGridView(true);
          break;

        case 'l':
        case 'L':
        case 'v':
        case 'V':
          e.preventDefault();
          setIsGridView(false);
          break;

        case 'i':
        case 'I':
          e.preventDefault();
          setShowImport((prev) => !prev);
          break;

        case 'c':
        case 'C':
          e.preventDefault();
          setCollectionsOpen((prev) => !prev);
          break;

        case 'Escape':
          if (collectionsOpen) setCollectionsOpen(false);
          else if (isEditMode) setIsEditMode(false);
          else if (showSearchInput) {
            setShowSearchInput(false);
            setSearchQuery('');
          } else if (selectedBookIndex !== null) {
            setSelectedBookIndex(null);
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    sortedBooks,
    selectedBookIndex,
    columns,
    isGridView,
    isEditMode,
    showShortcutsModal,
    collectionsOpen,
    showSearchInput,
    bookToDelete,
    editingBook,
    duplicateData,
    showImport,
    needsSetup,
    checkingLibrary,
    onOpenBook,
  ]);

  // One import slot is shared with downloads and the file picker.
  const handleResolveDuplicate = async (policy: ImportDuplicatePolicy) => {
    if (!duplicateData || duplicateJob.current) return;
    const operation = new AbortController();
    duplicateJob.current = operation;
    setDuplicateError(null);
    try {
      const { buffer, fileName, existingBookId } = duplicateData;
      const worker = await createImportWorker(operation.signal);
      const requestId = crypto.randomUUID();
      const finish = (message?: string) => {
        worker.terminate();
        duplicateJob.current = null;
        setDuplicateData(null);
        if (message) setDuplicateError(message);
      };
      worker.onmessage = ({ data }: MessageEvent<ImportWorkerResponse>) => {
        if (data.requestId !== requestId) return;
        if (data.type === 'IMPORT_SUCCESS') {
          finish();
          syncEngine.scheduleDebouncedSync(300);
        } else if (data.type === 'IMPORT_ERROR') finish(data.message);
        else if (data.type === 'DUPLICATE_DETECTED') finish('This book is already in your library.');
      };
      worker.onerror = worker.onmessageerror = () => finish('Couldn’t import this EPUB. Please select the file again.');
      const request: ImportWorkerRequest = {
        type: 'IMPORT_EPUB_BUFFER', requestId, userId, fileName, buffer, duplicatePolicy: policy,
        replaceTargetBookId: policy === 'replace_existing' ? existingBookId : undefined,
      };
      worker.postMessage(request, [buffer]);
    } catch (error) {
      operation.abort();
      duplicateJob.current = null;
      if (operation.signal.reason?.name === 'AbortError' && error instanceof DOMException && error.name === 'AbortError') return;
      setDuplicateData(null);
      setDuplicateError('Couldn’t import this EPUB. Please select the file again.');
    }
  };

  const rowCount = Math.max(Math.ceil(sortedBooks.length / columns), sortedBooks.length || (!books.length && textureUrl) ? 2 : 0);
  const windowed = useShelfWindow(isGridView ? rowCount : sortedBooks.length, isGridView ? 300 : 89, `${isGridView}:${columns}`, selectedBookIndex === null ? null : Math.floor(selectedBookIndex / (isGridView ? columns : 1)), userId, selectedBookIndex);
  const shelfRows = Array.from({ length: isGridView ? windowed.end - windowed.start : 0 }, (_, offset) => {
    const rowIndex = windowed.start + offset;
    return { rowIndex, row: Array.from({ length: columns }, (_, column) => sortedBooks[rowIndex * columns + column] ?? null) };
  });
  const resumeBook = useMemo(() => books.reduce<ShelfBook | undefined>((latest, book) =>
    book.readingStatus === 'reading' && book.lastReadAt && (!latest?.lastReadAt || book.lastReadAt > latest.lastReadAt) ? book : latest,
  undefined), [books]);
  const counts = useMemo(() => books.reduce((result, book) => { result[book.readingStatus]++; return result; }, { reading: 0, unread: 0, completed: 0 }), [books]);

  // Label for active collection
  const collectionLabels = {
    all: 'Books',
    reading: 'Reading',
    unread: 'Unread',
    completed: 'Finished',
  };

  const recommendationShelf = !checkingLibrary && !needsSetup && statusFilter === 'all' && !searchQuery && (
    <RecommendationShelf key="recommendations" userId={userId} bottom={recommendationsBottom}
      onMenuMount={focusRecommendationMenu}
      onMove={() => {
        restoreShelfFocus.current = true;
        localStorage.setItem(shelfKey, String(!recommendationsBottom));
        setRecommendationsBottom(!recommendationsBottom);
      }}
      onOpen={onOpenBook} />
  );

  return (
    <div
      ref={containerRef}
      aria-label="Library Bookshelf"
      style={backgroundUrl ? { backgroundImage: `linear-gradient(#20160ed9, #20160e7a 55%, #20160ec2), url("${backgroundUrl}")` } : undefined}
      className="relative min-h-screen w-full dogear-library classic-books ibooks-bookshelf-container flex flex-col justify-start select-none pb-24"
    >
      {/* Vertical Wood Stile Pillars (Cabinet Uprights) */}
      <div className="ibooks-stile-left" />
      <div className="ibooks-stile-right" />

      {/* Classic Steve Jobs / Scott Forstall iBooks Wooden Header Bar */}
      <header hidden={needsSetup || checkingLibrary} className="sticky top-0 z-30 ibooks-header px-3 sm:px-6 py-2.5 pt-[calc(0.625rem+env(safe-area-inset-top,0px))] flex items-center justify-between gap-1.5 sm:gap-2">
        {/* Left Side: Store/Classics & Collections Dropdown */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 z-10">
          {/* Shortcuts Help Button (Desktop) */}
          <button
            onClick={() => setShowShortcutsModal(true)}
            className="hidden md:flex ibooks-btn px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold items-center gap-1.5 shadow-sm"
            title="Keyboard Shortcuts (?)"
          >
            <Keyboard className="w-3.5 h-3.5 text-stone-800" />
            <span className="hidden xl:inline">Shortcuts</span>
            <kbd className="text-[10px] bg-stone-900/15 border border-amber-950/20 px-1 rounded font-mono text-stone-800 font-bold">?</kbd>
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
                <div className="absolute left-0 mt-1.5 w-52 ibooks-linen-sheet rounded-xl shadow-2xl p-1.5 z-50 text-xs animate-popover origin-top-left">
                  <div className="px-2.5 py-1 text-[10px] font-bold text-[#854d0e] tracking-wide font-sans">
                    Shelves & Collections
                  </div>
                  <button
                    onClick={() => {
                      setStatusFilter('all');
                      setCollectionsOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition cursor-pointer ${
                      statusFilter === 'all'
                        ? 'bg-[#b45309]/15 text-[#92400e] font-semibold'
                        : 'hover:bg-black/5 text-[#4a3f35]'
                    }`}
                  >
                    <span>All Books</span>
                    <span className="text-[10px] opacity-70 font-mono">{books.length}</span>
                  </button>

                  <button
                    onClick={() => {
                      setStatusFilter('reading');
                      setCollectionsOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition cursor-pointer ${
                      statusFilter === 'reading'
                        ? 'bg-[#b45309]/15 text-[#92400e] font-semibold'
                        : 'hover:bg-black/5 text-[#4a3f35]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#b45309]" />
                      <span>Reading</span>
                    </span>
                    <span className="text-[10px] opacity-70 font-mono">
                      {counts.reading}
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      setStatusFilter('unread');
                      setCollectionsOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition cursor-pointer ${
                      statusFilter === 'unread'
                        ? 'bg-[#b45309]/15 text-[#92400e] font-semibold'
                        : 'hover:bg-black/5 text-[#4a3f35]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-[#2563eb]" />
                      <span>Unread</span>
                    </span>
                    <span className="text-[10px] opacity-70 font-mono">
                      {counts.unread}
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      setStatusFilter('completed');
                      setCollectionsOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition cursor-pointer ${
                      statusFilter === 'completed'
                        ? 'bg-[#b45309]/15 text-[#92400e] font-semibold'
                        : 'hover:bg-black/5 text-[#4a3f35]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#16a34a]" />
                      <span>Finished</span>
                    </span>
                    <span className="text-[10px] opacity-70 font-mono">
                      {counts.completed}
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        <span className="classic-books-title" aria-hidden="true">Library</span>

        {/* Right Side: View Switcher, Search, Import & Edit */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 z-10">
          {/* Search Toggle */}
          <div className="relative">
            {showSearchInput ? (
              <div className="flex items-center bg-white/90 rounded-lg border border-[#8e8e96] px-2 py-1 shadow-inner">
                <Search className="w-3.5 h-3.5 text-[#5c5d66] mr-1.5" />
                <input
                  type="text"
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoFocus
                  className="w-20 sm:w-32 bg-transparent text-xs text-[#2c2c30] placeholder-[#8e8e96] focus:outline-hidden"
                />
                <button
                  onClick={() => {
                    setShowSearchInput(false);
                    setSearchQuery('');
                  }}
                  className="text-[#75757d] hover:text-[#2c2c30] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowSearchInput(true)}
                className="ibooks-btn p-1.5 rounded-lg cursor-pointer"
                title="Search Library"
              >
                <Search className="w-4 h-4 text-[#2d2d33]" />
              </button>
            )}
          </div>

          {/* Segmented Grid / List Control */}
          <div className="flex items-center rounded-lg overflow-hidden border border-[#8e8e96] bg-[#d5d5d8] shadow-inner p-0.5">
            <button
              onClick={() => setIsGridView(true)}
              className={`p-1.5 rounded-md transition cursor-pointer ${
                isGridView ? 'ibooks-btn-active' : 'text-[#484950] hover:text-[#1a1a1f]'
              }`}
              title="Grid View (Bookshelf)"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setIsGridView(false)}
              className={`p-1.5 rounded-md transition cursor-pointer ${
                !isGridView ? 'ibooks-btn-active' : 'text-[#484950] hover:text-[#1a1a1f]'
              }`}
              title="List View"
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Import Button */}
          <button
            onClick={() => setShowImport(!showImport)}
            className="ibooks-btn px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 shadow-sm cursor-pointer"
            title="Add a book"
            aria-label="Add a book"
            aria-haspopup="dialog"
          >
            <Plus className="w-3.5 h-3.5 text-[#2d2d33]" />
            <span className="hidden lg:inline">Add a book</span>
          </button>

          {/* Edit Mode Button */}
          <button
            onClick={() => setIsEditMode(!isEditMode)}
            className={`ibooks-btn px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
              isEditMode ? 'ibooks-btn-active' : ''
            }`}
            title="Edit Bookshelf"
          >
            {isEditMode ? (
              <>
                <Check className="w-3.5 h-3.5 text-white" />
                <span className="hidden lg:inline">Done</span>
              </>
            ) : (
              <>
                <Edit2 className="w-3.5 h-3.5 text-[#2d2d33]" />
                <span className="hidden lg:inline">Edit</span>
              </>
            )}
          </button>

          {/* Desktop Shortcuts Help */}
          <button
            onClick={() => setShowShortcutsModal(true)}
            className="ibooks-btn px-2 py-1.5 rounded-lg text-xs font-semibold hidden sm:flex items-center gap-1 shadow-sm cursor-pointer"
            title="Keyboard Shortcuts (?)"
          >
            <Keyboard className="w-3.5 h-3.5 text-[#2d2d33]" />
            <kbd className="text-[10px] bg-black/10 px-1 py-0.5 rounded font-mono font-bold leading-none text-[#2d2d33]">?</kbd>
          </button>
        </div>
      </header>

      {checkingLibrary && <p className="dogear-storage-notice" role="status">Opening your library…</p>}
      {needsSetup && onChooseLook && (
        <ReaderSetup onChoose={onChooseLook} onImport={() => setShowImport(true)}
          onFinish={finishSetup} importPending={importing} />
      )}
      {!recommendationsBottom && recommendationShelf}
      <section className="dogear-library-heading" hidden={needsSetup || checkingLibrary}>
        <div>
          <h1>{statusFilter === 'all' ? 'My books' : collectionLabels[statusFilter]}</h1>
          <p>{sortedBooks.length} {sortedBooks.length === 1 ? 'book' : 'books'}</p>
          <a className="dogear-style-link" href="#settings">Customize bookshelf</a>
        </div>
        {resumeBook && statusFilter === 'all' && !searchQuery && (
          <button type="button" className="dogear-resume" onClick={() => onOpenBook(resumeBook.id)}>
            <span><small>Continue reading</small><strong>{resumeBook.metadataOverrides.title || resumeBook.title}</strong></span>
            <BookOpen className="w-5 h-5 shrink-0" aria-hidden="true" />
          </button>
        )}
      </section>

      <dialog
        ref={importDialog}
        className="dogear-import-dialog"
        aria-labelledby="import-heading"
        onCancel={(event) => {
          event.preventDefault();
          if (!importing) setShowImport(false);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget && !importing) setShowImport(false);
        }}
      >
        {showImport && (
          <div className="p-4">
            <header className="flex items-center justify-between mb-3">
              <h2 id="import-heading" className="font-serif text-2xl">Add a book</h2>
              <button
                type="button"
                aria-label="Close import"
                className="grid place-items-center min-w-11 min-h-11 rounded-lg enabled:hover:bg-black/5 disabled:opacity-40"
                disabled={importing}
                onClick={() => setShowImport(false)}
              >
                <X size={20} aria-hidden="true" />
              </button>
            </header>
            <ImportDropzone
              userId={userId}
              onBusyChange={setImporting}
              onImportComplete={() => {
                setShowImport(false);
                if (needsSetup) finishSetup();
                syncEngine.scheduleDebouncedSync(300);
              }}
              onDuplicateDetected={(data) => {
                setShowImport(false);
                setDuplicateData(data);
                if (data.matchType === 'exact_hash') syncEngine.scheduleDebouncedSync(300);
              }}
            />
          </div>
        )}
      </dialog>

      {storageFull && <p className="dogear-storage-notice" role="status">
        Cloud storage is full. Your book is still on this device. Free space, then use <a href="#settings">Sync now in Settings</a>.
      </p>}
      {!checkingLibrary && !needsSetup && sortedBooks.length === 0 && (
        <section className="dogear-empty-shelf">
          <BookOpen size={24} aria-hidden="true" />
          <h2>{books.length ? 'No matching books' : 'Your shelf is empty'}</h2>
          {books.length === 0 && (
            <>
              <p>Import a DRM-free EPUB to start reading.</p>
              <div>
                <button type="button" className="ibooks-btn" onClick={() => setShowImport(true)}>Add my first book</button>
              </div>
            </>
          )}
        </section>
      )}

      {/* Main Content: Bookshelf Grid OR Parchment List */}
      <div className="flex-1 w-full" hidden={needsSetup || checkingLibrary}>
        {isGridView ? (
          /* Multi-tier Skeuomorphic Wooden Bookshelf */
          <div ref={isGridView ? windowed.ref : undefined} className="flex flex-col w-full">
            <div aria-hidden="true" style={{ height: windowed.start * windowed.rowHeight }} />
            {shelfRows.map(({row, rowIndex}) => (
              <div
                data-shelf-row
                key={`shelf-row-${rowIndex}`}
                className="dogear-shelf-row relative w-full flex flex-col justify-end pt-5 pb-0"
              >
                {/* Row of Books standing on the shelf plane */}
                <div className="dogear-shelf-books z-10">
                  {row.map((book, bookIdx) => {
                    const overallIndex = rowIndex * columns + bookIdx;
                    return book ? (
                      <BookCard
                        key={book.id}
                        book={book}
                        index={overallIndex % columns}
                        isSelected={selectedBookIndex === overallIndex}
                        isEditMode={isEditMode}
                        onOpen={onOpenBook}
                        onSelect={() => setSelectedBookIndex(overallIndex)}
                        onEditMetadata={(b) => setEditingBook(b)}
                        onStatusChange={(id, st) => BookRepository.updateReadingStatus(id, st)}
                        onDelete={() => setBookToDelete(book)}
                      />
                    ) : (
                      /* Empty slot placeholder keeps book alignment even across rows */
                      <div
                        key={`empty-${bookIdx}`}
                        className="invisible select-none pointer-events-none"
                      />
                    );
                  })}
                </div>

                {/* 3D Shelf Surface Floor (where books stand) */}
                <div className="ibooks-shelf-surface" style={slabStyle} />

                {/* 3D Shelf Ledge Front Lip & Drop Shadow */}
                <div className="ibooks-shelf-ledge" style={slabStyle} />
              </div>
            ))}
            <div aria-hidden="true" style={{ height: Math.max(0, rowCount - windowed.end) * windowed.rowHeight }} />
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

              <div ref={!isGridView ? windowed.ref : undefined} className="divide-y divide-amber-900/10">
                <div aria-hidden="true" style={{ height: windowed.start * windowed.rowHeight }} />
                {sortedBooks.slice(windowed.start, windowed.end).map((book, offset) => { const idx = windowed.start + offset; return (
                  <div
                    data-shelf-row
                    data-selected-book={selectedBookIndex === idx}
                    tabIndex={0}
                    onFocus={() => setSelectedBookIndex(idx)}
                    key={book.id}
                    onClick={() => {
                      if (!isEditMode) onOpenBook(book.id);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveListMenuId(activeListMenuId === book.id ? null : book.id);
                      setSelectedBookIndex(idx);
                    }}
                    className={`relative p-3.5 sm:p-4 hover:bg-amber-900/5 transition cursor-pointer flex items-center justify-between group ${
                      selectedBookIndex === idx
                        ? 'bg-amber-800/15 ring-2 ring-inset ring-amber-600/70'
                        : ''
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {/* Edit Mode Delete Badge */}
                      {isEditMode && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setBookToDelete(book);
                          }}
                          aria-label="Remove book"
                          className="w-6 h-6 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shrink-0 shadow-sm transition animate-pulse"
                        >
                          <Trash2 className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                      )}

                      <div className="w-10 h-14 bg-stone-800 rounded-xs shrink-0 overflow-hidden shadow-xs">
                        <ShelfCover bookId={book.id} title={book.metadataOverrides.title || book.title} />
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

                    <div className="flex items-center gap-4 sm:gap-6 shrink-0 text-xs">
                      <span className="capitalize text-stone-600 hidden sm:inline">{book.readingStatus}</span>
                      <span className="font-mono text-stone-800 font-bold">
                        {book.canonicalPosition?.progressPercentage || 0}%
                      </span>

                      {/* List Item Options Menu */}
                      <div className="relative">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveListMenuId(activeListMenuId === book.id ? null : book.id);
                            setSelectedBookIndex(idx);
                          }}
                          aria-label="Options"
                          className="p-1 rounded-lg text-stone-500 hover:text-stone-800 hover:bg-amber-900/10 transition"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>

                        {activeListMenuId === book.id && (
                          <>
                            <div
                              className="fixed inset-0 z-40"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveListMenuId(null);
                              }}
                            />
                            <div
                              className="absolute right-0 top-full mt-1 w-48 ibooks-linen-dark rounded-xl shadow-2xl p-1 z-50 text-xs animate-popover origin-top-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="px-2.5 py-1.5 border-b border-white/10 text-[11px] font-serif font-bold text-[#f7e2c0] truncate">
                                {book.metadataOverrides.title || book.title}
                              </div>
                              <div className="py-1">
                                <button
                                  onClick={() => {
                                    BookRepository.updateReadingStatus(book.id, 'reading');
                                    setActiveListMenuId(null);
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-amber-200 flex items-center gap-2 cursor-pointer transition active:scale-[0.98]"
                                >
                                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                                  <span>Mark Reading</span>
                                </button>
                                <button
                                  onClick={() => {
                                    BookRepository.updateReadingStatus(book.id, 'completed');
                                    setActiveListMenuId(null);
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-emerald-200 flex items-center gap-2 cursor-pointer transition active:scale-[0.98]"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                  <span>Mark Finished</span>
                                </button>
                                <button
                                  onClick={() => {
                                    setEditingBook(book);
                                    setActiveListMenuId(null);
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-stone-100 flex items-center gap-2 cursor-pointer transition active:scale-[0.98]"
                                >
                                  <Edit3 className="w-3.5 h-3.5 text-stone-400" />
                                  <span>Edit Metadata</span>
                                </button>
                                <button
                                  onClick={() => {
                                    setActiveListMenuId(null);
                                    setBookToDelete(book);
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-red-950/60 text-red-400 flex items-center gap-2 cursor-pointer transition active:scale-[0.98]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Remove Book</span>
                                </button>
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ); })}
                <div aria-hidden="true" style={{ height: Math.max(0, sortedBooks.length - windowed.end) * windowed.rowHeight }} />
              </div>
            </div>
          </div>
        )}
      </div>

      {recommendationsBottom && recommendationShelf}

      {/* Delete Confirmation Modal */}
      {bookToDelete && (
        <DeleteBookModal
          book={bookToDelete}
          isOpen={!!bookToDelete}
          onConfirm={handleConfirmDelete}
          onCancel={() => setBookToDelete(null)}
        />
      )}

      {/* Keyboard Shortcuts Cheat Sheet */}
      <KeyboardShortcutsModal
        isOpen={showShortcutsModal}
        onClose={() => setShowShortcutsModal(false)}
        context="library"
      />

      {/* Undo Delete Toast */}
      {undoToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-3 bg-stone-900/95 border border-amber-900/60 rounded-2xl shadow-2xl text-xs text-stone-200 backdrop-blur-md animate-in slide-in-from-bottom-4">
          <span className="truncate max-w-xs sm:max-w-md">
            Removed <strong className="text-amber-200">"{undoToast.title}"</strong> from library.
          </span>
          <button
            onClick={handleUndoDelete}
            className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold flex items-center gap-1.5 transition press-feedback shadow-xs shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {/* Edit Metadata Modal */}
      {editingBook && (
        <MetadataModal
          book={editingBook}
          onClose={() => setEditingBook(null)}
          onSaved={() => syncEngine.scheduleDebouncedSync(1000)}
        />
      )}

      {/* Duplicate Resolution Modal */}
      {duplicateError && <p role="alert" className="p-3 text-red-700">{duplicateError}</p>}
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
