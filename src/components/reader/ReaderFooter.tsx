import React, { useState } from 'react';
import { RotateCcw, RotateCw } from 'lucide-react';

interface ReaderFooterProps {
  chapterTitle: string;
  currentPage: number;
  totalPages: number;
  currentLocation: number;
  totalLocations: number;
  progressPercentage: number;
  isChromeVisible: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  backStackLabel: string | null;
  onPopBack: () => void;
  onPopForward: () => void;
  onLocationScrub: (targetLocation: number) => void;
}

export const ReaderFooter: React.FC<ReaderFooterProps> = ({
  chapterTitle,
  currentPage,
  totalPages,
  currentLocation,
  totalLocations,
  progressPercentage,
  isChromeVisible,
  canGoBack,
  canGoForward,
  backStackLabel,
  onPopBack,
  onPopForward,
  onLocationScrub,
}) => {
  const [sliderVal, setSliderVal] = useState<number | null>(null);

  const displayLocation = sliderVal ?? currentLocation;
  const displayPercentage =
    totalLocations > 0 ? Math.round((displayLocation / totalLocations) * 100) : progressPercentage;

  return (
    <footer className="fixed bottom-0 inset-x-0 z-30 pointer-events-none pb-[env(safe-area-inset-bottom,0px)]">
      {/* Expanded scrubber when chrome is visible */}
      <div
        className={`pointer-events-auto bg-stone-50/95 dark:bg-stone-900/95 backdrop-blur-md border-t border-stone-200/80 dark:border-stone-800/80 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] transition-[transform,opacity] duration-200 ${
          isChromeVisible ? 'translate-y-0 opacity-100 shadow-lg' : 'translate-y-full opacity-0'
        }`}
        style={{ transitionTimingFunction: 'var(--ease-out)' }}
      >
        <div className="max-w-xl mx-auto space-y-3">
          {/* Navigation Back-Stack Pill */}
          {(canGoBack || canGoForward) && (
            <div className="flex items-center justify-center gap-2">
              {canGoBack && (
                <button
                  onClick={onPopBack}
                  className="px-3 py-1 bg-stone-200/80 dark:bg-stone-800/80 hover:bg-stone-300 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-full text-xs font-medium flex items-center gap-1.5 transition active:scale-[0.96] press-feedback shadow-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Back to {backStackLabel || 'previous'}</span>
                </button>
              )}
              {canGoForward && (
                <button
                  onClick={onPopForward}
                  className="px-3 py-1 bg-stone-200/80 dark:bg-stone-800/80 hover:bg-stone-300 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-full text-xs font-medium flex items-center gap-1.5 transition active:scale-[0.96] press-feedback shadow-xs"
                >
                  <span>Forward</span>
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Slider and scrubber readout */}
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-stone-500 dark:text-stone-400 font-mono">
              <span>Loc {displayLocation} of {totalLocations}</span>
              <span>{displayPercentage}%</span>
            </div>
            <input
              type="range"
              min={1}
              max={Math.max(1, totalLocations)}
              value={displayLocation}
              onChange={(e) => setSliderVal(parseInt(e.target.value, 10))}
              onMouseUp={() => {
                if (sliderVal !== null) {
                  onLocationScrub(sliderVal);
                  setSliderVal(null);
                }
              }}
              onTouchEnd={() => {
                if (sliderVal !== null) {
                  onLocationScrub(sliderVal);
                  setSliderVal(null);
                }
              }}
              className="reader-scrubber w-full cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Minimal Status Line (always visible at bottom) */}
      <div className="pointer-events-auto h-7 px-4 bg-stone-100/60 dark:bg-stone-900/60 backdrop-blur-xs text-[11px] text-stone-600 dark:text-stone-400 flex items-center justify-between font-serif select-none pb-[env(safe-area-inset-bottom,0px)]">
        <span className="truncate max-w-[50%]">
          {chapterTitle} {totalPages > 1 ? `• Page ${currentPage + 1} of ${totalPages}` : ''}
        </span>
        <span className="truncate text-right font-mono text-[10px]">
          Loc {currentLocation} of {totalLocations} • {progressPercentage}%
        </span>
      </div>
    </footer>
  );
};
