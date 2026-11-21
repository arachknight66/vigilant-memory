import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, BookOpen } from 'lucide-react';
import { db } from '../../db/database';
import { SessionRepository } from '../../db/repositories/SessionRepository';
import { ReadingActivity } from './ReadingActivity';
import { PreferenceRepository } from '../../db/repositories/PreferenceRepository';
import { formatLocalDateYYYYMMDD } from '../../engine/heartbeat';

interface ProfileViewProps {
  userId: string;
  email?: string;
  onOpenBook: (bookId: string) => void;
  onSignIn: () => void;
}

export function ProfileView({ userId, email, onOpenBook, onSignIn }: ProfileViewProps) {
  const nameKey = userId === 'local' ? '__vm_reader_name' : `__vm_reader_name:${userId}`;
  const [name, setName] = useState(() => typeof window === 'undefined' ? '' : (localStorage.getItem(nameKey) ?? ''));
  const [draft, setDraft] = useState<string | null>(null);
  const books = useLiveQuery(() => db.books.where('userId').equals(userId)
    .filter((book) => !book.deletedAt).toArray(), [userId]);
  const sessions = useLiveQuery(() => SessionRepository.getSessionsForUser(userId), [userId]);
  const preferences = useLiveQuery(() => PreferenceRepository.getPreferences(userId), [userId]);
  const goal = preferences?.dailyGoalMinutes ?? 10;
  const streak = useLiveQuery(() => SessionRepository.calculateStreak(userId, goal), [userId, goal]);
  const today = formatLocalDateYYYYMMDD();
  const minutes = sessions && Math.floor(sessions
    .filter((session) => session.localDate === today)
    .reduce((seconds, session) => seconds + session.activeDurationSeconds, 0) / 60);
  const currentBook = books?.reduce<(typeof books)[number] | undefined>((latest, book) =>
    book.readingStatus === 'reading' && book.lastReadAt &&
      (!latest?.lastReadAt || book.lastReadAt > latest.lastReadAt) ? book : latest, undefined);
  const title = currentBook?.metadataOverrides.title || currentBook?.title;

  return (
    <div className="dogear-profile">
      <h1>My profile</h1>
      <section className="dogear-bookplate" aria-label="Reader details">
        <div className="dogear-profile-monogram" aria-hidden="true">
          {name ? Array.from(name)[0].toLocaleUpperCase() : <BookOpen size={26} />}
        </div>
        <div className="dogear-profile-identity">
          {draft === null ? (
            <>
              <h2>{name || 'Reader'}</h2>
              <p>{email || 'Reading as a guest'}</p>
              <button type="button" onClick={() => setDraft(name)}>{name ? 'Edit name' : 'Add your name'}</button>
            </>
          ) : (
            <form onSubmit={(event) => {
              event.preventDefault();
              const next = draft.trim();
              localStorage.setItem(nameKey, next);
              setName(next);
              setDraft(null);
            }}>
              <label htmlFor="dogear-profile-name">Your name</label>
              <input id="dogear-profile-name" value={draft} maxLength={60} autoFocus
                onChange={(event) => setDraft(event.target.value)} />
              <div className="flex flex-wrap gap-2">
                <button type="submit">Save name</button>
                <button type="button" onClick={() => setDraft(null)}>Cancel</button>
              </div>
            </form>
          )}
          {!email && (
            <button type="button" onClick={onSignIn}>Sign in to read across devices</button>
          )}
        </div>
      </section>

      <section aria-labelledby="dogear-reading-overview" className="dogear-reading-overview">
        <h2 id="dogear-reading-overview">My reading</h2>
        <dl>
          <div><dt>On my shelf</dt><dd>{books?.length ?? '—'}</dd></div>
          <div><dt>Books finished</dt><dd>{books?.filter((book) => book.readingStatus === 'completed').length ?? '—'}</dd></div>
          <div><dt>Minutes read today</dt><dd>{minutes ?? '—'}</dd></div>
        </dl>
        {currentBook ? (
          <button type="button" className="dogear-profile-book" onClick={() => onOpenBook(currentBook.id)}>
            <span><small>Continue reading</small><strong>{title}</strong></span>
            <ArrowRight size={20} aria-hidden="true" />
          </button>
        ) : books && (
          <a className="dogear-profile-book" href="#library">
            <span>{books.length ? 'Find your next read' : 'Add your first book'}</span>
            <ArrowRight size={20} aria-hidden="true" />
          </a>
        )}
      </section>
      <ReadingActivity sessions={sessions ?? []} streak={streak} goal={goal} />
    </div>
  );
}
