import React, { useEffect, useState } from 'react';
import { DictionaryLookupService, type LookupResult } from '../../dictionary/lookup-service';
import { Volume2, X, Loader2 } from 'lucide-react';

interface DictionaryPopoverProps {
  word: string;
  x: number;
  y: number;
  contextSentence: string;
  onClose: () => void;
}

export const DictionaryPopover: React.FC<DictionaryPopoverProps> = ({
  word,
  x,
  y,
  contextSentence,
  onClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<LookupResult | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setResult(null);

    DictionaryLookupService.lookup(word)
      .then((res) => {
        if (active) {
          setResult(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [word]);

  const playAudio = () => {
    if (result?.audioUrl) {
      const audio = new Audio(result.audioUrl);
      audio.play().catch(() => {});
    }
  };

  // Clamp coordinates inside window viewport
  const popoverWidth = 340;
  const left = Math.max(12, Math.min(window.innerWidth - popoverWidth - 12, x - popoverWidth / 2));
  const top = y > 280 ? y - 270 : y + 36;

  return (
    <div
      style={{ left: `${left}px`, top: `${top}px` }}
      className="fixed w-84 max-w-[calc(100vw-24px)] bg-stone-50 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 rounded-2xl shadow-2xl p-4 z-40 animate-popover text-stone-900 dark:text-stone-100"
    >
      <div className="flex items-start justify-between pb-2 mb-2 border-b border-stone-200 dark:border-stone-800">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold font-serif">{word}</span>
            {result?.lemma && result.lemma !== word.toLowerCase() && (
              <span className="text-xs text-stone-500 italic">({result.lemma})</span>
            )}
          </div>
          {result?.phonetics && (
            <div className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400 font-mono mt-0.5">
              <span>{result.phonetics}</span>
              {result.audioUrl && (
                <button
                  onClick={playAudio}
                  aria-label="Play pronunciation"
                  className="p-0.5 hover:text-amber-600 rounded transition"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        <button
          onClick={onClose}
          aria-label="Close definition"
          className="p-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-lg transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-6 text-stone-400">
          <Loader2 className="w-5 h-5 animate-spin mr-2" />
          <span className="text-xs">Looking up definition...</span>
        </div>
      ) : result ? (
        <div className="space-y-3">
          <div className="max-h-40 overflow-y-auto space-y-2 pr-1 text-xs leading-relaxed">
            {result.senses.slice(0, 3).map((sense, idx) => (
              <div key={idx} className="space-y-0.5">
                <span className="font-semibold text-amber-800 dark:text-amber-300 mr-1.5 uppercase text-[10px] tracking-wider">
                  [{sense.partOfSpeech}]
                </span>
                {sense.definitions.slice(0, 2).map((def, defIdx) => (
                  <div key={defIdx} className="mb-1">
                    <span className="text-stone-800 dark:text-stone-200">{def.definition}</span>
                    {def.example && (
                      <p className="text-stone-500 dark:text-stone-400 italic pl-2 border-l border-amber-300 dark:border-amber-700 text-[11px] mt-0.5">
                        "{def.example}"
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>

          {contextSentence && (
            <div className="pt-2 border-t border-stone-200 dark:border-stone-800 text-[11px] text-stone-600 dark:text-stone-400">
              <span className="font-medium text-stone-700 dark:text-stone-300">In context: </span>
              <span className="italic">"{contextSentence}"</span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-between">
            <span className="text-[10px] text-stone-400 capitalize">Source: {result.source.replace('_', ' ')}</span>
          </div>
        </div>
      ) : (
        <div className="py-3 text-center space-y-2">
          <p className="text-xs text-stone-500">No definitions found for "{word}".</p>
        </div>
      )}
    </div>
  );
};
