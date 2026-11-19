import React from 'react';
import { BookOpen, Home } from 'lucide-react';

interface NotFoundPageProps {
  onReturnToLibrary: () => void;
  onGoToLanding: () => void;
}

export const NotFoundPage: React.FC<NotFoundPageProps> = ({
  onReturnToLibrary,
  onGoToLanding,
}) => {
  return (
    <div className="min-h-screen bg-stone-100 dark:bg-stone-950 flex flex-col items-center justify-center p-6 selection:bg-amber-500 selection:text-white">
      {/* Ambient Warm Glow */}
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[400px] bg-radial from-amber-600/10 via-transparent to-transparent blur-3xl pointer-events-none" />

      <div className="max-w-md w-full apple-floating-panel rounded-3xl p-8 text-center space-y-6 z-10 shadow-2xl">
        {/* Skeuomorphic Graphic / Icon */}
        <div className="relative mx-auto w-20 h-20 rounded-2xl bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
          <BookOpen className="w-10 h-10 stroke-[1.5]" />
          <div className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-amber-600 text-white text-[11px] font-bold flex items-center justify-center shadow-xs">
            404
          </div>
        </div>

        {/* Heading & Literary Description */}
        <div className="space-y-2">
          <span className="text-[10px] uppercase font-mono tracking-widest text-amber-700 dark:text-amber-400 font-bold">
            Folio Not Found
          </span>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 dark:text-stone-100 tracking-tight">
            Book Lost in the Stacks
          </h1>
          <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed max-w-sm mx-auto">
            The page, collection, or book you were searching for is not present on this shelf.
            It may have been moved, archived, or never entered into the library catalog.
          </p>
        </div>

        {/* Clear Wayfinding Actions */}
        <div className="pt-2 space-y-2.5">
          <button
            onClick={onReturnToLibrary}
            className="w-full py-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-semibold text-xs shadow-md transition press-feedback flex items-center justify-center gap-2"
          >
            <BookOpen className="w-4 h-4" />
            <span>Return to Wooden Bookshelf</span>
          </button>

          <button
            onClick={onGoToLanding}
            className="w-full py-2.5 bg-stone-200/80 hover:bg-stone-300 dark:bg-stone-800/80 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 rounded-xl font-medium text-xs transition press-feedback flex items-center justify-center gap-2 border border-stone-300/60 dark:border-stone-700/60"
          >
            <Home className="w-4 h-4 text-stone-500" />
            <span>Visit Landing Page</span>
          </button>
        </div>

        {/* Quiet Footnote */}
        <div className="pt-4 border-t border-stone-200/60 dark:border-stone-800/60 text-[11px] text-stone-400">
          Vigilant Memory · Offline-First EPUB Reading Instrument
        </div>
      </div>
    </div>
  );
};
