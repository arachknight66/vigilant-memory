import type { SearchHit } from './search-engine';
import type { SearchWorkerRequest, SearchWorkerResponse } from './search-worker-runtime';

type Pending = { type: string; resolve: (response: SearchWorkerResponse) => void; reject: (error: Error) => void };
export class SearchClient {
  private worker: Worker;
  private nextId = 0;
  private pending = new Map<string, Pending>();
  private disposed = false;
  private failure?: Error;
  constructor(createWorker: () => Worker = () => new Worker('/workers/search.worker.js')) {
    this.worker = createWorker();
    this.worker.onmessage = (event: MessageEvent<SearchWorkerResponse>) => {
      const response = event.data;
      const pending = this.pending.get(response.requestId);
      if (!pending) return;
      this.pending.delete(response.requestId);
      if (response.type === 'SEARCH_ERROR') pending.reject(new Error(response.message));
      else pending.resolve(response);
    };
    this.worker.onerror = this.worker.onmessageerror = () => {
      this.failure = new Error('Search worker unavailable. Please retry.');
      for (const pending of this.pending.values()) pending.reject(this.failure);
      this.pending.clear();
    };
  }
  private request(request: SearchWorkerRequest & { requestId: string }): Promise<SearchWorkerResponse> {
    if (this.disposed) return Promise.reject(new Error('Search closed'));
    if (this.failure) return Promise.reject(this.failure);
    return new Promise((resolve, reject) => {
      this.pending.set(request.requestId, { type: request.type, resolve, reject });
      try { this.worker.postMessage(request); }
      catch (error) { this.pending.delete(request.requestId); reject(error); }
    });
  }
  async warmup(bookId: string): Promise<void> {
    await this.request({ type: 'WARMUP_BOOK_INDEX', requestId: String(++this.nextId), bookId });
  }
  async queryBook(bookId: string, query: string, limit = 40): Promise<SearchHit[]> {
    const response = await this.request({ type: 'QUERY_BOOK', requestId: String(++this.nextId), bookId, query, limit });
    return response.type === 'SEARCH_RESULTS' ? response.results : [];
  }
  cancel(includeWarmup = false): void {
    for (const [requestId, pending] of this.pending) {
      if (!includeWarmup && pending.type === 'WARMUP_BOOK_INDEX') continue;
      this.worker.postMessage({ type: 'CANCEL', requestId } satisfies SearchWorkerRequest);
      pending.reject(new DOMException('Search cancelled', 'AbortError'));
      this.pending.delete(requestId);
    }
  }
  dispose(): void {
    if (this.disposed) return;
    this.cancel(true);
    this.worker.postMessage({ type: 'RELEASE' } satisfies SearchWorkerRequest);
    this.worker.terminate();
    this.disposed = true;
  }
}
