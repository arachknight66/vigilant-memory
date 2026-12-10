import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, Keyboard, LogIn, LogOut, PanelLeftClose, PanelLeftOpen, Settings, User } from 'lucide-react';
import { BookRepository } from '../../db/repositories/BookRepository';
import { SessionRepository } from '../../db/repositories/SessionRepository';
import { PreferenceRepository } from '../../db/repositories/PreferenceRepository';
import { summarizeStreak } from '../../engine/streak';
import { useLibraryUIStore, type ShelfFilter } from '../../stores/useLibraryUIStore';
import './sidebar.css';

type Tab = 'library' | 'settings' | 'profile';
const COLLAPSED_KEY = '__vm_sidebar_collapsed';

const TABS = [
  { id: 'library', label: 'Library', Icon: BookOpen },
  { id: 'profile', label: 'Profile', Icon: User },
  { id: 'settings', label: 'Settings', Icon: Settings },
] as const;

const SHELVES: { id: ShelfFilter; label: string }[] = [
  { id: 'all', label: 'All books' },
  { id: 'reading', label: 'Reading' },
  { id: 'unread', label: 'Want to read' },
  { id: 'completed', label: 'Finished' },
];

function Flame() {
  return (
    <svg width="24" height="28" viewBox="0 0 120 140" aria-hidden="true">
      <path d="M60 6c8 26 46 38 46 78a46 46 0 0 1-92 0c0-20 12-30 20-42 4 12 12 17 20 17-8-20-6-38 6-53z" fill="#ff8a3d" />
      <path d="M60 58c5 14 26 20 26 42a26 26 0 0 1-52 0c0-11 7-17 11-23 3 7 7 9 11 9-4-11-3-20 4-28z" fill="#ffc23d" />
    </svg>
  );
}

export function Sidebar({ activeTab, onNavigate, userId, email, onSignIn, onSignOut }: {
  activeTab: Tab;
  onNavigate: (tab: Tab) => void;
  userId: string;
  email?: string;
  onSignIn: () => void;
  onSignOut: () => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => { setCollapsed(localStorage.getItem(COLLAPSED_KEY) === '1'); }, []);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0');
  };

  const { statusFilter, setStatusFilter } = useLibraryUIStore();
  const books = useLiveQuery(() => BookRepository.getShelf(userId), [userId]);
  const sessions = useLiveQuery(() => SessionRepository.getSessionsForUser(userId), [userId]);
  const goal = useLiveQuery(() => PreferenceRepository.getPreferences(userId), [userId])?.dailyGoalMinutes ?? 10;
  const streak = useMemo(() => sessions && summarizeStreak(sessions, goal), [sessions, goal]);
  const counts = useMemo(() => {
    const result: Record<ShelfFilter, number> = { all: 0, reading: 0, unread: 0, completed: 0 };
    for (const book of books ?? []) { result.all++; result[book.readingStatus]++; }
    return result;
  }, [books]);
  const left = streak ? Math.max(0, goal - Math.floor(streak.todaySeconds / 60)) : goal;

  return (
    <aside className="inglenook-sidebar hidden md:flex" data-collapsed={collapsed} aria-label="Sidebar">
      <div className="inglenook-sidebar-top">
        {!collapsed && (
          <a href="#library" className="inglenook-sidebar-brand" onClick={() => onNavigate('library')}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ff8a3d" strokeWidth="2" aria-hidden="true"><path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2.5-5 .5 1.5 1.5 2 2.5 2-1-2.5-1-5 0-7z" /></svg>
            Inglenook
          </a>
        )}
        <button type="button" className="inglenook-sidebar-toggle" onClick={toggle} aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          {collapsed ? <PanelLeftOpen size={20} aria-hidden="true" /> : <PanelLeftClose size={20} aria-hidden="true" />}
        </button>
      </div>

      <nav aria-label="Library navigation" className="inglenook-sidebar-nav">
        {TABS.map(({ id, label, Icon }) => (
          <button key={id} type="button" className="inglenook-sidebar-item" aria-current={activeTab === id ? 'page' : undefined}
            aria-label={collapsed ? label : undefined} title={collapsed ? label : undefined} onClick={() => onNavigate(id)}>
            <Icon size={22} aria-hidden="true" />
            {!collapsed && <span>{label}</span>}
          </button>
        ))}
      </nav>

      {!collapsed && (
        <div className="inglenook-sidebar-shelves">
          <p>Shelves</p>
          {SHELVES.map(({ id, label }) => (
            <button key={id} type="button" className="inglenook-sidebar-item"
              aria-pressed={activeTab === 'library' && statusFilter === id}
              onClick={() => { setStatusFilter(id); onNavigate('library'); }}>
              <span>{label}</span>
              <span className="inglenook-sidebar-count">{books ? counts[id] : ''}</span>
            </button>
          ))}
        </div>
      )}

      <div className="inglenook-sidebar-bottom">
        <a href="#reading-activity" className="inglenook-sidebar-streak" onClick={() => onNavigate('profile')}
          aria-label={collapsed ? `${streak?.current ?? 0} day streak` : undefined}>
          <Flame />
          {!collapsed && (
            <span>
              <strong>{streak?.current ?? 0} day streak</strong>
              <small>{streak?.todayMet ? 'Goal met tonight' : `${left} min left tonight`}</small>
            </span>
          )}
        </a>
        {!collapsed && (
          <button type="button" className="inglenook-sidebar-shortcuts" title="Keyboard Shortcuts (?)"
            onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: '?' }))}>
            <Keyboard size={16} aria-hidden="true" /> Shortcuts <kbd>?</kbd>
          </button>
        )}
        {email ? (
          <div className="inglenook-sidebar-account">
            <span className="inglenook-sidebar-avatar" aria-hidden="true">{email.slice(0, 2).toUpperCase()}</span>
            {!collapsed && <span className="inglenook-sidebar-email">{email}</span>}
            {!collapsed && (
              <button type="button" onClick={onSignOut} aria-label="Sign out" title="Sign Out" className="inglenook-sidebar-icon">
                <LogOut size={18} aria-hidden="true" />
              </button>
            )}
          </div>
        ) : (
          <button type="button" className="inglenook-sidebar-item" onClick={onSignIn} aria-label={collapsed ? 'Sign in' : undefined}>
            <LogIn size={20} aria-hidden="true" />{!collapsed && <span>Sign In to Account</span>}
          </button>
        )}
      </div>
    </aside>
  );
}
