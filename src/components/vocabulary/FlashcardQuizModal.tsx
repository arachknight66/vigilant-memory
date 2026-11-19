import React, { useState } from 'react';
import type { VocabularyItemRecord } from '../../types/domain';
import { VocabularyRepository } from '../../db/repositories/VocabularyRepository';
import { X, Sparkles, CheckCircle2, RotateCcw } from 'lucide-react';

interface FlashcardQuizModalProps {
  isOpen: boolean;
  cards: VocabularyItemRecord[];
  onClose: () => void;
  onFinished: () => void;
}

export const FlashcardQuizModal: React.FC<FlashcardQuizModalProps> = ({
  isOpen,
  cards,
  onClose,
  onFinished,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);

  if (!isOpen || cards.length === 0) return null;

  const currentCard = cards[currentIndex];

  if (!currentCard) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div
          onClick={onClose}
          className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs animate-backdrop"
        />
        <div className="relative w-full max-w-md bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl shadow-2xl p-8 z-10 text-center space-y-4 animate-modal text-stone-900 dark:text-stone-100">
          <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
          <h3 className="font-serif font-bold text-xl">Deck Review Complete!</h3>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            You reviewed {completedCount} {completedCount === 1 ? 'word' : 'words'} today. Keep up the momentum!
          </p>
          <button
            onClick={() => {
              onFinished();
              onClose();
            }}
            className="px-6 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold shadow-xs transition"
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  // Cloze mask: replace word (case-insensitive) in contextSentence with blank "_______"
  const wordRegex = new RegExp(`\\b${currentCard.word}\\b`, 'gi');
  const clozeSentence = currentCard.contextSentence
    ? currentCard.contextSentence.replace(wordRegex, '_______')
    : `Word to define: _______`;

  const handleGrade = async (grade: 'again' | 'good' | 'easy') => {
    try {
      if (grade === 'again') {
        await VocabularyRepository.updateStatus(currentCard.id, 'learning');
      } else if (grade === 'good') {
        await VocabularyRepository.updateStatus(currentCard.id, 'reviewing');
      } else if (grade === 'easy') {
        await VocabularyRepository.updateStatus(currentCard.id, 'mastered');
      }
    } catch (err) {
      console.error('Failed to update card status:', err);
    }

    setCompletedCount((c) => c + 1);
    setIsFlipped(false);
    setCurrentIndex((i) => i + 1);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs animate-backdrop"
      />

      <div className="relative w-full max-w-lg bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl shadow-2xl p-6 sm:p-8 z-10 flex flex-col justify-between min-h-[420px] animate-modal text-stone-900 dark:text-stone-100">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-stone-200 dark:border-stone-800 text-xs">
          <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-semibold uppercase tracking-wider">
            <Sparkles className="w-4 h-4" />
            <span>
              Card {currentIndex + 1} of {cards.length}
            </span>
          </div>

          <button
            onClick={onClose}
            className="p-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Card Body */}
        <div className="py-6 flex-1 flex flex-col justify-center text-center space-y-4">
          {!isFlipped ? (
            /* Front (Cloze Prompt) */
            <div className="space-y-4">
              <span className="px-2.5 py-1 bg-stone-200/60 dark:bg-stone-800 text-stone-600 dark:text-stone-300 rounded-full text-[11px] font-medium uppercase tracking-wider">
                [{currentCard.partOfSpeech || 'Word'}]
              </span>

              <blockquote className="font-serif text-base sm:text-lg leading-relaxed text-stone-800 dark:text-stone-100 italic px-4">
                "{clozeSentence}"
              </blockquote>

              <p className="text-[11px] text-stone-400">
                From <em>{currentCard.bookTitle}</em>
              </p>
            </div>
          ) : (
            /* Back (Revealed Word & Definition) */
            <div className="space-y-3 animate-in fade-in duration-200">
              <div className="space-y-1">
                <h2 className="text-2xl sm:text-3xl font-serif font-bold text-amber-600 dark:text-amber-400">
                  {currentCard.word}
                </h2>
                {currentCard.phonetics && (
                  <p className="text-xs font-mono text-stone-500">{currentCard.phonetics}</p>
                )}
              </div>

              <div className="max-w-md mx-auto p-4 bg-stone-100 dark:bg-stone-800/60 rounded-2xl border border-stone-200 dark:border-stone-800 text-xs text-stone-800 dark:text-stone-200 text-left space-y-1">
                <span className="font-semibold text-amber-700 dark:text-amber-400 uppercase text-[10px] tracking-wider">
                  [{currentCard.partOfSpeech}]
                </span>
                <p className="leading-relaxed">{currentCard.definition}</p>
              </div>

              {currentCard.contextSentence && (
                <p className="text-xs italic text-stone-600 dark:text-stone-400 px-4">
                  "{currentCard.contextSentence}"
                </p>
              )}
            </div>
          )}
        </div>

        {/* Action Controls */}
        <div className="pt-4 border-t border-stone-200 dark:border-stone-800">
          {!isFlipped ? (
            <button
              onClick={() => setIsFlipped(true)}
              className="w-full py-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold shadow-xs transition"
            >
              Show Answer
            </button>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => handleGrade('again')}
                className="py-2.5 px-3 bg-red-100 hover:bg-red-200 dark:bg-red-950/60 dark:hover:bg-red-900/60 text-red-700 dark:text-red-300 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Again</span>
              </button>
              <button
                onClick={() => handleGrade('good')}
                className="py-2.5 px-3 bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 text-amber-800 dark:text-amber-300 rounded-xl text-xs font-semibold transition"
              >
                Good
              </button>
              <button
                onClick={() => handleGrade('easy')}
                className="py-2.5 px-3 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 rounded-xl text-xs font-semibold transition"
              >
                Easy
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
