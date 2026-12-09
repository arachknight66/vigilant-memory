import { db } from '../../db/database';
import { saveVisualQuality, type VisualQuality } from '../../performance/device-profile';
import dynamic from 'next/dynamic';
import { READING_SOUNDS_AVAILABLE, readingSoundsEnabled, setReadingSoundsEnabled } from '../../audio/reader-sounds';
import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ThemeName } from '../../types/domain';
import { PreferenceRepository } from '../../db/repositories/PreferenceRepository';
import { SyncAccountPanel } from './SyncAccountPanel';
import { StorageQuotaPanel } from './StorageQuotaPanel';
const BackupRestorePanel = dynamic(() => import('./BackupRestorePanel').then(module => module.BackupRestorePanel), {
  loading: () => <section><h3>Library backups</h3><p role="status">Loading backups…</p></section>,
});
import { syncEngine } from '../../sync/sync-engine';
import type { ShelfTextureFit } from '../../db/database';
import { shelfTextureStyle, updateBookshelfImages } from './bookshelf-background';
import { BookshelfImageControl } from './BookshelfImageControl';
import { AppearanceControls } from './AppearanceControls';
import { readAppearance, type Appearance } from './appearance';

interface SettingsViewProps {
  backgroundUrl?: string;
  textureUrl?: string;
  textureFit?: ShelfTextureFit;
  onSignOut?: () => void;
  userId?: string;
  appearance?: Appearance;
  onAppearanceChange?: (appearance: Appearance) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ onSignOut, backgroundUrl, textureUrl, textureFit = 'stretch', userId = 'local', appearance, onAppearanceChange }) => {
  const preferences = useLiveQuery(() => PreferenceRepository.getPreferences(userId), [userId]);
  const devicePreference = useLiveQuery(() => db.device_preferences.get('this-device'));
  const [qualityError, setQualityError] = React.useState(false);
  const [soundsEnabled, setSoundsEnabled] = React.useState(readingSoundsEnabled);
  const [themeError, setThemeError] = React.useState(false);
  const [textureFitError, setTextureFitError] = React.useState(false);
  const currentTheme = preferences?.theme || 'sepia';

  const handleThemeChange = (theme: ThemeName) => {
    setThemeError(false);
    PreferenceRepository.updateTheme(userId, theme)
      .then(() => syncEngine.scheduleDebouncedSync(300))
      .catch(() => setThemeError(true));
  };

  return (
    <div className="min-h-full pb-20 sm:pb-8 max-w-4xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 dark:text-stone-100 tracking-tight">
          Settings
        </h1>
        <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
          Make Inglenook feel right for you and manage your library.
        </p>
      </div>

      <section className="rounded-2xl border border-stone-300 dark:border-stone-700 p-5 space-y-2">
        <label htmlFor="visual-quality" className="block font-semibold">Visual quality</label>
        <p className="text-sm text-stone-600 dark:text-stone-300">Keep every reading tool. Light visuals use simpler effects to help older phones stay responsive.</p>
        <select id="visual-quality" value={devicePreference?.visualQuality ?? 'auto'}
          className="min-h-11 rounded-lg border border-stone-400 bg-transparent px-3"
          onChange={(event) => {
            setQualityError(false);
            void saveVisualQuality(event.target.value as VisualQuality).catch(() => setQualityError(true));
          }}>
          <option value="auto">Automatic</option>
          <option value="full">Full</option>
          <option value="light">Light</option>
        </select>
        <p className="text-xs">Saved on this device only.</p>
        {qualityError && <p role="alert">Couldn’t save visual quality. Please try again.</p>}
      </section>

      <AppearanceControls appearance={appearance ?? readAppearance(userId)}
        paper={currentTheme} backgroundUrl={backgroundUrl} onChange={onAppearanceChange ?? (() => {})} onPaper={handleThemeChange} />
      {themeError && <p role="alert">Couldn’t save your reading paper. Please try again.</p>}

      <BookshelfImageControl userId={userId} field="texture" imageUrl={textureUrl}>
        {textureUrl && <>
          <div className="dogear-texture-preview" aria-hidden="true" style={shelfTextureStyle(textureUrl, textureFit)} />
          <label className="dogear-texture-fit">Fit slab image
            <select value={textureFit} onChange={(event) => {
              setTextureFitError(false);
              void updateBookshelfImages(userId, { textureFit: event.target.value as ShelfTextureFit })
                .catch(() => setTextureFitError(true));
            }}>
              <option value="stretch">Stretch to fit</option>
              <option value="cover">Crop to fill</option>
              <option value="tile">Repeat across shelf</option>
            </select>
          </label>
          {textureFitError && <p role="alert">Couldn’t save how the slab image fits.</p>}
        </>}
      </BookshelfImageControl>
      <BookshelfImageControl userId={userId} field="image" imageUrl={backgroundUrl} />

      {READING_SOUNDS_AVAILABLE && (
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
      )}

      {/* Sync Account Panel */}
      <SyncAccountPanel onSignOut={onSignOut} />

      {/* Storage Quota Panel */}
      <StorageQuotaPanel userId={userId} />

      {/* Backup & Restore Panel */}
      <BackupRestorePanel userId={userId} />

    </div>
  );
};
