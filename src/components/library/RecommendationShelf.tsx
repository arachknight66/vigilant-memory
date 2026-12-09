import { createImportWorker } from '../../engine/import-queue';
import { useEffect, useRef, useState } from 'react';
import { BookOpen, MoreHorizontal } from 'lucide-react';
import { db } from '../../db/database';
import { sha256Hex, uuidV5 } from '../../engine/identity';
import { syncEngine } from '../../sync/sync-engine';
import type { ImportWorkerRequest, ImportWorkerResponse } from '../../workers/epub-import.worker';

interface Recommendation {
  title: string;
  author: string;
  epub: string;
  sha256: string;
  cover?: string;
}

function isAsset(value: unknown): value is string {
  return typeof value === 'string' && /^\/recommendations\/[\w./-]+$/.test(value) &&
    !value.split('/').includes('..');
}

function isRecommendation(value: unknown): value is Recommendation {
  if (!value || typeof value !== 'object') return false;
  const book = value as Partial<Recommendation>;
  return typeof book.title === 'string' && Boolean(book.title.trim()) &&
    typeof book.author === 'string' && isAsset(book.epub) &&
    typeof book.sha256 === 'string' && /^[a-f0-9]{64}$/.test(book.sha256) &&
    (book.cover === undefined || isAsset(book.cover));
}

export function RecommendationShelf({ userId, bottom, onMove, onOpen, onMenuMount }: {
  userId: string;
  bottom: boolean;
  onMove: () => void;
  onOpen: (id: string) => void;
  onMenuMount: (element: HTMLElement | null) => void;
}) {
  const [books, setBooks] = useState<Recommendation[]>([]);
  const [opening, setOpening] = useState<string>();
  const [error, setError] = useState<string>();
  const operation = useRef<AbortController | null>(null);
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/recommendations.json', { signal: controller.signal })
      .then((response) => response.ok ? response.json() : [])
      .then((data: unknown) => {
        if (!controller.signal.aborted) setBooks(Array.isArray(data) ? data.filter(isRecommendation) : []);
      })
      .catch(() => {});
    return () => {
      controller.abort();
      operation.current?.abort();
    };
  }, [userId]);

  async function open(book: Recommendation) {
    if (operation.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    operation.current = controller;
    setOpening(book.epub);
    setError(undefined);
    try {
      const bookId = await uuidV5(book.sha256);
      const existing = await db.books.get(bookId);
      if (signal.aborted) return;
      const owned = existing?.userId === userId && !existing.deletedAt;
      if (owned && (existing.isDownloaded || existing.epubStoragePath)) {
        onOpen(bookId);
        return;
      }
      const response = await fetch(book.epub, { signal });
      if (!response.ok) throw new Error('Couldn’t download this book. Please try again.');
      const buffer = await response.arrayBuffer();
      if (await sha256Hex(buffer) !== book.sha256) throw new Error('This book download is unavailable. Please try again later.');
      if (signal.aborted) return;
      const worker = await createImportWorker(signal);
      try {
        await new Promise<void>((resolve, reject) => {
          const request: ImportWorkerRequest = {
            type: 'IMPORT_EPUB_BUFFER',
            requestId: crypto.randomUUID(),
            userId,
            fileName: book.epub.split('/').at(-1)!,
            buffer,
            duplicatePolicy: 'exact_only',
            cacheBookId: owned ? bookId : undefined,
          };
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
          worker.onmessage = ({ data }: MessageEvent<ImportWorkerResponse>) => {
            if (data.requestId !== request.requestId) return;
            if (data.type === 'IMPORT_SUCCESS' || data.type === 'DUPLICATE_DETECTED') resolve();
            if (data.type === 'IMPORT_ERROR') reject(new Error(data.message));
          };
          const fail = () => reject(new Error('Couldn’t prepare this EPUB. Please try again.'));
          worker.onerror = fail;
          worker.onmessageerror = fail;
          worker.postMessage(request, [buffer]);
        });
      } finally {
        worker.terminate();
      }
      if (!signal.aborted) {
        syncEngine.scheduleDebouncedSync(300);
        onOpen(bookId);
      }
    } catch (failure) {
      if (!signal.aborted) setError(failure instanceof Error ? failure.message : 'Couldn’t open this book.');
    } finally {
      if (operation.current === controller) operation.current = null;
      if (!signal.aborted) setOpening(undefined);
    }
  }

  if (!books.length) return null;
  return <section className="dogear-recommendations" aria-labelledby="recommendations-title">
    <header>
      <h2 id="recommendations-title">Recommended by Inglenook</h2>
      <details ref={menu}>
        <summary ref={onMenuMount} aria-label="Recommendation shelf options"><MoreHorizontal size={22} aria-hidden="true" /></summary>
        <button type="button" onClick={() => {
          onMove();
          if (menu.current) {
            menu.current.open = false;
            menu.current.querySelector('summary')?.focus();
          }
        }}>{bottom ? 'Move to top' : 'Move to bottom'}</button>
      </details>
    </header>
    <div className="dogear-recommended-books">
      {books.map((book) => <button className="dogear-recommendation" type="button" key={book.epub}
        disabled={Boolean(opening)} onClick={() => void open(book)}>
        {book.cover ? <img src={book.cover} alt="" /> : <span className="dogear-recommendation-cover"><BookOpen aria-hidden="true" /></span>}
        <strong>{book.title}</strong>
        <span>{book.author}</span>
      </button>)}
    </div>
    {opening && <p role="status">Adding this book to your library…</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
