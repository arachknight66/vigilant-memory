import React from 'react';
import type { FontFamilyName, ThemeName, TypographyProfile } from '../../types/domain';
import { X, Sun, Moon, Sparkles, BookOpen, AlignJustify, AlignLeft, Columns2, Square } from 'lucide-react';

interface TypographyDrawerProps {
  isOpen: boolean;
  theme: ThemeName;
  typography: TypographyProfile;
  onClose: () => void;
  onThemeChange: (theme: ThemeName) => void;
  onTypographyChange: (typo: TypographyProfile) => void;
}

const FONTS: { id: FontFamilyName; label: string; sample: string }[] = [
  { id: 'Literata', label: 'Literata', sample: 'Serif' },
  { id: 'Inter', label: 'Inter', sample: 'Sans' },
  { id: 'Atkinson Hyperlegible', label: 'Atkinson', sample: 'Accessible' },
  { id: 'JetBrains Mono', label: 'JetBrains Mono', sample: 'Mono' },
  { id: 'Publisher', label: 'Publisher Default', sample: 'Book' },
];

export const TypographyDrawer: React.FC<TypographyDrawerProps> = ({
  isOpen,
  theme,
  typography,
  onClose,
  onThemeChange,
  onTypographyChange,
}) => {
  if (!isOpen) return null;

  const update = (partial: Partial<TypographyProfile>) => {
    onTypographyChange({ ...typography, ...partial });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs animate-backdrop"
      />

      {/* Drawer Panel */}
      <div className="relative w-full sm:w-96 max-h-[85vh] sm:max-h-full sm:h-full bg-stone-50 dark:bg-stone-900 border-l border-stone-200 dark:border-stone-800 shadow-2xl flex flex-col z-10 self-end sm:self-auto rounded-t-2xl sm:rounded-none pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:pb-0 animate-drawer-bottom sm:animate-drawer-right">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-stone-200 dark:border-stone-800">
          <h2 className="text-sm font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
            Typography & Display
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6 text-xs text-stone-800 dark:text-stone-200">
          {/* Theme Palette */}
          <div>
            <label className="block text-stone-500 dark:text-stone-400 font-semibold mb-2">
              THEME
            </label>
            <div className="grid grid-cols-4 gap-2">
              <button
                onClick={() => onThemeChange('light')}
                className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 transition ${
                  theme === 'light'
                    ? 'border-amber-600 bg-amber-50/80 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 ring-2 ring-amber-600'
                    : 'border-stone-300 dark:border-stone-700 hover:border-stone-400'
                }`}
              >
                <Sun className="w-4 h-4 text-amber-600" />
                <span className="text-[11px] font-medium">Light</span>
              </button>

              <button
                onClick={() => onThemeChange('sepia')}
                className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 transition bg-[#F4ECD8] text-[#2C221E] ${
                  theme === 'sepia'
                    ? 'border-amber-800 ring-2 ring-amber-800'
                    : 'border-stone-300 hover:border-stone-400'
                }`}
              >
                <Sparkles className="w-4 h-4 text-amber-800" />
                <span className="text-[11px] font-medium">Sepia</span>
              </button>

              <button
                onClick={() => onThemeChange('dark')}
                className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 transition bg-[#16181D] text-[#E4E2DD] ${
                  theme === 'dark'
                    ? 'border-amber-500 ring-2 ring-amber-500'
                    : 'border-stone-700 hover:border-stone-600'
                }`}
              >
                <Moon className="w-4 h-4 text-amber-400" />
                <span className="text-[11px] font-medium">Dark</span>
              </button>

              <button
                onClick={() => onThemeChange('oled')}
                className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 transition bg-black text-[#D8D6D0] ${
                  theme === 'oled'
                    ? 'border-amber-500 ring-2 ring-amber-500'
                    : 'border-stone-800 hover:border-stone-700'
                }`}
              >
                <BookOpen className="w-4 h-4 text-amber-400" />
                <span className="text-[11px] font-medium">OLED</span>
              </button>
            </div>
          </div>

          {/* Font Family */}
          <div>
            <label className="block text-stone-500 dark:text-stone-400 font-semibold mb-2">
              TYPEFACE
            </label>
            <div className="grid grid-cols-1 gap-1.5">
              {FONTS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => update({ fontFamily: f.id })}
                  className={`px-3 py-2 rounded-xl border flex items-center justify-between transition ${
                    typography.fontFamily === f.id
                      ? 'border-amber-600 bg-amber-50/50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 font-bold'
                      : 'border-stone-200 dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700'
                  }`}
                >
                  <span className="text-sm">{f.label}</span>
                  <span className="text-[11px] text-stone-400">{f.sample}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Font Size */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-stone-500 dark:text-stone-400 font-semibold">FONT SIZE</label>
              <span className="font-mono text-stone-700 dark:text-stone-300">{typography.fontSizePx}px</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs">A</span>
              <input
                type="range"
                min={13}
                max={36}
                value={typography.fontSizePx}
                onChange={(e) => update({ fontSizePx: parseInt(e.target.value, 10) })}
                className="w-full accent-amber-600"
              />
              <span className="text-lg font-bold">A</span>
            </div>
          </div>

          {/* Line Height */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-stone-500 dark:text-stone-400 font-semibold">LINE SPACING</label>
              <span className="font-mono text-stone-700 dark:text-stone-300">{typography.lineHeight}</span>
            </div>
            <input
              type="range"
              min={1.2}
              max={2.4}
              step={0.05}
              value={typography.lineHeight}
              onChange={(e) => update({ lineHeight: parseFloat(e.target.value) })}
              className="w-full accent-amber-600"
            />
          </div>

          {/* Margins */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-stone-500 dark:text-stone-400 font-semibold">MARGINS</label>
              <span className="font-mono text-stone-700 dark:text-stone-300">{typography.marginX}px</span>
            </div>
            <input
              type="range"
              min={12}
              max={80}
              step={4}
              value={typography.marginX}
              onChange={(e) => update({ marginX: parseInt(e.target.value, 10) })}
              className="w-full accent-amber-600"
            />
          </div>

          {/* Layout Mode & Columns */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-stone-500 dark:text-stone-400 font-semibold mb-2">
                LAYOUT
              </label>
              <div className="flex rounded-xl border border-stone-200 dark:border-stone-800 p-0.5">
                <button
                  onClick={() => update({ layoutMode: 'paginated' })}
                  className={`flex-1 py-1.5 rounded-lg text-center text-xs font-medium transition ${
                    typography.layoutMode === 'paginated'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  Pages
                </button>
                <button
                  onClick={() => update({ layoutMode: 'scrolled' })}
                  className={`flex-1 py-1.5 rounded-lg text-center text-xs font-medium transition ${
                    typography.layoutMode === 'scrolled'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  Scroll
                </button>
              </div>
            </div>

            <div>
              <label className="block text-stone-500 dark:text-stone-400 font-semibold mb-2">
                COLUMNS
              </label>
              <div className="flex rounded-xl border border-stone-200 dark:border-stone-800 p-0.5">
                <button
                  onClick={() => update({ columns: 1 })}
                  className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1 text-xs font-medium transition ${
                    typography.columns === 1
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <Square className="w-3.5 h-3.5" /> 1
                </button>
                <button
                  onClick={() => update({ columns: 2 })}
                  className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1 text-xs font-medium transition ${
                    typography.columns === 2
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" /> 2
                </button>
              </div>
            </div>
          </div>

          {/* Text Alignment */}
          <div>
            <label className="block text-stone-500 dark:text-stone-400 font-semibold mb-2">
              ALIGNMENT
            </label>
            <div className="flex rounded-xl border border-stone-200 dark:border-stone-800 p-0.5">
              <button
                onClick={() => update({ textAlign: 'justify' })}
                className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1 text-xs font-medium transition ${
                  typography.textAlign === 'justify'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-stone-600 dark:text-stone-400'
                }`}
              >
                <AlignJustify className="w-3.5 h-3.5" /> Justified
              </button>
              <button
                onClick={() => update({ textAlign: 'left' })}
                className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1 text-xs font-medium transition ${
                  typography.textAlign === 'left'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-stone-600 dark:text-stone-400'
                }`}
              >
                <AlignLeft className="w-3.5 h-3.5" /> Left
              </button>
            </div>
          </div>

          {/* Publisher Style Override */}
          <div className="pt-2 border-t border-stone-200 dark:border-stone-800 flex items-center justify-between">
            <div>
              <p className="font-semibold text-stone-800 dark:text-stone-200">Force Clean Typography</p>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Override publisher colors & fonts with selected theme
              </p>
            </div>
            <input
              type="checkbox"
              checked={typography.forcePublisherOverride}
              onChange={(e) => update({ forcePublisherOverride: e.target.checked })}
              className="accent-amber-600 w-4 h-4 cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
