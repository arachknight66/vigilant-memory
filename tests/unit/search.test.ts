import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/database';
import { BookSearchEngine, searchAllBooks } from '../../src/engine/search-engine';

describe('Offline Full-Text Search Engine (ADR-009)', () => {
  it('indexes book_search_chunks and returns accurate search hits with TextAnchor', async () => {
    const bookId = 'book-search-test';

    // Seed search chunks in IndexedDB
    await db.book_search_chunks.put({
      bookId,
      spineIndex: 0,
      chapterTitle: 'Chapter 1: Down the Rabbit Hole',
      blocks: [
        {
          blockIndex: 0,
          startCharOffset: 0,
          endCharOffset: 31,
          text: 'Chapter 1: Down the Rabbit Hole',
        },
        {
          blockIndex: 1,
          startCharOffset: 32,
          endCharOffset: 125,
          text: 'Alice was beginning to get very tired of sitting by her sister on the bank.',
        },
        {
          blockIndex: 2,
          startCharOffset: 126,
          endCharOffset: 250,
          text: 'Suddenly a White Rabbit with pink eyes ran close by her.',
        },
      ],
    });

    const engine = new BookSearchEngine(bookId);
    await engine.buildIndex();

    // Query 1: exact word "sister"
    const hits1 = engine.search('sister');
    expect(hits1.length).toBe(1);
    expect(hits1[0].matchedText.toLowerCase()).toBe('sister');
    expect(hits1[0].chapterTitle).toBe('Chapter 1: Down the Rabbit Hole');
    expect(hits1[0].excerpt).toContain('sister');
    expect(hits1[0].anchor.quote.exact).toBe('sister');

    // Query 2: prefix search "sudden"
    const hits2 = engine.search('sudden');
    expect(hits2.length).toBe(1);
    expect(hits2[0].matchedText.toLowerCase()).toContain('sudden');

    // Query 3: cross-library search
    const globalHits = await searchAllBooks('Rabbit');
    expect(globalHits.length).toBeGreaterThanOrEqual(1);
    expect(globalHits[0].matchedText.toLowerCase()).toBe('rabbit');
  });
});
