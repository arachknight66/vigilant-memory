import { describe, it, expect, vi } from 'vitest';
import { SearchWorkerRuntime } from '../../src/engine/search-worker-runtime';

describe('search worker lifetime', () => {
  it('shares an in-flight index and suppresses cancelled responses', async () => {
    let finish!: () => void;
    const buildIndex = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    const send = vi.fn();
    const runtime = new SearchWorkerRuntime(send, () => ({ buildIndex, search: () => [] }));
    const first = runtime.handle({ type: 'WARMUP_BOOK_INDEX', requestId: 'warm', bookId: 'a' });
    const second = runtime.handle({ type: 'QUERY_BOOK', requestId: 'query', bookId: 'a', query: 'hello' });
    await runtime.handle({ type: 'CANCEL', requestId: 'query' });
    finish();
    await Promise.all([first, second]);
    expect(buildIndex).toHaveBeenCalledTimes(1);
    expect(send.mock.calls.map(([message]) => message.type)).toEqual(['SEARCH_READY']);
  });

  it('discards old books and reports recoverable build failures', async () => {
    const send = vi.fn();
    const create = vi.fn((bookId: string) => ({ buildIndex: async () => { if (bookId === 'broken') throw new Error('unavailable'); }, search: () => [] }));
    const runtime = new SearchWorkerRuntime(send, create);
    for (const bookId of ['a', 'b', 'a', 'broken']) {
      await runtime.handle({ type: 'WARMUP_BOOK_INDEX', requestId: bookId, bookId });
    }
    expect(create).toHaveBeenCalledTimes(4);
    expect(send.mock.calls.at(-1)?.[0]).toMatchObject({ type: 'SEARCH_ERROR', requestId: 'broken', message: 'unavailable' });
  });
  it('releases a pending book without publishing a stale ready response', async () => {
    let finish!: () => void;
    const send = vi.fn();
    const runtime = new SearchWorkerRuntime(send, () => ({
      buildIndex: () => new Promise<void>(resolve => { finish = resolve; }), search: () => [],
    }));
    const ready = runtime.handle({ type: 'WARMUP_BOOK_INDEX', requestId: 'warm', bookId: 'a' });
    await runtime.handle({ type: 'RELEASE' });
    finish();
    await ready;
    expect(send).not.toHaveBeenCalled();
  });

});
