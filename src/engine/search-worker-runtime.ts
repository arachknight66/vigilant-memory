import { BookSearchEngine, searchAllBooks, type SearchHit } from './search-engine';

export type SearchWorkerRequest =
  | { type: 'WARMUP_BOOK_INDEX'; requestId: string; bookId: string }
  | { type: 'QUERY_BOOK'; requestId: string; bookId: string; query: string; limit?: number }
  | { type: 'QUERY_LIBRARY'; requestId: string; query: string; limit?: number }
  | { type: 'CANCEL'; requestId: string }
  | { type: 'RELEASE' };
export type SearchWorkerResponse =
  | { type: 'SEARCH_READY'; requestId: string }
  | { type: 'SEARCH_RESULTS'; requestId: string; durationMs: number; results: SearchHit[] }
  | { type: 'SEARCH_ERROR'; requestId: string; message: string };
type Engine = Pick<BookSearchEngine, 'buildIndex' | 'search'>;

/** Owns exactly one book index; cancelled work can never publish a response. */
export class SearchWorkerRuntime {
  private active?: { bookId: string; engine: Engine; ready: Promise<void> };
  private requests = new Map<string, AbortController>();
  constructor(
    private send: (response: SearchWorkerResponse) => void,
    private create: (bookId: string) => Engine = bookId => new BookSearchEngine(bookId),
  ) {}
  async handle(request: SearchWorkerRequest): Promise<void> {
    if (request.type === 'CANCEL') { this.requests.get(request.requestId)?.abort(); return; }
    if (request.type === 'RELEASE') {
      for (const controller of this.requests.values()) controller.abort();
      this.active = undefined;
      return;
    }
    const controller = new AbortController();
    this.requests.get(request.requestId)?.abort();
    this.requests.set(request.requestId, controller);
    const start = performance.now();
    let requestedIndex: typeof this.active;
    try {
      let results: SearchHit[] = [];
      if (request.type === 'QUERY_LIBRARY') {
        results = await searchAllBooks(request.query, request.limit, controller.signal);
      } else {
        if (this.active?.bookId !== request.bookId) {
          // Switching books invalidates any pending work for the previous book.
          for (const [id, pending] of this.requests) if (id !== request.requestId) pending.abort();
          const engine = this.create(request.bookId);
          this.active = { bookId: request.bookId, engine, ready: engine.buildIndex() };
        }
        const active = this.active;
        requestedIndex = active;
        await active.ready;
        if (controller.signal.aborted || this.active !== active) return;
        if (request.type === 'WARMUP_BOOK_INDEX') {
          this.send({ type: 'SEARCH_READY', requestId: request.requestId });
          return;
        }
        results = active.engine.search(request.query, request.limit);
      }
      if (!controller.signal.aborted) this.send({ type: 'SEARCH_RESULTS', requestId: request.requestId, results, durationMs: Math.round(performance.now() - start) });
    } catch (error) {
      if (requestedIndex && this.active === requestedIndex) this.active = undefined;
      if (!controller.signal.aborted) this.send({ type: 'SEARCH_ERROR', requestId: request.requestId, message: error instanceof Error ? error.message : 'Search unavailable' });
    } finally {
      if (this.requests.get(request.requestId) === controller) this.requests.delete(request.requestId);
    }
  }
}
