import React, { useState } from 'react';
import type { ReadingStatus } from '../../types/domain';
import type { ShelfBook } from './shelf-book';
import { BookRepository } from '../../db/repositories/BookRepository';
import { Edit3, X, Save } from 'lucide-react';

interface MetadataModalProps {
  book: ShelfBook | null;
  onClose: () => void;
  onSaved?: () => void;
}

export const MetadataModal: React.FC<MetadataModalProps> = ({ book, onClose, onSaved }) => {
  if (!book) return null;

  const [title, setTitle] = useState(book.metadataOverrides.title || book.title);
  const [author, setAuthor] = useState(book.metadataOverrides.author || book.author);
  const [series, setSeries] = useState(book.metadataOverrides.series || book.series || '');
  const [seriesIndex, setSeriesIndex] = useState<string>(
    book.metadataOverrides.seriesIndex?.toString() || book.seriesIndex?.toString() || '',
  );
  const [tagsStr, setTagsStr] = useState(
    (book.metadataOverrides.tags || []).join(', '),
  );
  const [status, setStatus] = useState<ReadingStatus>(book.readingStatus);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedTags = tagsStr
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const parsedSeriesIdx = seriesIndex.trim() ? parseFloat(seriesIndex) : null;

      await BookRepository.updateMetadataOverrides(book.id, {
        title: title.trim() || book.title,
        author: author.trim() || book.author,
        series: series.trim() || undefined,
        seriesIndex: parsedSeriesIdx,
        tags: parsedTags,
      });

      if (status !== book.readingStatus) {
        await BookRepository.updateReadingStatus(book.id, status);
      }

      onSaved?.();
      onClose();
    } catch (err) {
      console.error('Failed to update book metadata:', err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/60 backdrop-blur-xs animate-backdrop"
      />

      <div className="relative w-full max-w-lg ibooks-linen-sheet rounded-2xl p-6 z-10 space-y-4 animate-modal text-[#2d241c]">
        <div className="flex items-center justify-between pb-3 border-b border-[#8e7f6f]/30">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#b45309]/15 border border-[#b45309]/30 text-[#92400e] flex items-center justify-center shadow-xs">
              <Edit3 className="w-4 h-4" />
            </div>
            <h3 className="font-serif font-bold text-base text-[#2d241c] drop-shadow-[0_1px_0_rgba(255,255,255,0.8)]">
              Edit Book Details
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#6b5d4f] hover:text-[#2d241c] rounded-md hover:bg-black/5 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-3.5 text-xs">
          <div>
            <label className="block text-[#6b5d4f] font-semibold text-[11px] mb-1">
              Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 bg-white/90 border border-[#9c8e7f] rounded-xl text-[#2d241c] focus:outline-hidden focus:ring-2 focus:ring-[#b45309] shadow-inner"
            />
          </div>

          <div>
            <label className="block text-[#6b5d4f] font-semibold text-[11px] mb-1">
              Author
            </label>
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="w-full px-3 py-2 bg-white/90 border border-[#9c8e7f] rounded-xl text-[#2d241c] focus:outline-hidden focus:ring-2 focus:ring-[#b45309] shadow-inner"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-[#6b5d4f] font-semibold text-[11px] mb-1">
                Series
              </label>
              <input
                type="text"
                placeholder="e.g. The Lord of the Rings"
                value={series}
                onChange={(e) => setSeries(e.target.value)}
                className="w-full px-3 py-2 bg-white/90 border border-[#9c8e7f] rounded-xl text-[#2d241c] focus:outline-hidden focus:ring-2 focus:ring-[#b45309] shadow-inner"
              />
            </div>

            <div>
              <label className="block text-[#6b5d4f] font-semibold text-[11px] mb-1">
                Book #
              </label>
              <input
                type="number"
                step="any"
                placeholder="1"
                value={seriesIndex}
                onChange={(e) => setSeriesIndex(e.target.value)}
                className="w-full px-3 py-2 bg-white/90 border border-[#9c8e7f] rounded-xl text-[#2d241c] focus:outline-hidden focus:ring-2 focus:ring-[#b45309] shadow-inner"
              />
            </div>
          </div>

          <div>
            <label className="block text-[#6b5d4f] font-semibold text-[11px] mb-1">
              Reading Status
            </label>
            <div className="flex rounded-xl border border-[#9c8e7f]/60 bg-[#e4ded2]/60 p-0.5 shadow-inner">
              {(['unread', 'reading', 'completed'] as ReadingStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className={`flex-1 py-1.5 rounded-lg text-center font-medium capitalize text-xs transition cursor-pointer ${
                    status === st
                      ? 'ibooks-glossy-primary shadow-xs'
                      : 'text-[#6b5d4f] hover:text-[#2d241c]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[#6b5d4f] font-semibold text-[11px] mb-1">
              Tags (comma-separated)
            </label>
            <input
              type="text"
              placeholder="fiction, sci-fi, classics"
              value={tagsStr}
              onChange={(e) => setTagsStr(e.target.value)}
              className="w-full px-3 py-2 bg-white/90 border border-[#9c8e7f] rounded-xl text-[#2d241c] focus:outline-hidden focus:ring-2 focus:ring-[#b45309] shadow-inner"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#8e7f6f]/30">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 ibooks-glossy-secondary rounded-xl text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 ibooks-glossy-primary font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer shadow-md"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
