import { READING_SOUNDS_AVAILABLE, readingSoundsEnabled, setReadingSoundsEnabled } from '../../audio/reader-sounds';
import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ThemeName } from '../../types/domain';
import { PreferenceRepository } from '../../db/repositories/PreferenceRepository';
import { SyncAccountPanel } from './SyncAccountPanel';
import { StorageQuotaPanel } from './StorageQuotaPanel';
import { BackupRestorePanel } from './BackupRestorePanel';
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
          Make Dogear feel right for you and manage your library.
        </p>
      </div>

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
