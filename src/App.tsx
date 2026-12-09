import './compat/browser';
import dynamic from 'next/dynamic';
import { useDeviceProfile } from './performance/use-device-profile';
import './components/reader/dogear-interior.css';
import React, { useState, useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { PreferenceRepository } from './db/repositories/PreferenceRepository';
import { db } from './db/database';
const LibraryView = dynamic(() => import('./components/library/LibraryView').then(module => module.LibraryView), { loading: () => <div role="status" className="p-6">Opening Inglenook…</div> });
import { looks, readAppearance, type Appearance } from './components/settings/appearance';
import { useImageUrl } from './components/settings/bookshelf-background';
const SettingsView = dynamic(() => import('./components/settings/SettingsView').then(module => module.SettingsView), { loading: () => <div role="status" className="p-6">Opening Inglenook…</div> });
const ProfileView = dynamic(() => import('./components/profile/ProfileView').then(module => module.ProfileView), { loading: () => <div role="status" className="p-6">Opening Inglenook…</div> });
const ReaderShell = dynamic(() => import('./components/reader/ReaderShell').then(module => module.ReaderShell), { loading: () => <div role="status" className="p-6">Opening Inglenook…</div> });
const LandingPage = dynamic(() => import('./components/landing/LandingPage').then(module => module.LandingPage), { loading: () => <div role="status" className="p-6">Opening Inglenook…</div> });
const AuthPage = dynamic(() => import('./components/auth/AuthPage').then(module => module.AuthPage), { loading: () => <div role="status" className="p-6">Opening Inglenook…</div> });
const NotFoundPage = dynamic(() => import('./components/error/NotFoundPage').then(module => module.NotFoundPage), { loading: () => <div role="status" className="p-6">Opening Inglenook…</div> });
import { getSupabaseClient } from './sync/supabase-client';
import { syncEngine } from './sync/sync-engine';
import { upgradeGuestToAuthenticatedUser } from './sync/guest-upgrade';
import type { TextAnchor } from './types/domain';
import {
  BookOpen,
  Settings,
  RefreshCw,
  User,
  Keyboard,
  LogOut,
} from 'lucide-react';

export type MainTab = 'library' | 'settings' | 'profile';
export type AppView = 'app' | 'landing' | 'auth' | '404';

export const App: React.FC = () => {
  const quality = useDeviceProfile();
  const [currentView, setCurrentView] = useState<AppView>(() => {
    if (typeof window === 'undefined') return 'landing';
    const hash = window.location.hash;
    if (/^#(?:library|settings|profile)$/.test(hash)) return 'app';
    if (/^#(?:auth|signin|signup|register)$/.test(hash)) return 'auth';
    return 'landing';
  });
  const [isSignUpMode, setIsSignUpMode] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<MainTab>('library');
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [openingBook, setOpeningBook] = useState<{ bookId: string; anchor?: TextAnchor; percent: number; error?: string } | null>(null);
  const [passage, setPassage] = useState<TextAnchor>();
  const openRequest = useRef(0);
  const [swUpdateAvailable, setSwUpdateAvailable] = useState(false);
  const [authUser, setAuthUser] = useState<any | null>(null);
  const [authInitialized, setAuthInitialized] = useState<boolean>(false);

  const accountId: string = authUser?.id || 'local';
  const background = useLiveQuery(() => db.bookshelf_backgrounds.get(accountId), [accountId]);
  const bookshelfImages = background?.userId === accountId ? background : undefined;
  const backgroundUrl = useImageUrl(bookshelfImages?.image);
  const textureUrl = useImageUrl(bookshelfImages?.texture);
  const textureFit = bookshelfImages?.textureFit ?? 'stretch';
  const [savedAppearance, setSavedAppearance] = useState<{ userId: string; value: Appearance }>();
  const appearance = savedAppearance?.userId === accountId ? savedAppearance.value : readAppearance(accountId);
  const updateAppearance = (value: Appearance) => {
    localStorage.setItem(`dogear-look:${accountId}`, JSON.stringify(value));
    setSavedAppearance({ userId: accountId, value });
  };
  const [syncedAccount, setSyncedAccount] = useState<string>();
  useEffect(() => {
    if (accountId === 'local') {
      setSyncedAccount(undefined);
      return;
    }
    let current = true;
    upgradeGuestToAuthenticatedUser(accountId).catch(() => {})
      .then(() => syncEngine.runFullSync())
      .catch(() => {})
      .finally(() => { if (current) setSyncedAccount(accountId); });
    return () => { current = false; };
  }, [accountId]);

  const preferences = useLiveQuery(() => PreferenceRepository.getPreferences(authUser?.id), [authUser?.id]);

  // Initialize sync engine & background listeners
  useEffect(() => syncEngine.init(), []);

  useEffect(() => {
    if (quality !== 'full' || currentView !== 'app' || activeBookId) return;
    const timer = setTimeout(() => { void import('./components/reader/ReaderShell'); }, 2000);
    return () => clearTimeout(timer);
  }, [quality, currentView, activeBookId]);

  // Check Supabase authentication session
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setAuthUser(null);
      setAuthInitialized(true);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user || null;
      setAuthUser(user);
      setAuthInitialized(true);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      const user = session?.user || null;
      setAuthUser(user);
      setAuthInitialized(true);
      if (!user) {
        openRequest.current++;
        setOpeningBook(null);
        // Exit reader & library when signed out
        setActiveBookId(null);
        // Initial anonymous sessions still need to honor direct links.
        if (event === 'SIGNED_OUT') {
          setCurrentView('landing');
          window.location.hash = '#landing';
        }
      }
    });

    return () => {
      authListener?.subscription.unsubscribe();
    };
  }, []);

  const swRegistration = useRef<ServiceWorkerRegistration | null>(null);
  const applyingUpdate = useRef(false);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let disposed = false;
    let cleanupWorker = () => {};
    const controllerChanged = () => {
      if (applyingUpdate.current) window.location.reload();
    };
    const watch = (registration: ServiceWorkerRegistration) => {
      const worker = registration.installing;
      if (!worker) return;
      const installed = () => {
        if (!disposed && worker.state === 'installed' && navigator.serviceWorker.controller) setSwUpdateAvailable(true);
      };
      worker.addEventListener('statechange', installed);
      cleanupWorker = () => worker.removeEventListener('statechange', installed);
    };
    let cleanupRegistration = () => {};
    navigator.serviceWorker.addEventListener('controllerchange', controllerChanged);
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(registration => {
      if (disposed) return;
      swRegistration.current = registration;
      if (registration.waiting) setSwUpdateAvailable(true);
      const update = () => { cleanupWorker(); watch(registration); };
      registration.addEventListener('updatefound', update);
      watch(registration);
      cleanupRegistration = () => registration.removeEventListener('updatefound', update);
    }).catch(error => console.warn('Offline setup unavailable:', error));
    return () => {
      disposed = true;
      cleanupWorker();
      cleanupRegistration();
      navigator.serviceWorker.removeEventListener('controllerchange', controllerChanged);
    };
  }, []);

  const applyUpdate = () => {
    if (activeBookId) return;
    const waiting = swRegistration.current?.waiting;
    if (!waiting) { void swRegistration.current?.update(); return; }
    applyingUpdate.current = true;
    waiting.postMessage({ type: 'SKIP_WAITING' });
  };

  // Ensure persistent device ID
  useEffect(() => {
    if (typeof window !== 'undefined') {
      let deviceId = localStorage.getItem('__vm_device_id');
      if (!deviceId) {
        deviceId = crypto.randomUUID();
        localStorage.setItem('__vm_device_id', deviceId);
      }
    }
  }, []);

  // Synchronize hash routing with state
  useEffect(() => {
    if (!authInitialized) return;

    const handleHashChange = () => {
      const route = new URL(window.location.href);
      if (route.searchParams.get('confirmed') === '1') {
        route.searchParams.delete('confirmed');
        route.hash = authUser ? '#library' : '#auth';
        window.history.replaceState(null, '', route);
      }
      const hash = window.location.hash.toLowerCase();
      // Root URL without hash, empty hash #, or landing aliases all default to landing page
      if (
        !hash ||
        hash === '#' ||
        hash === '#/' ||
        hash === '#landing' ||
        hash === '#welcome' ||
        hash === '#home' ||
        hash === '#desk' ||
        hash === '#principles' ||
        hash === '#bookshelf'
      ) {
        setCurrentView('landing');
      } else if (hash === '#auth' || hash === '#signin') {
        setCurrentView('auth');
        setIsSignUpMode(false);
      } else if (hash === '#signup' || hash === '#register') {
        setCurrentView('auth');
        setIsSignUpMode(true);
      } else if (hash === '#404') {
        setCurrentView('404');
      } else if (hash) {
        // Gated App Routes: Do not allow using the library without sign in!
        if (!authUser) {
          setCurrentView('auth');
          setIsSignUpMode(false);
          window.location.hash = '#auth';
          return;
        }

        setCurrentView('app');
        if (hash === '#analytics') {
          window.location.replace('#reading-activity');
          setActiveTab('profile');
        } else if (hash === '#settings') setActiveTab('settings');
        else if (hash === '#profile' || hash === '#reading-activity') setActiveTab('profile');
        else setActiveTab('library');
      }
    };

    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [authInitialized, authUser]);

  useEffect(() => {
    if (currentView !== 'landing') window.scrollTo({ top: 0, behavior: 'instant' });
  }, [currentView]);

  // Sync theme with document element
  useEffect(() => {
    const theme = preferences?.theme || 'sepia';
    document.documentElement.setAttribute('data-theme', theme);
    if (theme === 'dark' || theme === 'oled') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [preferences?.theme]);

  // Global Desktop Keyboard Shortcuts for Main Tabs
  useEffect(() => {
    if (currentView !== 'app' || activeBookId) return;

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      if ((e.target as HTMLElement)?.closest('dialog, select, [contenteditable]')) return;
      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === '1') window.location.hash = '#library';
        if (e.key === '2') window.location.hash = '#profile';
        if (e.key === '3') window.location.hash = '#settings';
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [currentView, activeBookId]);

  const navigateTo = (view: AppView, isSignUp = false) => {
    setCurrentView(view);
    setIsSignUpMode(isSignUp);
    if (view === 'landing') window.location.hash = '#landing';
    else if (view === 'auth') window.location.hash = isSignUp ? '#signup' : '#auth';
    else if (view === '404') window.location.hash = '#404';
    else window.location.hash = `#${activeTab}`;
  };

  const openBook = async (bookId: string, anchor?: TextAnchor) => {
    const request = ++openRequest.current;
    setOpeningBook(null);
    const userId = authUser?.id || 'local';
    try {
      const book = await db.books.get(bookId);
      if (request !== openRequest.current) return;
      if (!book || book.deletedAt || book.userId !== userId) throw new Error('Book unavailable.');
      if (!book.isDownloaded) {
        if (!navigator.onLine) throw new Error('Connect to the internet to download this book.');
        setOpeningBook({ bookId, anchor, percent: 0 });
        const result = await syncEngine.downloadCloudBook(bookId, (percent) => {
          if (request === openRequest.current) setOpeningBook({ bookId, anchor, percent });
        });
        if (!result.success) throw new Error(result.error || 'Download failed.');
      }
      if (request === openRequest.current) {
        setOpeningBook(null);
        setPassage(anchor);
        setActiveBookId(bookId);
      }
    } catch (error) {
      if (request === openRequest.current) {
        setOpeningBook({ bookId, anchor, percent: 0, error: error instanceof Error ? error.message : 'Could not open the book.' });
      }
    }
  };

  const handleOpenBook = (bookId: string) => void openBook(bookId);

  const handleSignOut = async () => {
    openRequest.current++;
    setOpeningBook(null);
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    // Clean local user storage so the next user starts with a completely separate library space (ADR-013)
    await db.transaction(
      'rw',
      [
        db.books,
        db.book_resources,
        db.book_search_chunks,
        db.device_reading_states,
        db.annotations,
        db.collections,
        db.book_collections,
        db.vocabulary_items,
        db.reading_sessions,
        db.sync_outbox,
      ],
      async () => {
        await db.books.clear();
        await db.book_resources.clear();
        await db.book_search_chunks.clear();
        await db.device_reading_states.clear();
        await db.annotations.clear();
        await db.collections.clear();
        await db.book_collections.clear();
        await db.vocabulary_items.clear();
        await db.reading_sessions.clear();
        await db.sync_outbox.clear();
      },
    );
    setAuthUser(null);
    setActiveBookId(null);
    setCurrentView('landing');
    window.location.hash = '#landing';
  };

  // View Routing: Landing Page
  if (currentView === 'landing') {
    return (
      <LandingPage
        isAuthenticated={!!authUser}
        onSignOut={handleSignOut}
      />
    );
  }

  // View Routing: Auth Page (Sign In / Sign Up)
  if (currentView === 'auth') {
    return (
      <AuthPage
        key={isSignUpMode ? 'signup' : 'signin'}
        initialIsSignUp={isSignUpMode}
        onSuccess={() => {
          setCurrentView('app');
          setActiveTab('library');
          window.location.hash = '#library';
        }}
        onCancel={() => navigateTo('landing')}
      />
    );
  }

  // View Routing: Custom 404 Not Found Page
  if (currentView === '404') {
    return (
      <NotFoundPage
        onReturnToLibrary={() => {
          setActiveTab('library');
          navigateTo('app');
        }}
        onGoToLanding={() => navigateTo('landing')}
      />
    );
  }

  // If a book is currently open, render the full-screen reader shell (ADR-012)
  if (activeBookId && authUser) {
    return (
      <ReaderShell
        bookId={activeBookId}
        initialAnchor={passage}
        onExit={() => setActiveBookId(null)}
      />
    );
  }

  if (!authUser) return null;

  // Main App Shell
  return (
    <div data-tab={activeTab} data-shelf={appearance.shelf} data-accent={appearance.accent} className="dogear-interior flex h-screen h-dvh w-screen overflow-hidden bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 select-none">
      {/* Desktop Left Navigation Rail (>= 768px) with Classic iBooks Wood Paneling */}
      <aside className="hidden md:flex flex-col justify-between w-56 ibooks-sidebar dogear-rail p-4 shrink-0 text-[#FAF5EB]">
        <div className="space-y-6">
          {/* Brand Header */}
          <a href="#library" className="dogear-rail-brand flex items-center gap-3">

            <div className="w-8 h-8 rounded-lg bg-linear-to-b from-amber-600 to-amber-900 border border-amber-950 flex items-center justify-center text-amber-100 shadow-sm group-hover:scale-105 transition-transform duration-200">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h2 className="ibooks-title font-serif font-bold text-base tracking-tight text-amber-100">
                Inglenook
              </h2>
            </div>
          </a>

          {/* Navigation Links */}
          <nav aria-label="Library navigation" className="space-y-1 text-sm">
            <button
              aria-current={activeTab === 'library' ? 'page' : undefined}
              onClick={() => {
                setActiveTab('library');
                window.location.hash = '#library';
              }}
              className={`w-full px-3 py-2.5 rounded-lg font-medium flex items-center gap-3 transition press-feedback ${
                activeTab === 'library'
                  ? 'bg-amber-950/80 text-amber-200 border border-amber-600/40 font-bold shadow-inner'
                  : 'text-amber-200/70 hover:bg-black/20 hover:text-amber-100'
              }`}
            >
              <BookOpen className="w-4 h-4 text-amber-400" />
              <span>Library</span>
            </button>

            <button
              aria-current={activeTab === 'profile' ? 'page' : undefined}
              onClick={() => {
                setActiveTab('profile');
                window.location.hash = '#profile';
              }}
              className={`w-full px-3 py-2.5 rounded-lg font-medium flex items-center gap-3 transition press-feedback ${
                activeTab === 'profile'
                  ? 'bg-amber-950/80 text-amber-200 border border-amber-600/40 font-bold shadow-inner'
                  : 'text-amber-200/70 hover:bg-black/20 hover:text-amber-100'
              }`}
            >
              <User className="w-4 h-4 text-amber-400" />
              <span>Profile</span>
            </button>

            <button
              aria-current={activeTab === 'settings' ? 'page' : undefined}
              onClick={() => {
                setActiveTab('settings');
                window.location.hash = '#settings';
              }}
              className={`w-full px-3 py-2.5 rounded-lg font-medium flex items-center gap-3 transition press-feedback ${
                activeTab === 'settings'
                  ? 'bg-amber-950/80 text-amber-200 border border-amber-600/40 font-bold shadow-inner'
                  : 'text-amber-200/70 hover:bg-black/20 hover:text-amber-100'
              }`}
            >
              <Settings className="w-4 h-4 text-amber-400" />
              <span>Settings</span>
            </button>
          </nav>

          {/* Quick Access to Landing & Cloud Account */}
          <div className="pt-2 border-t border-amber-950/60 space-y-1.5 text-xs">
            {authUser ? (
              <div className="p-2 bg-black/30 border border-amber-900/30 rounded-lg flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0 pr-1">
                  <div className="w-6 h-6 rounded-md bg-amber-700 text-amber-100 font-serif font-bold text-[10px] flex items-center justify-center shrink-0">
                    {authUser.email?.slice(0, 2).toUpperCase() || 'U'}
                  </div>
                  <span className="font-medium text-amber-200 truncate text-[11px]">
                    {authUser.email}
                  </span>
                </div>
                <button
                  onClick={handleSignOut}
                  className="p-1.5 text-amber-400 hover:text-red-400 hover:bg-red-950/30 rounded transition active:scale-[0.97]"
                  title="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => navigateTo('auth', false)}
                className="w-full px-3 py-2 rounded-lg text-amber-200/80 hover:bg-black/20 hover:text-amber-100 font-medium flex items-center gap-2.5 transition press-feedback"
              >
                <User className="w-4 h-4 text-amber-400" />
                <span>Sign In to Account</span>
              </button>
            )}
          </div>
        </div>

        {/* Footer info in desktop sidebar */}
        <div className="px-3 py-2 text-[10px] text-amber-400/60 border-t border-amber-950/60 flex items-center justify-between">
          <button
            onClick={() => {
              window.dispatchEvent(new KeyboardEvent('keydown', { key: '?' }));
            }}
            className="px-2 py-1 bg-black/30 hover:bg-black/50 text-amber-200 rounded border border-amber-900/40 flex items-center gap-1 transition"
            title="Keyboard Shortcuts (?)"
          >
            <Keyboard className="w-3 h-3 text-amber-400" />
            <kbd className="font-mono text-[9px] font-bold">?</kbd>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="dogear-workspace min-w-0 flex-1 h-full overflow-y-auto pb-20 md:pb-0 overscroll-y-contain">
        {openingBook && (
          <div className="sticky top-0 z-20 flex flex-wrap items-center gap-3 bg-amber-50 p-3 text-stone-900">
            {openingBook.error ? (
              <>
                <span role="alert">{openingBook.error}</span>
                <button type="button" onClick={() => openBook(openingBook.bookId, openingBook.anchor)}>Retry</button>
                <button type="button" onClick={() => setOpeningBook(null)}>Dismiss</button>
              </>
            ) : (
              <span role="status">
                {openingBook.percent < 50 ? 'Downloading EPUB…' : `Preparing EPUB… ${openingBook.percent}%`}
              </span>
            )}
          </div>
        )}
        {activeTab === 'library' && (
          <LibraryView key={accountId} onOpenBook={handleOpenBook} userId={accountId} backgroundUrl={backgroundUrl} textureUrl={textureUrl} textureFit={textureFit}
            setupReady={syncedAccount === accountId}
            onChooseLook={async (preset, keepExistingPaper) => {
              const { shelf, accent, paper } = looks[preset];
              const previous = await PreferenceRepository.getPreferences(accountId);
              if (!keepExistingPaper || !previous.updatedAt) {
                await PreferenceRepository.updateTheme(accountId, paper);
                syncEngine.scheduleDebouncedSync(300);
              }
              updateAppearance({ preset, shelf, accent });
            }} />
        )}
        {activeTab === 'settings' && (
          <SettingsView key={accountId} backgroundUrl={backgroundUrl} textureUrl={textureUrl} textureFit={textureFit} onSignOut={handleSignOut} userId={accountId} appearance={appearance} onAppearanceChange={updateAppearance} />
        )}
        {activeTab === 'profile' && (
          <ProfileView
            key={authUser?.id || 'local'}
            userId={authUser?.id || 'local'}
            email={authUser?.email}
            onSignIn={() => navigateTo('auth')}
            onOpenBook={handleOpenBook}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (< 768px) with Safe Area Support */}
      <nav aria-label="Library navigation" className="dogear-tabbar md:hidden fixed bottom-0 inset-x-0 h-[calc(3.5rem+env(safe-area-inset-bottom,0px))] ibooks-header border-t border-[#75757d] shadow-lg flex items-center justify-around z-30 pb-[env(safe-area-inset-bottom,0px)]">
        <button
          onClick={() => {
            setActiveTab('library');
            window.location.hash = '#library';
          }}
          aria-current={activeTab === 'library' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[48px] py-1 px-2 transition press-feedback cursor-pointer ${
            activeTab === 'library'
              ? 'text-[#92400e] font-bold drop-shadow-[0_1px_0_rgba(255,255,255,0.8)]'
              : 'text-[#5c5d66] hover:text-[#1a1a1f]'
          }`}
        >
          <BookOpen className="w-5 h-5" />
          <span className="text-[10px]">Library</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('profile');
            window.location.hash = '#profile';
          }}
          aria-current={activeTab === 'profile' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[48px] py-1 px-2 transition press-feedback cursor-pointer ${
            activeTab === 'profile'
              ? 'text-[#92400e] font-bold drop-shadow-[0_1px_0_rgba(255,255,255,0.8)]'
              : 'text-[#5c5d66] hover:text-[#1a1a1f]'
          }`}
        >
          <User className="w-5 h-5" />
          <span className="text-[10px]">Profile</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('settings');
            window.location.hash = '#settings';
          }}
          aria-current={activeTab === 'settings' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[48px] py-1 px-2 transition press-feedback cursor-pointer ${
            activeTab === 'settings'
              ? 'text-[#92400e] font-bold drop-shadow-[0_1px_0_rgba(255,255,255,0.8)]'
              : 'text-[#5c5d66] hover:text-[#1a1a1f]'
          }`}
        >
          <Settings className="w-5 h-5" />
          <span className="text-[10px]">Settings</span>
        </button>
      </nav>

      {/* Service Worker Update Toast */}
      {swUpdateAvailable && (
        <div className="fixed bottom-16 sm:bottom-6 right-6 z-50 p-4 bg-amber-600 text-white rounded-2xl shadow-2xl flex items-center gap-3 text-xs animate-in slide-in-from-bottom-3">
          <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
          <span>Update available — Reload to apply</span>
          <button
            onClick={applyUpdate}
            className="px-2.5 py-1 bg-white text-amber-700 font-semibold rounded-lg shadow-xs hover:bg-stone-100 transition"
          >
            Reload
          </button>
        </div>
      )}
    </div>
  );
};

export default App;
