import { readingSoundsEnabled, setReadingSoundsEnabled } from '../../audio/reader-sounds';
import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ThemeName } from '../../types/domain';
import { PreferenceRepository } from '../../db/repositories/PreferenceRepository';
import { SyncAccountPanel } from './SyncAccountPanel';
import { StorageQuotaPanel } from './StorageQuotaPanel';
import { BackupRestorePanel } from './BackupRestorePanel';
import { Sun, Moon, Coffee, BookOpen } from 'lucide-react';

interface SettingsViewProps {
  onSignOut?: () => void;
  userId?: string;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ onSignOut, userId = 'local' }) => {
  const preferences = useLiveQuery(() => PreferenceRepository.getPreferences(userId), [userId]);
  const [soundsEnabled, setSoundsEnabled] = React.useState(readingSoundsEnabled);
  const currentTheme = preferences?.theme || 'sepia';

  const handleThemeChange = (theme: ThemeName) => {
    PreferenceRepository.updateTheme(userId, theme).catch(console.error);
    document.documentElement.setAttribute('data-theme', theme);
  };

  return (
    <div className="min-h-full pb-20 sm:pb-8 max-w-4xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 dark:text-stone-100 tracking-tight">
          Settings
        </h1>
        <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
          Appearance, synchronization, storage, and data backup
        </p>
      </div>

      {/* Theme Settings Card */}
      <div className="bg-stone-100/50 dark:bg-stone-800/40 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-5 sm:p-6 space-y-4 text-xs text-stone-800 dark:text-stone-200">
        <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">
          Default Appearance
        </h3>
        <p className="text-[11px] text-stone-500">
          Select your preferred application and reading theme. Theme changes apply instantly across the reader and app shell.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <button
            onClick={() => handleThemeChange('light')}
            className={`p-3.5 rounded-2xl border flex flex-col items-center gap-2 transition bg-[#FAF8F5] text-[#1C1B18] ${
              currentTheme === 'light'
                ? 'border-amber-600 ring-2 ring-amber-600 shadow-sm'
                : 'border-stone-300 dark:border-stone-700'
            }`}
          >
            <Sun className="w-5 h-5 text-amber-600" />
            <span className="font-semibold text-xs">Light (Paper)</span>
          </button>

          <button
            onClick={() => handleThemeChange('sepia')}
            className={`p-3.5 rounded-2xl border flex flex-col items-center gap-2 transition bg-[#F4ECD8] text-[#2C221E] ${
              currentTheme === 'sepia'
                ? 'border-amber-800 ring-2 ring-amber-800 shadow-sm'
                : 'border-stone-300 dark:border-stone-700'
            }`}
          >
            <Coffee className="w-5 h-5 text-amber-800" />
            <span className="font-semibold text-xs">Sepia (Warm)</span>
          </button>

          <button
            onClick={() => handleThemeChange('dark')}
            className={`p-3.5 rounded-2xl border flex flex-col items-center gap-2 transition bg-[#16181D] text-[#E4E2DD] ${
              currentTheme === 'dark'
                ? 'border-amber-500 ring-2 ring-amber-500 shadow-sm'
                : 'border-stone-700'
            }`}
          >
            <Moon className="w-5 h-5 text-amber-400" />
            <span className="font-semibold text-xs">Dark (Slate)</span>
          </button>

          <button
            onClick={() => handleThemeChange('oled')}
            className={`p-3.5 rounded-2xl border flex flex-col items-center gap-2 transition bg-black text-[#D8D6D0] ${
              currentTheme === 'oled'
                ? 'border-amber-500 ring-2 ring-amber-500 shadow-sm'
                : 'border-stone-800'
            }`}
          >
            <BookOpen className="w-5 h-5 text-amber-400" />
            <span className="font-semibold text-xs">OLED Black</span>
          </button>
        </div>
      </div>

      <section className="dogear-sound-setting" aria-labelledby="dogear-sound-label">
        <div>
          <h2 id="dogear-sound-label">Reading sounds</h2>
          <p>Soft paper sounds for page turns and bookmarks on this device.</p>
        </div>
        <button type="button" className="dogear-sound-switch" role="switch"
          aria-labelledby="dogear-sound-label" aria-checked={soundsEnabled}
          onClick={() => setSoundsEnabled(setReadingSoundsEnabled(!soundsEnabled))}
        ><span aria-hidden="true" /></button>
      </section>

      {/* Sync Account Panel */}
      <SyncAccountPanel onSignOut={onSignOut} />

      {/* Storage Quota Panel */}
      <StorageQuotaPanel userId={userId} />

      {/* Backup & Restore Panel */}
      <BackupRestorePanel />

      {/* About & Specs */}
      <div className="p-4 bg-stone-100/40 dark:bg-stone-900/40 border border-stone-200/60 dark:border-stone-800/60 rounded-2xl text-[11px] text-stone-500 dark:text-stone-400 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span>Dogear v0.1.0 • Offline-First Personal EPUB Reader</span>
        <span>Zero tracking • 100% Client-Side Engine</span>
      </div>
    </div>
  );
};
