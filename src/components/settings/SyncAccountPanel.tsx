import React, { useState, useEffect } from 'react';
import {
  getSupabaseClient,
  getSupabaseCredentials,
  setSupabaseCredentials,
  clearSupabaseCredentials,
} from '../../sync/supabase-client';
import { upgradeGuestToAuthenticatedUser } from '../../sync/guest-upgrade';
import { syncEngine } from '../../sync/sync-engine';
import { db } from '../../db/database';
import { Cloud, User, CheckCircle2, AlertCircle, LogOut, RefreshCw } from 'lucide-react';

interface SyncAccountPanelProps {
  onSignOut?: () => void;
}

export const SyncAccountPanel: React.FC<SyncAccountPanelProps> = ({ onSignOut }) => {
  const [creds, setCreds] = useState(getSupabaseCredentials());
  const [urlInput, setUrlInput] = useState(creds?.url || '');
  const [keyInput, setKeyInput] = useState(creds?.anonKey || '');
  const [editingCreds, setEditingCreds] = useState(!creds);

  const [authUser, setAuthUser] = useState<any | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [guestCount, setGuestCount] = useState(0);

  // Check auth user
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

    return () => {
      authListener?.subscription.unsubscribe();
    };
  }, [creds]);

  // Check guest items count
  useEffect(() => {
    db.books.where('userId').equals('local').count().then(setGuestCount);
  }, []);

  const handleSaveCredentials = (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim() || !keyInput.trim()) return;

    setSupabaseCredentials(urlInput.trim(), keyInput.trim());
    setCreds(getSupabaseCredentials());
    setEditingCreds(false);
    setStatusMessage({ text: 'Supabase credentials saved successfully!' });
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setLoading(true);
    setStatusMessage(null);

    try {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password: password.trim(),
        });
        if (error) throw error;
        setStatusMessage({ text: 'Check your email for the confirmation link!' });
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password: password.trim(),
        });
        if (error) throw error;
        setStatusMessage({ text: 'Signed in successfully!' });
      }
    } catch (err: any) {
      setStatusMessage({ text: err.message || 'Authentication failed', error: true });
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
      setAuthUser(null);
      setStatusMessage({ text: 'Signed out.' });
      onSignOut?.();
    }
  };

  const handleUpgradeGuest = async () => {
    if (!authUser) return;
    setLoading(true);
    try {
      const summary = await upgradeGuestToAuthenticatedUser(authUser.id);
      setGuestCount(0);
      setStatusMessage({
        text: `Adopted ${summary.bookCount} books and ${summary.annotationCount} annotations into your account! Syncing to cloud...`,
      });
      const result = await syncEngine.runFullSync();
      if (!result.success) throw new Error(result.error || 'Cloud sync failed.');
      setStatusMessage({
        text: `Successfully synced ${summary.bookCount} books to your cloud storage!`,
      });
    } catch (err: any) {
      setStatusMessage({ text: err.message || 'Failed to adopt guest items', error: true });
    } finally {
      setLoading(false);
    }
  };

  const handleManualSyncNow = async () => {
    setLoading(true);
    try {
      const res = await syncEngine.runFullSync();
      if (res.success) {
        setStatusMessage({ text: 'Cloud sync completed successfully!' });
      } else {
        setStatusMessage({ text: res.error || 'Cloud sync failed', error: true });
      }
    } catch (err: any) {
      setStatusMessage({ text: err.message || 'Sync failed', error: true });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-stone-100/50 dark:bg-stone-800/40 border border-stone-200/80 dark:border-stone-800 rounded-3xl p-5 sm:p-6 space-y-6 text-xs text-stone-800 dark:text-stone-200">
      <div className="flex items-center justify-between pb-3 border-b border-stone-200 dark:border-stone-800">
        <div className="flex items-center gap-2">
          <Cloud className="w-5 h-5 text-amber-600" />
          <h3 className="font-bold text-sm text-stone-900 dark:text-stone-100">
            Account and sync
          </h3>
        </div>

      </div>

      <details className="space-y-3">
        <summary className="cursor-pointer py-2">Advanced connection settings</summary>
        {editingCreds ? (
          <form onSubmit={handleSaveCredentials} className="space-y-3 p-4 bg-stone-100 dark:bg-stone-900/60 rounded-2xl border border-stone-200 dark:border-stone-800">
            <h4 className="font-semibold text-stone-900 dark:text-stone-100">
              Supabase Connection
            </h4>
            <p className="text-[11px] text-stone-500">
              Provide your personal Supabase project URL and anon public key.
            </p>

            <div>
              <label htmlFor="sync-project-url" className="block text-stone-500 mb-1">Project URL</label>
              <input
                id="sync-project-url" type="url"
                required
                placeholder="https://xyz.supabase.co"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl"
              />
            </div>

            <div>
              <label htmlFor="sync-public-key" className="block text-stone-500 mb-1">Public key</label>
              <input
                id="sync-public-key" type="password"
                required
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl font-mono text-[11px]"
              />
            </div>

            <div className="flex gap-2 justify-end pt-1">
              {creds && (
                <button
                  type="button"
                  onClick={() => setEditingCreds(false)}
                  className="px-3 py-1.5 text-stone-500"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-medium"
              >
                Save Credentials
              </button>
            </div>
          </form>
        ) : (
          <div className="flex items-center justify-between p-3 bg-stone-100 dark:bg-stone-900/60 rounded-2xl border border-stone-200 dark:border-stone-800 text-[11px]">
            <div>
              <span className="font-semibold text-stone-700 dark:text-stone-300">Connected to Supabase</span>
              <p className="text-stone-400 truncate max-w-xs">{creds?.url}</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setEditingCreds(true)}
                className="text-amber-600 dark:text-amber-400 hover:underline font-medium"
              >
                Configure
              </button>
              <button
                onClick={() => {
                  clearSupabaseCredentials();
                  setCreds(null);
                  setEditingCreds(true);
                }}
                className="text-stone-400 hover:text-red-600"
              >
                Disconnect
              </button>
            </div>
          </div>
        )}
      </details>

      {/* User Auth Section */}
      {creds && (
        <div className="space-y-4 pt-2">
          {authUser ? (
            <div className="space-y-3 p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <User className="w-4 h-4 text-emerald-600" />
                  <span className="font-semibold text-stone-900 dark:text-stone-100 break-all">
                    Signed in as {authUser.email}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleManualSyncNow}
                    disabled={loading}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold transition active:scale-[0.97] flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    <span>Sync Now</span>
                  </button>
                  <button
                    onClick={handleSignOut}
                    className="px-3 py-1.5 bg-red-600/15 hover:bg-red-600 text-red-600 hover:text-white border border-red-500/30 rounded-lg text-xs font-semibold transition active:scale-[0.97] flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>

              {guestCount > 0 && (
                <div className="pt-2 border-t border-emerald-500/20 flex items-center justify-between">
                  <p className="text-[11px] text-stone-600 dark:text-stone-300">
                    You have {guestCount} on-device {guestCount === 1 ? 'book' : 'books'} ready to sync.
                  </p>
                  <button
                    onClick={handleUpgradeGuest}
                    disabled={loading}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-medium"
                  >
                    {loading ? 'Adding books…' : 'Add books to account'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleAuth} className="space-y-3 p-4 bg-stone-100 dark:bg-stone-900/60 rounded-2xl border border-stone-200 dark:border-stone-800">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-stone-900 dark:text-stone-100">
                  {isSignUp ? 'Create an Account' : 'Sign In to Sync'}
                </span>
                <button
                  type="button"
                  onClick={() => setIsSignUp(!isSignUp)}
                  className="text-amber-600 dark:text-amber-400 hover:underline text-[11px]"
                >
                  {isSignUp ? 'Already have an account? Sign In' : 'Need an account? Sign Up'}
                </button>
              </div>

              <div>
                <label htmlFor="sync-email" className="block text-stone-500 mb-1">Email</label>
                <input
                  id="sync-email" type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl"
                />
              </div>

              <div>
                <label htmlFor="sync-password" className="block text-stone-500 mb-1">Password</label>
                <input
                  id="sync-password" type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-xl"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2 bg-amber-600 hover:bg-amber-700 text-white font-medium rounded-xl transition shadow-xs"
              >
                {loading ? 'Connecting...' : isSignUp ? 'Sign Up' : 'Sign In'}
              </button>
            </form>
          )}

          {statusMessage && (
            <div
              className={`p-3 rounded-xl flex items-center gap-2 ${
                statusMessage.error
                  ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900'
                  : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
              }`}
            >
              {statusMessage.error ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
