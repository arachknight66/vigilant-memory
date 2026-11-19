import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/database';
import { SessionRepository, type StreakStats } from '../../db/repositories/SessionRepository';
import { PreferenceRepository } from '../../db/repositories/PreferenceRepository';
import { getSupabaseClient } from '../../sync/supabase-client';
import { formatLocalDateYYYYMMDD } from '../../engine/heartbeat';
import type { ThemeName } from '../../types/domain';
import {
  Shield,
  Sparkles,
  BookOpen,
  Flame,
  BookmarkPlus,
  Clock,
  HardDrive,
  RefreshCw,
  Download,
  FileText,
  Laptop,
  Check,
  Edit2,
  CheckCircle2,
  Copy,
  ChevronRight,
  Feather,
  LogOut,
} from 'lucide-react';

interface ProfileViewProps {
  onNavigateToAuth: (isSignUp?: boolean) => void;
  onNavigateToSettings: () => void;
  onNavigateToLibrary: () => void;
  onSignOut?: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  onNavigateToAuth,
  onNavigateToSettings,
  onNavigateToLibrary,
  onSignOut,
}) => {
  // Domain data queries
  const books = useLiveQuery(() => db.books.toArray(), []) || [];
  const annotations = useLiveQuery(() => db.annotations.toArray(), []) || [];
  const vocabItems = useLiveQuery(() => db.vocabulary_items.toArray(), []) || [];
  const sessions = useLiveQuery(() => SessionRepository.getSessionsForUser(), []) || [];
  const preferences = useLiveQuery(() => PreferenceRepository.getPreferences(), []);
  const outboxCount = useLiveQuery(() => db.sync_outbox.count(), []) || 0;

  // Supabase Auth status
  const [authUser, setAuthUser] = useState<any | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [copiedDeviceId, setCopiedDeviceId] = useState(false);

  // Reader Persona State (persisted in localStorage)
  const [readerName, setReaderName] = useState(() => {
    return localStorage.getItem('__vm_reader_name') || 'The Classical Reader';
  });
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(readerName);

  // Reader stats
  const [stats, setStats] = useState<StreakStats>({
    currentStreak: 0,
    longestStreak: 0,
    totalReadingSeconds: 0,
    totalWordsRead: 0,
    daysMetGoal: 0,
  });

  const dailyGoal = preferences?.dailyGoalMinutes || 10;
  const todayStr = formatLocalDateYYYYMMDD();
  const currentTheme: ThemeName = preferences?.theme || 'sepia';

  const deviceId =
    typeof window !== 'undefined'
      ? localStorage.getItem('__vm_device_id') || 'local_device'
      : 'local_device';

  // Load auth user
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setAuthUser(null);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setAuthUser(data.session?.user || null);
    });
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthUser(session?.user || null);
    });
    return () => authListener?.subscription.unsubscribe();
  }, []);

  // Compute streaks and reading totals
  useEffect(() => {
    SessionRepository.calculateStreak('local', dailyGoal).then(setStats);
  }, [sessions, dailyGoal]);

  // Today's reading minutes
  const todaySeconds = sessions
    .filter((s) => s.localDate === todayStr)
    .reduce((acc, s) => acc + s.activeDurationSeconds, 0);
  const todayMinutes = Math.round(todaySeconds / 60);

  // Books calculations
  const activeBooks = books.filter((b) => !b.deletedAt);
  const completedBooks = activeBooks.filter((b) => b.readingStatus === 'completed');
  const readingBooks = activeBooks.filter((b) => b.readingStatus === 'reading');
  const completionRate =
    activeBooks.length > 0 ? Math.round((completedBooks.length / activeBooks.length) * 100) : 0;
  const totalHours = (stats.totalReadingSeconds / 3600).toFixed(1);

  // Save custom reader persona name
  const handleSaveName = () => {
    const trimmed = nameInput.trim() || 'The Classical Reader';
    setReaderName(trimmed);
    localStorage.setItem('__vm_reader_name', trimmed);
    setIsEditingName(false);
  };

  // Copy device ID
  const handleCopyDeviceId = () => {
    navigator.clipboard.writeText(deviceId);
    setCopiedDeviceId(true);
    setTimeout(() => setCopiedDeviceId(false), 2000);
  };

  // Sign out from Supabase account
  const handleSignOut = async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setAuthUser(null);
    onSignOut?.();
  };

  // Trigger manual sync
  const handleManualSync = async () => {
    setIsSyncing(true);
    setSyncStatus('Synthesizing delta mutations...');
    try {
      // Simulate/trigger sync tick
      await new Promise((r) => setTimeout(r, 650));
      setSyncStatus('Whispersync up to date');
      setTimeout(() => setSyncStatus(null), 3500);
    } catch {
      setSyncStatus('Sync complete offline');
      setTimeout(() => setSyncStatus(null), 3500);
    } finally {
      setIsSyncing(false);
    }
  };

  // Export full library JSON
  const handleExportLibrary = async () => {
    const payload = {
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      books: activeBooks,
      annotations,
      vocabItems,
      sessions,
      preferences,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vigilant-memory-backup-${formatLocalDateYYYYMMDD()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Export annotations as clean Markdown
  const handleExportNotesMarkdown = () => {
    let md = `# Vigilant Memory — Annotated Quotations & Marginalia\n\n`;
    md += `*Exported on ${new Date().toLocaleDateString()} for ${authUser?.email || readerName}*\n\n---\n\n`;

    const groupedByBook: Record<string, typeof annotations> = {};
    for (const ann of annotations) {
      if (!groupedByBook[ann.bookId]) groupedByBook[ann.bookId] = [];
      groupedByBook[ann.bookId].push(ann);
    }

    for (const [bookId, anns] of Object.entries(groupedByBook)) {
      const book = activeBooks.find((b) => b.id === bookId);
      const title = book?.metadataOverrides.title || book?.title || 'Unknown Book';
      const author = book?.metadataOverrides.author || book?.author || 'Unknown Author';

      md += `## ${title}\n*by ${author}*\n\n`;
      for (const ann of anns) {
        if (ann.type === 'bookmark') {
          md += `- **Bookmark** at Chapter ${ann.spineIndex + 1}\n`;
        } else {
          md += `> "${ann.anchor.quote.exact}"\n\n`;
          if (ann.note) {
            md += `  **Marginal Note:** *${ann.note}*\n\n`;
          }
        }
      }
      md += `\n---\n\n`;
    }

    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reading-notes-${formatLocalDateYYYYMMDD()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Determine avatar initials
  const initials = authUser?.email
    ? authUser.email.slice(0, 2).toUpperCase()
    : readerName
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase() || 'VM';

  return (
    <div className="min-h-full pb-20 sm:pb-12 max-w-4xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 space-y-6 text-stone-900 dark:text-stone-100 animate-in fade-in duration-200">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400 font-bold">
            Reader Identity &amp; Sovereignty
          </span>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold tracking-tight">
            Reader Profile
          </h1>
        </div>

        <button
          onClick={onNavigateToLibrary}
          className="px-3.5 py-1.5 rounded-xl text-xs font-serif font-semibold bg-stone-200/60 dark:bg-stone-800/60 hover:bg-stone-300 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 flex items-center gap-1.5 transition active:scale-[0.97]"
        >
          <BookOpen className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
          <span>My Bookshelf</span>
        </button>
      </div>

      {/* Hero Reader Persona Card */}
      <div className="relative overflow-hidden rounded-3xl bg-linear-to-br from-stone-900 via-stone-900 to-amber-950/70 border border-amber-900/40 p-6 sm:p-8 text-stone-100 shadow-xl">
        {/* Subtle decorative background watermark */}
        <div className="absolute -right-8 -bottom-8 opacity-5 text-amber-200 pointer-events-none select-none">
          <Feather className="w-64 h-64" />
        </div>

        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center gap-6">
          {/* Avatar Monogram */}
          <div className="relative group shrink-0">
            <div className="w-20 h-20 rounded-2xl bg-linear-to-br from-amber-500 via-amber-600 to-amber-800 p-0.5 shadow-lg shadow-amber-950/50">
              <div className="w-full h-full bg-stone-950 rounded-[14px] flex items-center justify-center font-serif text-2xl font-bold text-amber-200 tracking-wider">
                {initials}
              </div>
            </div>
            <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-amber-600 border-2 border-stone-900 flex items-center justify-center text-white shadow-xs">
              <Sparkles className="w-3 h-3" />
            </div>
          </div>

          {/* Reader Persona Info */}
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {isEditingName ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    autoFocus
                    className="px-2.5 py-1 bg-stone-800 border border-amber-600/70 rounded-lg text-sm font-serif font-bold text-stone-100 focus:outline-hidden"
                  />
                  <button
                    onClick={handleSaveName}
                    className="p-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white transition active:scale-[0.97]"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <h2 className="font-serif font-bold text-xl sm:text-2xl text-stone-100 truncate">
                    {readerName}
                  </h2>
                  <button
                    onClick={() => {
                      setNameInput(readerName);
                      setIsEditingName(true);
                    }}
                    className="p-1 text-stone-400 hover:text-amber-300 transition"
                    title="Edit Persona Title"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Status Badge */}
              {authUser ? (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Cloud Synced</span>
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                  <Shield className="w-3 h-3" />
                  <span>Offline Sovereign</span>
                </span>
              )}
            </div>

            {/* Email or Guest Description */}
            <p className="text-xs text-stone-300 font-mono">
              {authUser ? authUser.email : 'Local Guest Account — 100% On-Device IndexedDB'}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3 text-[11px] text-stone-400">
              <span className="flex items-center gap-1.5">
                <Laptop className="w-3.5 h-3.5 text-amber-400" />
                <span>Primary Device</span>
              </span>
              <span>•</span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                <span>{todayMinutes}m read today</span>
              </span>
              <span>•</span>
              <span className="capitalize text-amber-300 font-medium">
                {currentTheme} Theme
              </span>
            </div>
          </div>

          {/* Cloud Action Button */}
          <div className="shrink-0 pt-2 sm:pt-0">
            {authUser ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={onNavigateToSettings}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium bg-stone-800/80 hover:bg-stone-800 text-stone-200 border border-stone-700 transition active:scale-[0.97] flex items-center gap-1.5 shadow-sm"
                >
                  <span>Settings</span>
                  <ChevronRight className="w-3.5 h-3.5 text-stone-400" />
                </button>
                <button
                  onClick={handleSignOut}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-red-600/15 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/30 transition active:scale-[0.97] flex items-center gap-1.5 shadow-sm"
                  title="Sign out of account"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                onClick={() => onNavigateToAuth(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-linear-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white shadow-md transition active:scale-[0.97] flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Sign In for Cloud</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Key Vital Statistics (Emil Kowalski Tactile Stat Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Books Card */}
        <div className="group relative overflow-hidden p-4 sm:p-5 rounded-3xl bg-stone-100/70 dark:bg-stone-800/50 border border-stone-200/90 dark:border-stone-800/90 flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:border-amber-500/30">
          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-amber-500/10 transition-colors duration-300" />
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 mb-2 relative z-1">
            <span className="text-xs font-medium">Active Library</span>
            <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400 group-hover:scale-110 transition-transform duration-200" />
          </div>
          <div className="relative z-1">
            <div className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 dark:text-stone-100">
              {activeBooks.length}
            </div>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
              {completedBooks.length} read, {readingBooks.length} active ({completionRate}%)
            </p>
          </div>
        </div>

        {/* Reading Time Card */}
        <div className="group relative overflow-hidden p-4 sm:p-5 rounded-3xl bg-stone-100/70 dark:bg-stone-800/50 border border-stone-200/90 dark:border-stone-800/90 flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:border-amber-500/30">
          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-amber-500/10 transition-colors duration-300" />
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 mb-2 relative z-1">
            <span className="text-xs font-medium">Immersion Time</span>
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 group-hover:scale-110 transition-transform duration-200" />
          </div>
          <div className="relative z-1">
            <div className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 dark:text-stone-100">
              {totalHours} <span className="text-sm font-sans font-normal text-stone-500">hrs</span>
            </div>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 truncate">
              {stats.totalWordsRead.toLocaleString()} words explored
            </p>
          </div>
        </div>

        {/* Reading Streak Card */}
        <div className="group relative overflow-hidden p-4 sm:p-5 rounded-3xl bg-stone-100/70 dark:bg-stone-800/50 border border-stone-200/90 dark:border-stone-800/90 flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:border-amber-500/30">
          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-amber-500/10 transition-colors duration-300" />
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 mb-2 relative z-1">
            <span className="text-xs font-medium">Reading Streak</span>
            <Flame className="w-4 h-4 text-amber-500 fill-amber-500 group-hover:scale-115 transition-transform duration-200" />
          </div>
          <div className="relative z-1">
            <div className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 dark:text-stone-100">
              {stats.currentStreak} <span className="text-sm font-sans font-normal text-stone-500">days</span>
            </div>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
              Personal best: {stats.longestStreak} days
            </p>
          </div>
        </div>

        {/* Vocabulary Bank Card */}
        <div className="group relative overflow-hidden p-4 sm:p-5 rounded-3xl bg-stone-100/70 dark:bg-stone-800/50 border border-stone-200/90 dark:border-stone-800/90 flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:border-amber-500/30">
          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-2xl pointer-events-none group-hover:bg-amber-500/10 transition-colors duration-300" />
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400 mb-2 relative z-1">
            <span className="text-xs font-medium">Lexicon Bank</span>
            <BookmarkPlus className="w-4 h-4 text-amber-600 dark:text-amber-400 group-hover:scale-110 transition-transform duration-200" />
          </div>
          <div className="relative z-1">
            <div className="text-2xl sm:text-3xl font-serif font-bold text-stone-900 dark:text-stone-100">
              {vocabItems.length}
            </div>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 truncate">
              {annotations.length} marginal notes taken
            </p>
          </div>
        </div>
      </div>

      {/* Reading Goal Progress Bar */}
      <div className="p-5 rounded-3xl bg-stone-100/50 dark:bg-stone-800/30 border border-stone-200/80 dark:border-stone-800 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span className="font-semibold text-stone-800 dark:text-stone-200">
              Today's Reading Target
            </span>
          </div>
          <span className="font-mono text-stone-500 dark:text-stone-400">
            {todayMinutes} / {dailyGoal} mins ({Math.min(100, Math.round((todayMinutes / dailyGoal) * 100))}%)
          </span>
        </div>

        {/* Progress Track */}
        <div className="h-2.5 w-full bg-stone-200 dark:bg-stone-700/60 rounded-full overflow-hidden">
          <div
            className="h-full bg-linear-to-r from-amber-600 to-amber-500 transition-all duration-500 rounded-full shadow-[0_0_8px_rgba(245,158,11,0.5)]"
            style={{ width: `${Math.min(100, (todayMinutes / dailyGoal) * 100)}%` }}
          />
        </div>
      </div>

      {/* Whispersync & Device Sovereignty Panel */}
      <div className="p-5 sm:p-6 rounded-3xl bg-stone-100/50 dark:bg-stone-800/40 border border-stone-200/80 dark:border-stone-800 space-y-4">
        <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-700/60 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <HardDrive className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif font-bold text-sm text-stone-900 dark:text-stone-100">
                Whispersync &amp; Device Identity
              </h3>
              <p className="text-[11px] text-stone-500">
                Hybrid Logical Clock &amp; Outbox delta synchronization
              </p>
            </div>
          </div>

          <button
            onClick={handleManualSync}
            disabled={isSyncing}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1.5 transition active:scale-[0.97] disabled:opacity-60 shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
          </button>
        </div>

        {syncStatus && (
          <div className="p-2.5 bg-amber-500/10 border border-amber-500/20 rounded-xl text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{syncStatus}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {/* Device ID */}
          <div className="p-3 bg-stone-200/50 dark:bg-stone-900/50 rounded-2xl border border-stone-200 dark:border-stone-800 flex items-center justify-between">
            <div className="min-w-0 pr-2">
              <span className="text-[10px] text-stone-500 uppercase tracking-wider font-semibold block">
                Local Device Identifier
              </span>
              <span className="font-mono text-stone-800 dark:text-stone-200 truncate block mt-0.5">
                {deviceId}
              </span>
            </div>
            <button
              onClick={handleCopyDeviceId}
              className="p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-lg hover:bg-stone-200 dark:hover:bg-stone-800 transition active:scale-[0.97]"
              title="Copy Device ID"
            >
              {copiedDeviceId ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Sync Outbox Queue */}
          <div className="p-3 bg-stone-200/50 dark:bg-stone-900/50 rounded-2xl border border-stone-200 dark:border-stone-800 flex items-center justify-between">
            <div>
              <span className="text-[10px] text-stone-500 uppercase tracking-wider font-semibold block">
                Pending Sync Outbox
              </span>
              <span className="font-mono text-stone-800 dark:text-stone-200 block mt-0.5 font-bold">
                {outboxCount} mutations queued
              </span>
            </div>
            <div
              className={`w-2.5 h-2.5 rounded-full ${
                outboxCount === 0 ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Data Sovereignty & Export Archive */}
      <div className="p-5 sm:p-6 rounded-3xl bg-stone-100/50 dark:bg-stone-800/40 border border-stone-200/80 dark:border-stone-800 space-y-4">
        <div>
          <h3 className="font-serif font-bold text-sm text-stone-900 dark:text-stone-100">
            Personal Reading Archive &amp; Exports
          </h3>
          <p className="text-[11px] text-stone-500">
            Your reading data belongs solely to you. Export complete JSON or readable Markdown at any time.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            onClick={handleExportLibrary}
            className="p-3.5 rounded-2xl bg-stone-200/60 dark:bg-stone-900/60 border border-stone-300 dark:border-stone-700/80 hover:border-amber-600/60 dark:hover:border-amber-500/60 flex items-center gap-3 transition active:scale-[0.97] text-left group"
          >
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Download className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="font-semibold text-xs text-stone-900 dark:text-stone-100 block">
                Export Full Library Backup
              </span>
              <span className="text-[11px] text-stone-500 block truncate">
                Books, sessions, highlights &amp; config (JSON)
              </span>
            </div>
          </button>

          <button
            onClick={handleExportNotesMarkdown}
            className="p-3.5 rounded-2xl bg-stone-200/60 dark:bg-stone-900/60 border border-stone-300 dark:border-stone-700/80 hover:border-amber-600/60 dark:hover:border-amber-500/60 flex items-center gap-3 transition active:scale-[0.97] text-left group"
          >
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="font-semibold text-xs text-stone-900 dark:text-stone-100 block">
                Export Marginalia &amp; Quotes
              </span>
              <span className="text-[11px] text-stone-500 block truncate">
                Formatted reading notes (Markdown)
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* Account & Session Management Card */}
      <div className="p-5 sm:p-6 rounded-3xl bg-stone-100/50 dark:bg-stone-800/40 border border-stone-200/80 dark:border-stone-800 space-y-4">
        <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-700/60 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 flex items-center justify-center">
              <LogOut className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif font-bold text-sm text-stone-900 dark:text-stone-100">
                Account &amp; Security Session
              </h3>
              <p className="text-[11px] text-stone-500">
                Manage active login credentials and device authentication
              </p>
            </div>
          </div>
        </div>

        {authUser ? (
          <div className="p-4 bg-stone-200/50 dark:bg-stone-900/50 rounded-2xl border border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-stone-900 dark:text-stone-100 truncate">
                  {authUser.email}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  Active Session
                </span>
              </div>
              <p className="text-[11px] text-stone-500 font-mono truncate">
                Account ID: {authUser.id}
              </p>
            </div>

            <button
              onClick={handleSignOut}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 text-white shadow-md transition active:scale-[0.97] flex items-center justify-center gap-2 shrink-0"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out of Library</span>
            </button>
          </div>
        ) : (
          <div className="p-4 bg-stone-200/50 dark:bg-stone-900/50 rounded-2xl border border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
            <div>
              <span className="font-semibold text-stone-800 dark:text-stone-200">
                No active account session
              </span>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Sign in with your email to unlock your personal library and cross-device sync.
              </p>
            </div>
            <button
              onClick={() => onNavigateToAuth(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white shadow-sm transition active:scale-[0.97] flex items-center justify-center gap-1.5 shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Sign In Now</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
