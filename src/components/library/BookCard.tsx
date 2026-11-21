import React, { useState, useEffect } from 'react';
import type { LocalBookRecord, ReadingStatus } from '../../types/domain';
import { BookOpen, CheckCircle, Clock, MoreVertical, Trash2, Edit3, Cloud } from 'lucide-react';

interface BookCardProps {
  book: LocalBookRecord;
  index?: number;
  isSelected?: boolean;
  isEditMode?: boolean;
  onOpen: (bookId: string) => void;
  onEditMetadata: (book: LocalBookRecord) => void;
  onStatusChange: (bookId: string, status: ReadingStatus) => void;
  onDelete: (bookId: string) => void;
  onSelect?: () => void;
}

const CLOTH_PALETTES = [
  {
    name: 'plum',
    bg: 'radial-gradient(ellipse at 50% 35%, #46224e 0%, #2b1132 75%, #18071c 100%)',
    border: 'rgba(242, 222, 174, 0.75)',
    title: '#faf3e6',
    author: '#d5c4b1',
  },
  {
    name: 'burgundy',
    bg: 'radial-gradient(ellipse at 50% 35%, #6a1b24 0%, #440c13 75%, #240407 100%)',
    border: 'rgba(242, 222, 174, 0.75)',
    title: '#faf3e6',
    author: '#d5c4b1',
  },
  {
    name: 'leather',
    bg: 'radial-gradient(ellipse at 50% 35%, #56331b 0%, #381c0c 75%, #200d04 100%)',
    border: 'rgba(245, 225, 175, 0.8)',
    title: '#fbf4e8',
    author: '#d8c7b3',
  },
  {
    name: 'navy',
    bg: 'radial-gradient(ellipse at 50% 35%, #1d3150 0%, #0f1c30 75%, #060b14 100%)',
    border: 'rgba(240, 220, 170, 0.75)',
    title: '#f5efe4',
    author: '#c8bfb3',
  },
  {
    name: 'forest',
    bg: 'radial-gradient(ellipse at 50% 35%, #1a422a 0%, #0d2617 75%, #05130a 100%)',
    border: 'rgba(240, 220, 170, 0.75)',
    title: '#f6f0e6',
    author: '#c8c0b4',
  },
  {
    name: 'espresso',
    bg: 'radial-gradient(ellipse at 50% 35%, #3c2319 0%, #24130c 75%, #130805 100%)',
    border: 'rgba(245, 225, 175, 0.8)',
    title: '#fbf4e8',
    author: '#d8c7b3',
  },
];

