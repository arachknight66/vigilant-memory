import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, BookOpen, Pencil } from 'lucide-react';
import { db } from '../../db/database';
import { SessionRepository } from '../../db/repositories/SessionRepository';
import { ReadingActivity } from './ReadingActivity';
import { PreferenceRepository } from '../../db/repositories/PreferenceRepository';
import type { ShelfBook } from '../library/shelf-book';
import { BookRepository } from '../../db/repositories/BookRepository';
import { useShelfCover } from '../library/ShelfCover';
import { summarizeStreak } from '../../engine/streak';
import './profile.css';

interface ProfileViewProps {
  userId: string;
  email?: string;
  onOpenBook: (bookId: string) => void;
  onSignIn: () => void;
}

function JournalBook({ book, onOpen, featured = false }: {
  book: ShelfBook;
  onOpen: () => void;
  featured?: boolean;
}) {
  const title = book.metadataOverrides.title || book.title;
  const author = book.metadataOverrides.author || book.author;
  const cover = useShelfCover(book.id);
  return (
    <button className={featured ? 'dogear-journal-feature' : 'dogear-journal-book'} type="button" onClick={onOpen}>
      {cover ? <img src={cover} alt="" /> : <span className="dogear-journal-cloth" aria-hidden="true">{title}</span>}
      <span className="dogear-journal-book-copy">
        {featured && <small>Continue reading</small>}
        <strong>{title}</strong>
        <span>{author}</span>
      </span>
      {featured && <ArrowRight size={20} aria-hidden="true" />}
    </button>
  );
}

export function ProfileView({ userId, email, onOpenBook, onSignIn }: ProfileViewProps) {
  const nameKey = userId === 'local' ? '__vm_reader_name' : `__vm_reader_name:${userId}`;
  const [name, setName] = useState(() => typeof window === 'undefined' ? '' : (localStorage.getItem(nameKey) ?? ''));
  const [draft, setDraft] = useState<string | null>(null);
  const books = useLiveQuery(() => BookRepository.getShelf(userId), [userId]);
  const sessions = useLiveQuery(() => SessionRepository.getSessionsForUser(userId), [userId]);
  const preferences = useLiveQuery(() => PreferenceRepository.getPreferences(userId), [userId]);
  const goal = preferences?.dailyGoalMinutes ?? 10;
  const summary = useMemo(() => sessions && summarizeStreak(sessions, goal), [sessions, goal]);
  const hours = sessions && Math.floor(sessions.reduce((seconds, session) => seconds + session.activeDurationSeconds, 0) / 3600);
  const currentBook = books?.reduce<(typeof books)[number] | undefined>((latest, book) =>
    book.readingStatus === 'reading' && book.lastReadAt &&
      (!latest?.lastReadAt || book.lastReadAt > latest.lastReadAt) ? book : latest, undefined);
  const recent = [...(books ?? [])].filter((book) => book.id !== currentBook?.id)
    .sort((left, right) => (right.lastReadAt || right.createdAt).localeCompare(left.lastReadAt || left.createdAt))
    .slice(0, 6);

  return (
    <div className="dogear-profile inglenook-profile">
      <section className="dogear-bookplate" aria-label="Reader details">
        <div className="dogear-profile-monogram" aria-hidden="true">
          {name ? Array.from(name)[0].toLocaleUpperCase() : <BookOpen size={26} />}
        </div>
        <div className="dogear-profile-identity">
          <h1>My profile</h1>
          {draft === null ? (
            <>
              <h2>{name || 'Reader'}</h2>
              <p>{email || 'Reading as a guest'}</p>
              <button type="button" className="dogear-journal-edit" onClick={() => setDraft(name)}><Pencil size={14} aria-hidden="true" /> {name ? 'Edit name' : 'Add your name'}</button>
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

      <ReadingActivity summary={summary} goal={goal}
        onGoalChange={(minutes) => void PreferenceRepository.updateDailyGoal(userId, minutes)} />

      <section className="dogear-journal" aria-labelledby="dogear-reading-overview">
        <div className="dogear-journal-heading">
          <h2 id="dogear-reading-overview">My reading journal</h2>
          <a className="dogear-journal-library" href="#library">Open library <ArrowRight size={16} aria-hidden="true" /></a>
        </div>
        <dl className="dogear-journal-totals">
          <div><dt>On my shelf</dt><dd>{books?.length ?? '—'}</dd></div>
          <div><dt>Books finished</dt><dd>{books?.filter((book) => book.readingStatus === 'completed').length ?? '—'}</dd></div>
          <div><dt>Longest streak</dt><dd>{summary ? `${summary.longest} ${summary.longest === 1 ? 'day' : 'days'}` : '—'}</dd></div>
          <div><dt>Hours by the fire</dt><dd>{hours ?? '—'}</dd></div>
        </dl>
        {currentBook && <JournalBook book={currentBook} featured onOpen={() => onOpenBook(currentBook.id)} />}
        {recent.length > 0 && (
          <div className="dogear-journal-grid">
            {recent.map((book) => <JournalBook key={book.id} book={book} onOpen={() => onOpenBook(book.id)} />)}
          </div>
        )}
        {books && !books.length && (
          <div className="dogear-journal-empty">
            <BookOpen size={30} aria-hidden="true" />
            <div>
              <h3>Your journal starts with a book</h3>
              <a href="#library">Add your first book <ArrowRight size={16} aria-hidden="true" /></a>
            </div>
          </div>
        )}
      </section>

    </div>
  );
}
