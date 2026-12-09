import React, { useState, useEffect } from 'react';
import {
  getSupabaseClient,
  getSupabaseCredentials,
  setSupabaseCredentials,
} from '../../sync/supabase-client';
import { upgradeGuestToAuthenticatedUser } from '../../sync/guest-upgrade';
import { db } from '../../db/database';
import {
  BookOpen,
  Lock,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Database,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface AuthPageProps {
  initialIsSignUp?: boolean;
  onSuccess: () => void;
  onCancel: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialIsSignUp = false,
  onSuccess,
  onCancel,
}) => {
  const [isSignUp, setIsSignUp] = useState(initialIsSignUp);
  const [confirmationEmail, setConfirmationEmail] = useState<string>();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [guestBookCount, setGuestBookCount] = useState(0);

  // Advanced Supabase configuration accordion
  const [showConfig, setShowConfig] = useState(false);
  const creds = getSupabaseCredentials();
  const [urlInput, setUrlInput] = useState(creds?.url || '');
  const [keyInput, setKeyInput] = useState(creds?.anonKey || '');

  // Count local offline books that will be adopted
  useEffect(() => {
    db.books.where('userId').equals('local').count().then(setGuestBookCount);
  }, []);

  // Compute password strength
  const getPasswordStrength = (pwd: string) => {
    if (!pwd) return { score: 0, label: '', color: '' };
    let score = 0;
    if (pwd.length >= 8) score++;
    if (/[A-Z]/.test(pwd)) score++;
    if (/[0-9]/.test(pwd)) score++;
    if (/[^A-Za-z0-9]/.test(pwd)) score++;

    if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-rose-500' };
    if (score === 2) return { score: 2, label: 'Fair', color: 'bg-amber-500' };
    if (score === 3) return { score: 3, label: 'Good', color: 'bg-blue-500' };
    return { score: 4, label: 'Strong', color: 'bg-emerald-500' };
  };

  const pwdStrength = getPasswordStrength(password);

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim() || !keyInput.trim()) return;
    setSupabaseCredentials(urlInput.trim(), keyInput.trim());
    setStatusMessage({ text: 'Custom Supabase configuration updated successfully.' });
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    const supabase = getSupabaseClient();
    if (!supabase) {
      setStatusMessage({
        text: 'Supabase credentials are not configured. Please open Custom Settings below to enter your project credentials.',
        error: true,
      });
      setShowConfig(true);
      return;
    }

    if (!email.trim() || !password.trim()) {
      setStatusMessage({ text: 'Please fill in both email and password.', error: true });
      return;
    }

    if (isSignUp && password.trim().length < 8) {
      setStatusMessage({ text: 'Password must be at least 8 characters long.', error: true });
      return;
    }

    setLoading(true);

    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password: password.trim(),
          options: { emailRedirectTo: new URL('/?confirmed=1', window.location.origin).href },
        });
        if (error) throw error;

        if (data.session) {
          if (data.user) {
            await upgradeGuestToAuthenticatedUser(data.user.id);
          }
          setStatusMessage({
            text: 'Your account is ready.',
          });
          setTimeout(() => onSuccess(), 800);
        } else {
          setConfirmationEmail(email.trim());
          setPassword('');
          setStatusMessage(null);
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password: password.trim(),
        });
        if (error) throw error;

        if (data.user) {
          // Adopt any existing local guest records into the logged-in account
          await upgradeGuestToAuthenticatedUser(data.user.id);
        }
        setStatusMessage({ text: 'Opening your library…' });
        setTimeout(() => onSuccess(), 800);
      }
    } catch (err: any) {
      setStatusMessage({ text: err.message || 'Authentication failed. Please verify credentials.', error: true });
    } finally {
      setLoading(false);
    }
  };

  if (confirmationEmail) return (
    <main className="dogear-auth-confirm">
      <section aria-labelledby="confirmation-title">
        <Mail size={26} aria-hidden="true" />
        <h1 id="confirmation-title">Check your email</h1>
        <p>We sent a confirmation link to <strong>{confirmationEmail}</strong>. Open the link to confirm your account, then sign in to set up your library.</p>
        <button className="dogear-primary-action" type="button" onClick={() => {
          setConfirmationEmail(undefined);
          setIsSignUp(false);
        }}>Go to sign in</button>
        <button className="dogear-text-action" type="button" onClick={() => setConfirmationEmail(undefined)}>Use another email</button>
      </section>
    </main>
  );

  return (
    <div className="min-h-screen bg-stone-100 dark:bg-stone-950 flex flex-col justify-center items-center p-4 sm:p-6 selection:bg-amber-500 selection:text-white">
      {/* Background Ambient Warmth */}
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[500px] bg-radial from-amber-500/10 via-transparent to-transparent blur-3xl pointer-events-none" />

      {/* Navigation Return Button */}
      <div className="w-full max-w-md mb-4 flex items-center justify-between z-10">
        <button
          onClick={onCancel}
          className="text-xs font-semibold text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 flex items-center gap-1.5 transition press-feedback"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>
      </div>

      {/* Main Apple Auth Card */}
      <div className="w-full max-w-md apple-floating-panel rounded-3xl p-6 sm:p-8 z-10 shadow-2xl space-y-6">
        {/* Brand Icon & Heading */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-linear-to-b from-amber-600 to-amber-800 border border-amber-900 text-amber-100 flex items-center justify-center mx-auto shadow-md">
            <BookOpen className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-serif font-bold text-stone-900 dark:text-stone-100 tracking-tight">
            {isSignUp ? 'Create an account' : 'Sign In to Inglenook'}
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400 max-w-xs mx-auto leading-relaxed">
            {isSignUp
              ? 'Make a home for your books and pick up where you left off on another device.'
              : 'Open your library and pick up where you left off.'}
          </p>
        </div>

        {/* Guest Book Adoption Notice */}
        {guestBookCount > 0 && (
          <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="leading-snug">
              <strong>{guestBookCount} local {guestBookCount === 1 ? 'book' : 'books'}</strong> will be seamlessly migrated into your account upon sign-in.
            </span>
          </div>
        )}

        {/* Segmented Switcher: Sign In vs Sign Up */}
        <div className="flex rounded-xl p-1 bg-stone-200/60 dark:bg-stone-800/60 border border-stone-300/50 dark:border-stone-700/50 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setIsSignUp(false);
              setStatusMessage(null);
            }}
            className={`flex-1 py-1.5 rounded-lg transition active:scale-[0.98] ${
              !isSignUp
                ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setIsSignUp(true);
              setStatusMessage(null);
            }}
            className={`flex-1 py-1.5 rounded-lg transition active:scale-[0.98] ${
              isSignUp
                ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Status Message Banner */}
        {statusMessage && (
          <div
            role={statusMessage.error ? "alert" : "status"}
            className={`p-3 rounded-2xl text-xs flex items-center gap-2 animate-in fade-in duration-200 ${
              statusMessage.error
                ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
                : 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
            }`}
          >
            {statusMessage.error ? (
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* Auth Form */}
        <form onSubmit={handleAuthSubmit} className="space-y-4">
          {/* Email Field */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-stone-700 dark:text-stone-300 block" htmlFor="dogear-auth-email">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="dogear-auth-email"
                autoComplete="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="reader@domain.com"
                className="w-full pl-9 pr-3 py-2.5 bg-stone-100/70 dark:bg-stone-900/70 border border-stone-300 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 placeholder-stone-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500 transition-all duration-150"
              />
            </div>
          </div>

          {/* Password Field */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-stone-700 dark:text-stone-300 block" htmlFor="dogear-auth-password">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="dogear-auth-password"
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSignUp ? 'At least 8 characters' : 'Enter your password'}
                className="w-full pl-9 pr-9 py-2.5 bg-stone-100/70 dark:bg-stone-900/70 border border-stone-300 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 placeholder-stone-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500 transition-all duration-150"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* Password strength indicator for signup */}
            {isSignUp && password.length > 0 && (
              <div className="pt-1.5 space-y-1">
                <div className="h-1 w-full bg-stone-200 dark:bg-stone-800 rounded-full overflow-hidden flex">
                  <div
                    className={`h-full ${pwdStrength.color} transition-all duration-300`}
                    style={{ width: `${(pwdStrength.score / 4) * 100}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-stone-500">
                  <span>Strength: {pwdStrength.label}</span>
                  <span>Min 8 characters</span>
                </div>
              </div>
            )}
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-semibold text-xs shadow-md transition press-feedback flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>{isSignUp ? 'Create an account' : 'Sign In'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Navigation Return: Back to Home */}
        <div className="pt-2 text-center border-t border-stone-200/60 dark:border-stone-800/60">
          <p className="text-[11px] text-stone-500 dark:text-stone-400 mb-2">
            Your library is private to your account.
          </p>
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline press-feedback flex items-center justify-center gap-1 mx-auto"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Landing Page</span>
          </button>
        </div>

        {/* Collapsible Supabase Self-Hosting Credentials */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowConfig(!showConfig)}
            className="w-full flex items-center justify-between text-[11px] font-medium text-stone-500 hover:text-stone-800 dark:hover:text-stone-300 transition"
          >
            <span className="flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5" />
              <span>Self-Host / Custom Supabase Credentials</span>
            </span>
            {showConfig ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {showConfig && (
            <form onSubmit={handleSaveConfig} className="mt-3 p-3 rounded-2xl bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 space-y-2.5 animate-in fade-in duration-200">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-stone-600 dark:text-stone-400">
                  Supabase Project URL
                </label>
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://xyzcompany.supabase.co"
                  className="w-full px-2.5 py-1.5 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-stone-600 dark:text-stone-400">
                  Supabase Anon Key
                </label>
                <input
                  type="password"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder="eyJhbGciOiJIUzI1NiIs..."
                  className="w-full px-2.5 py-1.5 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 rounded-lg text-xs"
                />
              </div>

              <button
                type="submit"
                className="w-full py-1.5 bg-stone-800 dark:bg-stone-200 text-white dark:text-stone-900 rounded-lg text-[11px] font-semibold transition press-feedback"
              >
                Save Credentials
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