export const BookCard: React.FC<BookCardProps> = ({
  book,
  index = 0,
  isSelected = false,
  isEditMode = false,
  onOpen,
  onEditMetadata,
  onStatusChange,
  onDelete,
  onSelect,
}) => {
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!book.coverThumbnail) {
      setCoverUrl(null);
      return;
    }

    const url = URL.createObjectURL(book.coverThumbnail);
    setCoverUrl(url);

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [book.coverThumbnail]);

  const displayTitle = book.metadataOverrides.title || book.title;
  const displayAuthor = book.metadataOverrides.author || book.author;
  const progress = book.canonicalPosition?.progressPercentage || 0;

  // Pick deterministic classic cloth palette based on title
  const paletteIndex = Math.abs(
    displayTitle.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)
  ) % CLOTH_PALETTES.length;
  const palette = CLOTH_PALETTES[paletteIndex];

  return (
    <div
      style={{ '--stagger-index': index } as React.CSSProperties}
      className="group relative flex flex-col items-center justify-end select-none animate-card-rise"
    >
      {/* Physical Book Item */}
      <div
        tabIndex={0}
        onClick={() => {
          if (!isEditMode) onOpen(book.id);
        }}
        onFocus={onSelect}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setMenuOpen(true);
          onSelect?.();
        }}
        className={`ibooks-book-item relative cursor-pointer w-28 sm:w-34 md:w-38 lg:w-42 aspect-[2/3] rounded-[3px] ibooks-book-shadow transition-[transform,box-shadow] duration-200 active:scale-[0.98] outline-none ${
          isEditMode ? 'ring-2 ring-red-500/80 ring-offset-2 ring-offset-[#261406]' : ''
        } ${
          isSelected
            ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-[#261406] shadow-[0_16px_32px_rgba(0,0,0,0.85)] -translate-y-2 scale-[1.02] z-20'
            : ''
        }`}
      >
        {/* Left 3D Spine Crease Highlight */}
        <div className="ibooks-book-spine" />

        {/* Right Edge Layered Paper Pages */}
        <div className="ibooks-book-pages" />

        {/* Authentic Top Silk Ribbon Bookmark */}
        {book.readingStatus === 'unread' && (
          <div
            className="absolute top-0 right-3 z-10 w-4 h-6 bg-gradient-to-b from-[#2563eb] to-[#1d4ed8] shadow-md border-t border-white/40 flex items-center justify-center text-[7px] text-white font-bold"
            style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)' }}
            title="Unread"
          />
        )}
        {book.readingStatus === 'reading' && (
          <div
            className="absolute top-0 right-3 z-10 w-5 h-7 bg-gradient-to-b from-[#dc2626] to-[#991b1b] shadow-md border-t border-white/40 flex items-start justify-center pt-0.5 text-[8px] text-white font-bold font-mono"
            style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 85%, 0 100%)' }}
            title={`Reading (${progress}%)`}
          >
            {progress > 0 ? `${progress}%` : '•'}
          </div>
        )}
        {book.readingStatus === 'completed' && (
          <div
            className="absolute top-0 right-3 z-10 w-4 h-6 bg-gradient-to-b from-[#16a34a] to-[#15803d] shadow-md border-t border-white/40 flex items-center justify-center text-[7px] text-white font-bold"
            style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)' }}
            title="Completed"
          />
        )}

        {/* Cloud Badge (Synced / Stored) */}
        {book.cloudSyncStatus === 'synced' && book.epubStoragePath && (
          <div
            className="absolute top-1.5 left-2 z-10 text-white/80 drop-shadow-md"
            title="Synced to Dogear"
          >
            <Cloud className="w-3.5 h-3.5 stroke-[2]" />
          </div>
        )}

        {/* Cover Presentation: Image OR Classic Cloth Hardcover */}
        {coverUrl ? (
          <div className="relative w-full h-full rounded-[3px] overflow-hidden bg-stone-900">
            <img
              src={coverUrl}
              alt={displayTitle}
              className="w-full h-full object-cover"
            />
            {/* Subtle paper gloss texture overlay */}
            <div className="absolute inset-0 bg-gradient-to-tr from-black/20 via-transparent to-white/10 pointer-events-none" />
          </div>
        ) : (
          /* Classic Steve Jobs / Apple iBooks Embossed Cloth Hardcover */
          <div
            className="relative w-full h-full rounded-[3px] overflow-hidden p-3 flex flex-col justify-between items-center text-center ibooks-cloth"
            style={{ background: palette.bg }}
          >
            {/* Gold Embossed Frame Lines */}
            <div
              className="ibooks-cloth-frame"
              style={{ borderColor: palette.border }}
            />

            {/* Inner Border Line */}
            <div
              className="absolute inset-[15px] border border-dashed opacity-40 pointer-events-none"
              style={{ borderColor: palette.border }}
            />

            {/* Centered Classic Gold Embossed Title */}
            <div className="my-auto z-1 px-1.5 flex flex-col items-center">
              <h3
                className="font-serif font-bold text-xs sm:text-sm tracking-wide leading-snug line-clamp-4"
                style={{
                  color: palette.title,
                  textShadow: '0 1px 2px rgba(0,0,0,0.85), 0 -1px 0 rgba(255,255,255,0.1)',
                }}
              >
                {displayTitle}
              </h3>
            </div>

            {/* Author at the Bottom in Small Caps/Italic Serif */}
            <div className="z-1 pb-1 px-1 max-w-full">
              <p
                className="font-serif italic text-[10px] sm:text-[11px] truncate"
                style={{
                  color: palette.author,
                  textShadow: '0 1px 1px rgba(0,0,0,0.8)',
                }}
              >
                {displayAuthor || 'Classic'}
              </p>
            </div>
          </div>
        )}

        {/* Reading Progress Bookmark Overlay (if in-progress) */}
        {progress > 0 && (
          <div className="absolute bottom-0 inset-x-0 h-1 bg-black/40 z-10">
            <div
              className="h-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.8)]"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {/* Edit Mode Delete Badge */}
        {isEditMode && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete(book.id);
            }}
            aria-label="Delete book"
            className="absolute -top-2 -left-2 z-20 w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center shadow-md hover:bg-red-700 transition"
          >
            <Trash2 className="w-3.5 h-3.5 stroke-[2.5]" />
          </button>
        )}

        {/* Quick Menu Button (hover & accessible) placed at bottom-right away from top ribbons */}
        {!isEditMode && (
          <div className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity z-20">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(!menuOpen);
              }}
              aria-label="Book options"
              className="p-1.5 rounded-lg bg-black/75 hover:bg-black text-stone-200 shadow-md backdrop-blur-xs transition transform active:scale-90 press-feedback"
            >
              <MoreVertical className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Book Context Menu Popover */}
      {menuOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen(false);
            }}
          />
          <div
            className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 w-48 ibooks-linen-dark rounded-xl shadow-2xl p-1 z-50 text-xs backdrop-blur-md animate-popover origin-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-2.5 py-1.5 border-b border-white/10 text-[11px] font-serif font-bold text-[#f7e2c0] truncate">
              {displayTitle}
            </div>

            <div className="py-1">
              <button
                onClick={() => {
                  onStatusChange(book.id, 'reading');
                  setMenuOpen(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-amber-200 flex items-center gap-2 transition active:scale-[0.98] cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                <span>Mark Reading</span>
              </button>

              <button
                onClick={() => {
                  onStatusChange(book.id, 'completed');
                  setMenuOpen(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-emerald-200 flex items-center gap-2 transition active:scale-[0.98] cursor-pointer"
              >
                <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                <span>Mark Finished</span>
              </button>

              <button
                onClick={() => {
                  onStatusChange(book.id, 'unread');
                  setMenuOpen(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-stone-100 flex items-center gap-2 transition active:scale-[0.98] cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-stone-400" />
                <span>Mark Unread</span>
              </button>

              <button
                onClick={() => {
                  onEditMetadata(book);
                  setMenuOpen(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-stone-100 flex items-center gap-2 transition active:scale-[0.98] cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-stone-400" />
                <span>Edit Metadata</span>
              </button>

              <button
                onClick={() => {
                  onDelete(book.id);
                  setMenuOpen(false);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-red-950/60 text-red-400 flex items-center gap-2 transition active:scale-[0.98] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Book</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
