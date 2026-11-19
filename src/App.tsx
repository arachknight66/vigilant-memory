import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { PreferenceRepository } from './db/repositories/PreferenceRepository';
import { LibraryView } from './components/library/LibraryView';
import { VocabularyView } from './components/vocabulary/VocabularyView';
import { AnalyticsView } from './components/analytics/AnalyticsView';
import { SettingsView } from './components/settings/SettingsView';
import { ProfileView } from './components/profile/ProfileView';
import { ReaderShell } from './components/reader/ReaderShell';
import { LandingPage } from './components/landing/LandingPage';
import { AuthPage } from './components/auth/AuthPage';
import { NotFoundPage } from './components/error/NotFoundPage';
import type { TextAnchor } from './types/domain';
import {
  BookOpen,
  BookmarkPlus,
  Flame,
  Settings,
  Sparkles,
  RefreshCw,
  Compass,
  User,
  Keyboard,
} from 'lucide-react';

export type MainTab = 'library' | 'vocabulary' | 'analytics' | 'settings' | 'profile';
export type AppView = 'app' | 'landing' | 'auth' | '404';

export const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<AppView>('landing');
  const [isSignUpMode, setIsSignUpMode] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<MainTab>('library');
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [swUpdateAvailable, setSwUpdateAvailable] = useState(false);

  const preferences = useLiveQuery(() => PreferenceRepository.getPreferences(), []);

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
    const handleHashChange = () => {
      const hash = window.location.hash.toLowerCase();
      // Root URL without hash, empty hash #, or landing aliases all default to landing page
      if (!hash || hash === '#' || hash === '#/' || hash === '#landing' || hash === '#welcome' || hash === '#home') {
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
        // If a hash exists that isn't one of the special ones, assume it's app content
        setCurrentView('app');
        if (hash === '#vocabulary') setActiveTab('vocabulary');
        else if (hash === '#analytics') setActiveTab('analytics');
        else if (hash === '#settings') setActiveTab('settings');
        else if (hash === '#profile') setActiveTab('profile');
        else setActiveTab('library');
      }
    };

    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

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

  // Listen for Service Worker updates
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        setSwUpdateAvailable(true);
      });
    }
  }, []);

  // Global Desktop Keyboard Shortcuts for Main Tabs
  useEffect(() => {
    if (currentView !== 'app' || activeBookId) return;

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      // Check numbers 1-5 for quick tab switching
      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === '1') {
          setActiveTab('library');
          window.location.hash = '#library';
        } else if (e.key === '2') {
          setActiveTab('vocabulary');
          window.location.hash = '#vocabulary';
        } else if (e.key === '3') {
          setActiveTab('analytics');
          window.location.hash = '#analytics';
        } else if (e.key === '4') {
          setActiveTab('settings');
          window.location.hash = '#settings';
        } else if (e.key === '5') {
          setActiveTab('profile');
          window.location.hash = '#profile';
        }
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

  const handleOpenBook = (bookId: string) => {
    setActiveBookId(bookId);
  };

  const handleJumpToPassage = (bookId: string, _anchor: TextAnchor) => {
    setActiveBookId(bookId);
  };

  // View Routing: Landing Page
  if (currentView === 'landing') {
    return (
      <LandingPage
        onEnterApp={() => navigateTo('app')}
        onOpenAuth={(isUp) => navigateTo('auth', isUp)}
      />
    );
  }

  // View Routing: Auth Page (Sign In / Sign Up)
  if (currentView === 'auth') {
    return (
      <AuthPage
        initialIsSignUp={isSignUpMode}
        onSuccess={() => navigateTo('app')}
        onCancel={() => navigateTo('app')}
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
  if (activeBookId) {
    return (
      <ReaderShell
        bookId={activeBookId}
        onExit={() => setActiveBookId(null)}
      />
    );
  }

  // Main App Shell (Bookshelf, Vocabulary, Analytics, Settings)
  return (
    <div className="flex h-screen h-dvh w-screen overflow-hidden bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 select-none">
      {/* Desktop Left Navigation Rail (>= 768px) */}
      <aside className="hidden md:flex flex-col justify-between w-60 border-r border-stone-200 dark:border-stone-800 bg-stone-100/40 dark:bg-stone-900/40 p-4 shrink-0">
        <div className="space-y-6">
          {/* Brand Header */}
          <div
            onClick={() => navigateTo('landing')}
            className="flex items-center gap-2.5 px-2 py-1 cursor-pointer group"
            title="View Product Tour / Landing"
          >
            <div className="w-8 h-8 rounded-xl bg-amber-600 flex items-center justify-center text-white shadow-xs group-hover:scale-105 transition-transform duration-200">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif font-bold text-sm tracking-tight text-stone-900 dark:text-stone-100">
                Vigilant Memory
              </h2>
              <p className="text-[10px] text-stone-400">Offline EPUB Instrument</p>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1 text-xs">
            <button
              onClick={() => {
                setActiveTab('library');
                window.location.hash = '#library';
              }}
              className={`w-full px-3 py-2.5 rounded-xl font-medium flex items-center gap-3 transition press-feedback ${
                activeTab === 'library'
                  ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 font-semibold shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/50 dark:hover:bg-stone-800/50 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Library</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('vocabulary');
                window.location.hash = '#vocabulary';
              }}
              className={`w-full px-3 py-2.5 rounded-xl font-medium flex items-center gap-3 transition press-feedback ${
                activeTab === 'vocabulary'
                  ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 font-semibold shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/50 dark:hover:bg-stone-800/50 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <BookmarkPlus className="w-4 h-4" />
              <span>Vocabulary Deck</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('analytics');
                window.location.hash = '#analytics';
              }}
              className={`w-full px-3 py-2.5 rounded-xl font-medium flex items-center gap-3 transition press-feedback ${
                activeTab === 'analytics'
                  ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 font-semibold shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/50 dark:hover:bg-stone-800/50 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <Flame className="w-4 h-4" />
              <span>Analytics</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('settings');
                window.location.hash = '#settings';
              }}
              className={`w-full px-3 py-2.5 rounded-xl font-medium flex items-center gap-3 transition press-feedback ${
                activeTab === 'settings'
                  ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 font-semibold shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/50 dark:hover:bg-stone-800/50 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <Settings className="w-4 h-4" />
              <span>Settings</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('profile');
                window.location.hash = '#profile';
              }}
              className={`w-full px-3 py-2.5 rounded-xl font-medium flex items-center gap-3 transition press-feedback ${
                activeTab === 'profile'
                  ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 font-semibold shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/50 dark:hover:bg-stone-800/50 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <User className="w-4 h-4" />
              <span>Reader Profile</span>
            </button>
          </nav>

          {/* Quick Access to Landing & Cloud Account */}
          <div className="pt-2 border-t border-stone-200 dark:border-stone-800/80 space-y-1 text-xs">
            <button
              onClick={() => navigateTo('landing')}
              className="w-full px-3 py-2 rounded-xl text-stone-600 dark:text-stone-400 hover:bg-stone-200/50 dark:hover:bg-stone-800/50 hover:text-stone-900 dark:hover:text-stone-100 font-medium flex items-center gap-2.5 transition press-feedback"
            >
              <Compass className="w-4 h-4 text-amber-600" />
              <span>Product Tour</span>
            </button>

            <button
              onClick={() => navigateTo('auth', false)}
              className="w-full px-3 py-2 rounded-xl text-stone-600 dark:text-stone-400 hover:bg-stone-200/50 dark:hover:bg-stone-800/50 hover:text-stone-900 dark:hover:text-stone-100 font-medium flex items-center gap-2.5 transition press-feedback"
            >
              <User className="w-4 h-4 text-amber-600" />
              <span>Cloud Sync Account</span>
            </button>
          </div>
        </div>

        {/* Footer info in desktop sidebar */}
        <div className="px-3 py-2 text-[10px] text-stone-400 border-t border-stone-200 dark:border-stone-800/80 flex items-center justify-between">
          <div>
            <p>Personal &amp; Offline First</p>
            <p className="font-mono mt-0.5">v0.1.0</p>
          </div>
          <button
            onClick={() => {
              window.dispatchEvent(new KeyboardEvent('keydown', { key: '?' }));
            }}
            className="px-2 py-1 bg-stone-200/60 dark:bg-stone-800/60 hover:bg-stone-300 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 rounded-lg flex items-center gap-1 transition"
            title="Keyboard Shortcuts (?)"
          >
            <Keyboard className="w-3 h-3 text-amber-600 dark:text-amber-400" />
            <kbd className="font-mono text-[9px] font-bold">?</kbd>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 h-full overflow-y-auto pb-20 md:pb-0 overscroll-y-contain">
        {activeTab === 'library' && <LibraryView onOpenBook={handleOpenBook} />}
        {activeTab === 'vocabulary' && (
          <VocabularyView onJumpToBookAnchor={handleJumpToPassage} />
        )}
        {activeTab === 'analytics' && <AnalyticsView />}
        {activeTab === 'settings' && <SettingsView />}
        {activeTab === 'profile' && (
          <ProfileView
            onNavigateToAuth={(isUp) => navigateTo('auth', isUp)}
            onNavigateToSettings={() => {
              setActiveTab('settings');
              window.location.hash = '#settings';
            }}
            onNavigateToLibrary={() => {
              setActiveTab('library');
              window.location.hash = '#library';
            }}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (< 768px) with Safe Area Support */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 h-[calc(3.5rem+env(safe-area-inset-bottom,0px))] bg-stone-50/95 dark:bg-stone-900/95 backdrop-blur-md border-t border-stone-200 dark:border-stone-800 flex items-center justify-around z-30 pb-[env(safe-area-inset-bottom,0px)]">
        <button
          onClick={() => {
            setActiveTab('library');
            window.location.hash = '#library';
          }}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[48px] py-1 px-2 transition press-feedback ${
            activeTab === 'library'
              ? 'text-amber-600 dark:text-amber-400 font-semibold'
              : 'text-stone-500 dark:text-stone-400'
          }`}
        >
          <BookOpen className="w-5 h-5" />
          <span className="text-[10px]">Library</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('vocabulary');
            window.location.hash = '#vocabulary';
          }}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[48px] py-1 px-2 transition press-feedback ${
            activeTab === 'vocabulary'
              ? 'text-amber-600 dark:text-amber-400 font-semibold'
              : 'text-stone-500 dark:text-stone-400'
          }`}
        >
          <BookmarkPlus className="w-5 h-5" />
          <span className="text-[10px]">Vocab</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('analytics');
            window.location.hash = '#analytics';
          }}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[48px] py-1 px-2 transition press-feedback ${
            activeTab === 'analytics'
              ? 'text-amber-600 dark:text-amber-400 font-semibold'
              : 'text-stone-500 dark:text-stone-400'
          }`}
        >
          <Flame className="w-5 h-5" />
          <span className="text-[10px]">Stats</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('settings');
            window.location.hash = '#settings';
          }}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[48px] py-1 px-2 transition press-feedback ${
            activeTab === 'settings'
              ? 'text-amber-600 dark:text-amber-400 font-semibold'
              : 'text-stone-500 dark:text-stone-400'
          }`}
        >
          <Settings className="w-5 h-5" />
          <span className="text-[10px]">Settings</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('profile');
            window.location.hash = '#profile';
          }}
          className={`flex flex-col items-center justify-center min-h-[44px] min-w-[48px] py-1 px-2 transition press-feedback ${
            activeTab === 'profile'
              ? 'text-amber-600 dark:text-amber-400 font-semibold'
              : 'text-stone-500 dark:text-stone-400'
          }`}
        >
          <User className="w-5 h-5" />
          <span className="text-[10px]">Profile</span>
        </button>
      </nav>

      {/* Service Worker Update Toast */}
      {swUpdateAvailable && (
        <div className="fixed bottom-16 sm:bottom-6 right-6 z-50 p-4 bg-amber-600 text-white rounded-2xl shadow-2xl flex items-center gap-3 text-xs animate-in slide-in-from-bottom-3">
          <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
          <span>New version available!</span>
          <button
            onClick={() => window.location.reload()}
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
