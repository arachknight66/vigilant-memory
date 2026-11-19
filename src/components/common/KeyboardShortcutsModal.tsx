import React from 'react';
import { X, Keyboard, BookOpen, Compass, Sparkles } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
  context?: 'library' | 'reader' | 'global';
}

interface ShortcutItem {
  keys: string[];
  description: string;
}

interface ShortcutGroup {
  title: string;
  icon: React.ReactNode;
  shortcuts: ShortcutItem[];
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  isOpen,
  onClose,
  context = 'global',
}) => {
  if (!isOpen) return null;

  const shortcutGroups: ShortcutGroup[] = [
    {
      title: 'Global Navigation',
      icon: <Compass className="w-4 h-4 text-amber-500" />,
      shortcuts: [
        { keys: ['1'], description: 'Jump to Bookshelf Library' },
        { keys: ['2'], description: 'Jump to Vocabulary Deck' },
        { keys: ['3'], description: 'Jump to Reading Analytics' },
        { keys: ['4'], description: 'Jump to Settings' },
        { keys: ['5'], description: 'Jump to Reader Profile' },
        { keys: ['⌘', 'K'], description: 'Quick search books or in-book text' },
        { keys: ['?'], description: 'Toggle keyboard shortcuts cheat sheet' },
        { keys: ['Esc'], description: 'Close modals, menus, or exit reader' },
      ],
    },
    {
      title: 'Bookshelf & Library',
      icon: <BookOpen className="w-4 h-4 text-amber-600" />,
      shortcuts: [
        { keys: ['←', '→'], description: 'Select adjacent books on the shelf' },
        { keys: ['↑', '↓'], description: 'Navigate between upper and lower shelves' },
        { keys: ['Enter'], description: 'Open selected book' },
        { keys: ['Delete'], description: 'Remove selected book (with confirmation)' },
        { keys: ['E'], description: 'Toggle bookshelf Edit mode' },
        { keys: ['G'], description: 'Switch to Skeuomorphic Bookshelf Grid' },
        { keys: ['L'], description: 'Switch to Parchment List view' },
        { keys: ['I'], description: 'Open Import EPUB dropzone' },
        { keys: ['C'], description: 'Toggle Collections menu (Reading/Unread/Done)' },
        { keys: ['/'], description: 'Focus library search bar' },
      ],
    },
    {
      title: 'EPUB Reader Controls',
      icon: <Sparkles className="w-4 h-4 text-amber-400" />,
      shortcuts: [
        { keys: ['Space', '→'], description: 'Turn to next page / scroll down' },
        { keys: ['Shift', 'Space'], description: 'Turn to previous page / scroll up' },
        { keys: ['J', 'K'], description: 'Smooth line-by-line scrolling' },
        { keys: ['[', ']'], description: 'Jump to previous / next chapter' },
        { keys: ['Home', 'End'], description: 'Jump to beginning / end of chapter' },
        { keys: ['F'], description: 'Open in-book full-text search drawer' },
        { keys: ['T'], description: 'Toggle Table of Contents drawer' },
        { keys: ['A'], description: 'Toggle Typography & Theme settings' },
        { keys: ['N'], description: 'Toggle Bookmarks, Highlights & Notes' },
        { keys: ['B'], description: 'Bookmark current reading location' },
        { keys: ['Backspace'], description: 'Navigate back to prior reading location' },
      ],
    },
  ];

  // Prioritize relevant group based on active context
  const orderedGroups = [...shortcutGroups].sort((a, b) => {
    if (context === 'reader') {
      if (a.title.includes('Reader')) return -1;
      if (b.title.includes('Reader')) return 1;
    } else if (context === 'library') {
      if (a.title.includes('Library')) return -1;
      if (b.title.includes('Library')) return 1;
    }
    return 0;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-stone-950/70 backdrop-blur-md animate-backdrop"
        onClick={onClose}
      />

      {/* Modal Dialog */}
      <div
        className="relative w-full max-w-2xl bg-stone-900/95 border border-stone-800 rounded-3xl shadow-[0_25px_60px_-15px_rgba(0,0,0,0.75)] backdrop-blur-xl overflow-hidden z-10 animate-modal text-stone-100 flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4.5 border-b border-stone-800/80 flex items-center justify-between bg-stone-900/90">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shadow-xs">
              <Keyboard className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif font-bold text-base text-stone-100 tracking-tight">
                Keyboard Shortcuts
              </h2>
              <p className="text-[11px] text-stone-400">
                Desktop productivity shortcuts for effortless library browsing and reading
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-200 rounded-xl hover:bg-stone-800 transition"
            aria-label="Close shortcuts"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 divide-y divide-stone-800/60">
          {orderedGroups.map((group, groupIdx) => (
            <div key={group.title} className={groupIdx > 0 ? 'pt-5' : ''}>
              <div className="flex items-center gap-2 mb-3">
                {group.icon}
                <h3 className="text-xs font-bold font-serif uppercase tracking-wider text-amber-200/90">
                  {group.title}
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {group.shortcuts.map((sc, scIdx) => (
                  <div
                    key={`${sc.description}-${scIdx}`}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-stone-800/40 border border-stone-800 hover:border-amber-900/40 transition group"
                  >
                    <span className="text-xs text-stone-300 group-hover:text-stone-100 transition truncate pr-2">
                      {sc.description}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {sc.keys.map((k, kIdx) => (
                        <kbd
                          key={kIdx}
                          className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-stone-950/80 border border-stone-700/80 rounded-md text-amber-300 shadow-xs"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-stone-800/80 bg-stone-950/50 flex items-center justify-between text-[11px] text-stone-400">
          <span>Tip: Press <kbd className="px-1.5 py-0.5 font-mono bg-stone-800 text-amber-300 rounded text-[10px]">?</kbd> anytime to open or dismiss this cheat sheet</span>
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 rounded-xl font-medium text-xs transition"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
