import { describe, it, expect, vi } from 'vitest';
import { SearchClient } from '../../src/engine/search-client';

class WorkerStub {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  onmessageerror: (() => void) | null = null;
  messages: { type: string; requestId?: string }[] = [];
  postMessage(message: { type: string; requestId?: string }) { this.messages.push(message); }
  terminate = vi.fn();
  reply(data: unknown) { this.onmessage?.({ data } as MessageEvent); }
}
describe('search client', () => {
  it('matches replies by request ID and rejects cancelled requests', async () => {
    const worker = new WorkerStub();
    const client = new SearchClient(() => worker as unknown as Worker);
    const pending = client.queryBook('a', 'word');
    const rejection = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    client.cancel();
    worker.reply({ type: 'SEARCH_RESULTS', requestId: worker.messages[0].requestId, results: [] });
    await rejection;
    client.dispose();
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });
  it('surfaces worker failures and releases memory on disposal', async () => {
    const worker = new WorkerStub();
    const client = new SearchClient(() => worker as unknown as Worker);
    const ready = client.warmup('a');
    const rejection = expect(ready).rejects.toThrow('Search worker unavailable');
    worker.onerror?.();
    await rejection;
    client.dispose();
    expect(worker.messages.at(-1)).toEqual({ type: 'RELEASE' });
  });
  it('keeps shared warmup alive when an obsolete query is cancelled', async () => {
    const worker = new WorkerStub();
    const client = new SearchClient(() => worker as unknown as Worker);
    const ready = client.warmup('a');
    const query = client.queryBook('a', 'old');
    const rejected = expect(query).rejects.toMatchObject({ name: 'AbortError' });
    client.cancel();
    worker.reply({ type: 'SEARCH_READY', requestId: worker.messages[0].requestId });
    await ready;
    await rejected;
    client.dispose();
  });

});
