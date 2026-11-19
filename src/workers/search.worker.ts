/// <reference lib="webworker" />
import { BookSearchEngine, searchAllBooks, type SearchHit } from '../engine/search-engine';

declare let self: DedicatedWorkerGlobalScope;

const activeEngines = new Map<string, BookSearchEngine>();

export type SearchWorkerRequest =
  | { type: 'WARMUP_BOOK_INDEX'; bookId: string }
  | { type: 'QUERY_BOOK'; requestId: string; bookId: string; query: string; limit?: number }
  | { type: 'QUERY_LIBRARY'; requestId: string; query: string; limit?: number };

export type SearchWorkerResponse = {
  type: 'SEARCH_RESULTS';
  requestId: string;
  durationMs: number;
  results: SearchHit[];
};

self.addEventListener('message', async (event: MessageEvent<SearchWorkerRequest>) => {
  const req = event.data;
  if (!req) return;

  if (req.type === 'WARMUP_BOOK_INDEX') {
    if (!activeEngines.has(req.bookId)) {
      const engine = new BookSearchEngine(req.bookId);
      await engine.buildIndex();
      activeEngines.set(req.bookId, engine);
    }
    return;
  }

  if (req.type === 'QUERY_BOOK') {
    const start = performance.now();
    let engine = activeEngines.get(req.bookId);
    if (!engine) {
      engine = new BookSearchEngine(req.bookId);
      await engine.buildIndex();
      activeEngines.set(req.bookId, engine);
    }

    const results = engine.search(req.query, req.limit);
    const durationMs = Math.round(performance.now() - start);

    self.postMessage({
      type: 'SEARCH_RESULTS',
      requestId: req.requestId,
      durationMs,
      results,
    } satisfies SearchWorkerResponse);
    return;
  }

  if (req.type === 'QUERY_LIBRARY') {
    const start = performance.now();
    const results = await searchAllBooks(req.query, req.limit);
    const durationMs = Math.round(performance.now() - start);

    self.postMessage({
      type: 'SEARCH_RESULTS',
      requestId: req.requestId,
      durationMs,
      results,
    } satisfies SearchWorkerResponse);
  }
});
