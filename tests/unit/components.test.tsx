import { describe, it, expect, beforeEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import { db } from '../../src/db/database';
import { LibraryView } from '../../src/components/library/LibraryView';
import { VocabularyView } from '../../src/components/vocabulary/VocabularyView';
import { AnalyticsView } from '../../src/components/analytics/AnalyticsView';
import { SettingsView } from '../../src/components/settings/SettingsView';
import { LandingPage } from '../../src/components/landing/LandingPage';
import { AuthPage } from '../../src/components/auth/AuthPage';
import { NotFoundPage } from '../../src/components/error/NotFoundPage';
import { ErrorBoundaryPage } from '../../src/components/error/ErrorBoundaryPage';

describe('React View Component Smoke Tests', () => {
  beforeEach(async () => {
    await db.books.clear();
    await db.annotations.clear();
    await db.vocabulary_items.clear();
    await db.reading_sessions.clear();
    await db.user_preferences.clear();
  });

  it('renders LibraryView with empty state', () => {
    const html = renderToString(<LibraryView onOpenBook={() => {}} />);
    expect(html).toContain('Library');
    expect(html).toContain('Your library is empty');
  });

  it('renders VocabularyView with empty deck', () => {
    const html = renderToString(<VocabularyView />);
    expect(html).toContain('Vocabulary Deck');
    expect(html).toContain('Your vocabulary deck is empty');
  });

  it('renders AnalyticsView with initial zero stats', () => {
    const html = renderToString(<AnalyticsView />);
    expect(html).toContain('Reading Analytics');
    expect(html).toContain('14-Day Reading Activity');
  });

  it('renders SettingsView with appearance, sync, storage, and backup panels', () => {
    const html = renderToString(<SettingsView />);
    expect(html).toContain('Settings');
    expect(html).toContain('Default Appearance');
    expect(html).toContain('Cloud Sync &amp; Account');
    expect(html).toContain('Storage &amp; Offline Cache');
    expect(html).toContain('Data Backup &amp; Portability');
  });

  it('renders LandingPage with reading desk, authentic tenets, and bookshelf preview', () => {
    const html = renderToString(
      <LandingPage onEnterApp={() => {}} onOpenAuth={() => {}} />
    );
    expect(html).toContain('Vigilant Memory');
    expect(html).toContain('The tactile dignity of physical books');
    expect(html).toContain('Dual-Anchor Highlighting');
    expect(html).toContain('Whispersync Protocol');
    expect(html).toContain('The Bookshelf');
  });

  it('renders AuthPage with Sign In and Create Account options', () => {
    const html = renderToString(
      <AuthPage onSuccess={() => {}} onCancel={() => {}} />
    );
    expect(html).toContain('Sign In to Vigilant Memory');
    expect(html).toContain('Email Address');
    expect(html).toContain('Password');
    expect(html).toContain('Continue as Offline Guest');
  });

  it('renders NotFoundPage with 404 message and wayfinding buttons', () => {
    const html = renderToString(
      <NotFoundPage onReturnToLibrary={() => {}} onGoToLanding={() => {}} />
    );
    expect(html).toContain('Book Lost in the Stacks');
    expect(html).toContain('404');
    expect(html).toContain('Return to Wooden Bookshelf');
  });

  it('renders ErrorBoundaryPage with recovery actions and diagnostic details', () => {
    const sampleError = new Error('Test spine decompression fault');
    const html = renderToString(<ErrorBoundaryPage error={sampleError} />);
    expect(html).toContain('Spine Misalignment Detected');
    expect(html).toContain('System Recovery · Data Protected');
    expect(html).toContain('Reload Reader');
    expect(html).toContain('Export Emergency Backup');
  });
});
