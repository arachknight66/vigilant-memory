import { db } from '../../db/database';
import { saveVisualQuality, type VisualQuality } from '../../performance/device-profile';
import dynamic from 'next/dynamic';
import './settings.css';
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
  const [themeError, setThemeError] = React.useState(false);
  const [textureFitError, setTextureFitError] = React.useState(false);
  const currentTheme = preferences?.theme || 'sepia';

  const handleThemeChange = (theme: ThemeName) => {
    setThemeError(false);
    PreferenceRepository.updateTheme(userId, theme)
      .then(() => syncEngine.scheduleDebouncedSync(300))
      .catch(() => setThemeError(true));
  };

  const quality = devicePreference?.visualQuality ?? 'auto';
  return (
    <div className="inglenook-settings">
      <header className="inglenook-settings-head">
        <p>Make the nook yours</p>
        <h1>Settings</h1>
      </header>

      <section className="inglenook-settings-card" aria-labelledby="inglenook-settings-look">
        <h2 id="inglenook-settings-look">Appearance</h2>
        <AppearanceControls appearance={appearance ?? readAppearance(userId)}
          paper={currentTheme} backgroundUrl={backgroundUrl} onChange={onAppearanceChange ?? (() => {})} onPaper={handleThemeChange} />
        {themeError && <p role="alert">Couldn’t save your reading paper. Please try again.</p>}
        <BookshelfImageControl userId={userId} field="image" imageUrl={backgroundUrl} />
      </section>

      <section className="inglenook-settings-card" aria-labelledby="inglenook-settings-account">
        <h2 id="inglenook-settings-account">Account</h2>
        <SyncAccountPanel onSignOut={onSignOut} />
      </section>

      <details className="inglenook-settings-card inglenook-advanced">
        <summary>
          <span>
            <span className="inglenook-advanced-title">Advanced settings</span>
            <span className="inglenook-settings-hint">Performance, shelf texture, storage, backups and shortcuts</span>
          </span>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </summary>
          <div className="inglenook-settings-row">
            <div>
              <p className="inglenook-settings-label" id="visual-quality-label">Visual quality</p>
              <p className="inglenook-settings-hint">Keep every reading tool. Light visuals use simpler effects to help older phones stay responsive. Saved on this device only.</p>
            </div>
            <div className="inglenook-segmented" role="group" aria-labelledby="visual-quality-label">
              {([['auto', 'Automatic'], ['light', 'Light'], ['full', 'Full']] as const).map(([value, label]) => (
                <button key={value} type="button" aria-pressed={quality === value} onClick={() => {
                    setQualityError(false);
                    void saveVisualQuality(value as VisualQuality).catch(() => setQualityError(true));
                }}>{label}</button>
              ))}
            </div>
          </div>
          {qualityError && <p role="alert">Couldn’t save visual quality. Please try again.</p>}
          <div className="inglenook-settings-row inglenook-settings-stack">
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
          </div>
          <div className="inglenook-settings-row inglenook-settings-stack"><StorageQuotaPanel userId={userId} /></div>
          <div className="inglenook-settings-row inglenook-settings-stack"><BackupRestorePanel userId={userId} /></div>
          <div className="inglenook-settings-row">
            <div>
              <p className="inglenook-settings-label">Keyboard shortcuts</p>
              <p className="inglenook-settings-hint">Press ? anywhere to see them.</p>
            </div>
            <button type="button" className="inglenook-settings-button" onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: '?' }))}>Show shortcuts</button>
          </div>
      </details>
    </div>
  );
};
