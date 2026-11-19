import React, { useState } from 'react';
import type { LocalBookRecord, ReadingStatus } from '../../types/domain';
import { BookRepository } from '../../db/repositories/BookRepository';
import { Edit3, X, Save } from 'lucide-react';

interface MetadataModalProps {
  book: LocalBookRecord | null;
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
        className="fixed inset-0 bg-stone-900/50 backdrop-blur-xs animate-backdrop"
      />

      <div className="relative w-full max-w-lg bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl shadow-2xl p-6 z-10 space-y-4 animate-modal text-stone-900 dark:text-stone-100">
        <div className="flex items-center justify-between pb-3 border-b border-stone-200 dark:border-stone-800">
          <div className="flex items-center gap-2">
            <Edit3 className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h3 className="font-bold text-base">Edit Book Details</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div>
            <label className="block text-stone-500 dark:text-stone-400 font-semibold mb-1">
              TITLE
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-hidden focus:ring-2 focus:ring-amber-600"
            />
          </div>

          <div>
            <label className="block text-stone-500 dark:text-stone-400 font-semibold mb-1">
              AUTHOR
            </label>
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="w-full px-3 py-2 bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-hidden focus:ring-2 focus:ring-amber-600"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-stone-500 dark:text-stone-400 font-semibold mb-1">
                SERIES
              </label>
              <input
                type="text"
                placeholder="e.g. The Lord of the Rings"
                value={series}
                onChange={(e) => setSeries(e.target.value)}
                className="w-full px-3 py-2 bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-hidden focus:ring-2 focus:ring-amber-600"
              />
            </div>

            <div>
              <label className="block text-stone-500 dark:text-stone-400 font-semibold mb-1">
                BOOK #
              </label>
              <input
                type="number"
                step="any"
                placeholder="1"
                value={seriesIndex}
                onChange={(e) => setSeriesIndex(e.target.value)}
                className="w-full px-3 py-2 bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-hidden focus:ring-2 focus:ring-amber-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-stone-500 dark:text-stone-400 font-semibold mb-1">
              READING STATUS
            </label>
            <div className="flex rounded-xl border border-stone-200 dark:border-stone-800 p-0.5">
              {(['unread', 'reading', 'completed'] as ReadingStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className={`flex-1 py-1.5 rounded-lg text-center font-medium capitalize transition ${
                    status === st
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-stone-500 dark:text-stone-400 font-semibold mb-1">
              TAGS (COMMA-SEPARATED)
            </label>
            <input
              type="text"
              placeholder="fiction, sci-fi, classics"
              value={tagsStr}
              onChange={(e) => setTagsStr(e.target.value)}
              className="w-full px-3 py-2 bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-hidden focus:ring-2 focus:ring-amber-600"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-2 border-t border-stone-200 dark:border-stone-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-medium rounded-xl flex items-center gap-1.5 shadow-xs transition"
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
