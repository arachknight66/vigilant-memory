import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/database';
import { searchAllBooks } from '../../src/engine/search-engine';

describe('bounded library search', () => {
  it('continues across keyset batches without skipping chapter keys', async () => {
    await db.book_search_chunks.bulkPut(Array.from({ length: 19 }, (_, spineIndex) => ({
      bookId: 'a', spineIndex, chapterTitle: `Chapter ${spineIndex}`,
      blocks: [{ blockIndex: 0, startCharOffset: 42, endCharOffset: 48, text: 'needle' }],
    })));
    const hits = await searchAllBooks('needle', 19);
    expect(hits.map(hit => hit.spineIndex)).toEqual(Array.from({ length: 19 }, (_, i) => i));
    expect(hits[18].anchor.startCharOffset).toBe(42);
  });
  it('does not scan an already cancelled library query', async () => {
    const controller = new AbortController();
    controller.abort();
    expect(await searchAllBooks('needle', 30, controller.signal)).toEqual([]);
  });
});
