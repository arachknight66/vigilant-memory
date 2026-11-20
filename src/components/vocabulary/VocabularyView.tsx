import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { TextAnchor, VocabularyStatus } from '../../types/domain';
import { VocabularyRepository } from '../../db/repositories/VocabularyRepository';
import { FlashcardQuizModal } from './FlashcardQuizModal';
import {
  BookmarkPlus,
  BookOpen,
  Search,
  Brain,
  Download,
  Trash2,
  ArrowUpRight,
} from 'lucide-react';

interface VocabularyViewProps {
  onJumpToBookAnchor?: (bookId: string, anchor: TextAnchor) => void;
  userId?: string;
}

export const VocabularyView: React.FC<VocabularyViewProps> = ({
  onJumpToBookAnchor,
  userId = 'local',
}) => {
  const items = useLiveQuery(() => VocabularyRepository.getAll(userId), [userId]) || [];

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | VocabularyStatus>('all');
  const [isQuizOpen, setIsQuizOpen] = useState(false);

  const activeItems = items.filter((item) => !item.deletedAt);

  const filteredItems = activeItems.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const word = item.word.toLowerCase();
      const def = item.definition.toLowerCase();
      const book = item.bookTitle.toLowerCase();
      return word.includes(q) || def.includes(q) || book.includes(q);
    }

    return true;
  });

  const exportAnkiTsv = () => {
    const tsv = VocabularyRepository.exportAnkiTsv(activeItems);
    const blob = new Blob([tsv], { type: 'text/tab-separated-values;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vigilant_memory_anki_deck_${new Date().toISOString().slice(0, 10)}.tsv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = () => {
    const jsonStr = JSON.stringify(activeItems, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vigilant_memory_vocabulary_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const STATUS_BADGES: Record<VocabularyStatus, { label: string; color: string }> = {
    learning: { label: 'Learning', color: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
    reviewing: { label: 'Reviewing', color: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' },
    mastered: { label: 'Mastered', color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
  };

  return (
    <div className="min-h-full pb-20 sm:pb-8 max-w-7xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 dark:text-stone-100 tracking-tight">
            Vocabulary Deck
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            {activeItems.length} {activeItems.length === 1 ? 'word' : 'words'} saved from your reading
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeItems.length > 0 && (
            <button
              onClick={() => setIsQuizOpen(true)}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition"
            >
              <Brain className="w-4 h-4" />
              <span>Practice Flashcards</span>
            </button>
          )}

          <div className="flex items-center gap-1">
            <button
              onClick={exportAnkiTsv}
              title="Export Anki TSV"
              className="px-3 py-2 bg-stone-200/80 hover:bg-stone-300 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-medium flex items-center gap-1 transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Anki</span>
            </button>

            <button
              onClick={exportJson}
              title="Export JSON"
              className="p-2 bg-stone-200/80 hover:bg-stone-300 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl text-xs transition"
            >
              JSON
            </button>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-stone-100/60 dark:bg-stone-900/60 p-2.5 rounded-2xl border border-stone-200 dark:border-stone-800 text-xs">
        {/* Status Filter */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-xl font-medium transition ${
              statusFilter === 'all'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            All ({activeItems.length})
          </button>
          <button
            onClick={() => setStatusFilter('learning')}
            className={`px-3 py-1.5 rounded-xl font-medium transition ${
              statusFilter === 'learning'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            Learning
          </button>
          <button
            onClick={() => setStatusFilter('reviewing')}
            className={`px-3 py-1.5 rounded-xl font-medium transition ${
              statusFilter === 'reviewing'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            Reviewing
          </button>
          <button
            onClick={() => setStatusFilter('mastered')}
            className={`px-3 py-1.5 rounded-xl font-medium transition ${
              statusFilter === 'mastered'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            Mastered
          </button>
        </div>

        {/* Search */}
        <div className="relative sm:w-64">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search saved words..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 bg-stone-200/50 dark:bg-stone-800/50 border border-stone-300 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 placeholder-stone-400 focus:outline-hidden focus:ring-2 focus:ring-amber-600 text-xs"
          />
        </div>
      </div>

      {/* Cards Grid */}
      {filteredItems.length === 0 ? (
        <div className="py-16 text-center space-y-3">
          <BookmarkPlus className="w-12 h-12 text-stone-300 dark:text-stone-700 mx-auto stroke-1" />
          <div className="space-y-1">
            <h3 className="font-serif font-bold text-base text-stone-800 dark:text-stone-200">
              {searchQuery ? 'No words matched your search' : 'Your vocabulary deck is empty'}
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 max-w-sm mx-auto">
              {searchQuery
                ? `No saved words match "${searchQuery}".`
                : 'While reading any book, select words and tap "Define" to look them up and save them here.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="bg-stone-100/50 dark:bg-stone-800/40 hover:bg-stone-100 dark:hover:bg-stone-800 border border-stone-200/80 dark:border-stone-800 rounded-2xl p-4 flex flex-col justify-between space-y-3 transition group text-xs text-stone-800 dark:text-stone-200"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-serif font-bold text-base text-stone-900 dark:text-stone-100">
                        {item.word}
                      </span>
                      {item.lemma && item.lemma !== item.word.toLowerCase() && (
                        <span className="text-[11px] text-stone-400 italic">({item.lemma})</span>
                      )}
                    </div>
                    {item.phonetics && (
                      <span className="text-[11px] font-mono text-amber-700 dark:text-amber-400">
                        {item.phonetics}
                      </span>
                    )}
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-medium uppercase tracking-wider ${
                      STATUS_BADGES[item.status].color
                    }`}
                  >
                    {STATUS_BADGES[item.status].label}
                  </span>
                </div>

                <div className="space-y-1">
                  <span className="font-semibold text-amber-800 dark:text-amber-300 uppercase text-[10px] tracking-wider">
                    [{item.partOfSpeech || 'Word'}]
                  </span>
                  <p className="leading-relaxed text-stone-700 dark:text-stone-300">
                    {item.definition}
                  </p>
                </div>

                {item.contextSentence && (
                  <blockquote className="pl-2 border-l-2 border-amber-500/70 italic text-stone-600 dark:text-stone-400 text-[11px] leading-relaxed">
                    "{item.contextSentence}"
                  </blockquote>
                )}
              </div>

              {/* Card Footer */}
              <div className="pt-2 border-t border-stone-200/60 dark:border-stone-800/60 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
                <div className="flex items-center gap-1.5 truncate max-w-[65%]">
                  <BookOpen className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                  <span className="truncate">{item.bookTitle}</span>
                </div>

                <div className="flex items-center gap-1">
                  {onJumpToBookAnchor && (
                    <button
                      onClick={() => onJumpToBookAnchor(item.bookId, item.anchor)}
                      title="Jump to book passage"
                      className="p-1 text-stone-400 hover:text-amber-600 rounded transition"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <select
                    value={item.status}
                    onChange={(e) =>
                      VocabularyRepository.updateStatus(item.id, e.target.value as VocabularyStatus)
                    }
                    className="bg-transparent text-[10px] font-medium text-stone-600 dark:text-stone-400 cursor-pointer focus:outline-hidden"
                  >
                    <option value="learning">Learning</option>
                    <option value="reviewing">Reviewing</option>
                    <option value="mastered">Mastered</option>
                  </select>

                  <button
                    onClick={() => VocabularyRepository.delete(item.id)}
                    title="Delete word"
                    className="p-1 text-stone-400 hover:text-red-600 rounded transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Quiz Modal */}
      {isQuizOpen && (
        <FlashcardQuizModal
          isOpen={true}
          cards={filteredItems}
          onClose={() => setIsQuizOpen(false)}
          onFinished={() => setIsQuizOpen(false)}
        />
      )}
    </div>
  );
};
