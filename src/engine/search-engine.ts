import MiniSearch from 'minisearch';
import { db } from '../db/database';
import type { TextAnchor } from '../types/domain';

export interface SearchDoc {
  id: string; // `${spineIndex}:${blockIndex}`
  spineIndex: number;
  blockIndex: number;
  chapterTitle: string;
  startCharOffset: number;
  endCharOffset: number;
  text: string;
}

export interface SearchHit {
  bookId: string;
  spineIndex: number;
  chapterTitle: string;
  excerpt: string;
  matchedText: string;
  anchor: TextAnchor;
}

export class BookSearchEngine {
  private miniSearch: MiniSearch<SearchDoc>;
  public readonly bookId: string;

  constructor(bookId: string) {
    this.bookId = bookId;
    this.miniSearch = new MiniSearch<SearchDoc>({
      fields: ['text'],
      storeFields: ['spineIndex', 'blockIndex', 'chapterTitle', 'startCharOffset', 'endCharOffset', 'text'],
      searchOptions: {
        boost: { text: 1 },
        prefix: true,
        fuzzy: 0.2,
      },
    });
  }

  /**
   * Builds the in-memory MiniSearch index from book_search_chunks in IndexedDB (ADR-009).
   */
  public async buildIndex(): Promise<void> {
    this.miniSearch.removeAll();
    await db.book_search_chunks.where('bookId').equals(this.bookId).each(chunk => {
      for (const block of chunk.blocks) {
        this.miniSearch.add({
          id: `${chunk.spineIndex}:${block.blockIndex}`,
          spineIndex: chunk.spineIndex,
          blockIndex: block.blockIndex,
          chapterTitle: chunk.chapterTitle,
          startCharOffset: block.startCharOffset,
          endCharOffset: block.endCharOffset,
          text: block.text,
        });
      }
    });
  }

  /**
   * Executes a full-text search against the in-memory index.
   */
  public search(query: string, limit: number = 50): SearchHit[] {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const rawHits = this.miniSearch.search(trimmed);
    const hits: SearchHit[] = [];

    const lowerQuery = trimmed.toLowerCase();

    for (let i = 0; i < Math.min(rawHits.length, limit); i++) {
      const hit = rawHits[i];
      const text = hit.text as string;
      const lowerText = text.toLowerCase();
      const matchIdx = lowerText.indexOf(lowerQuery);

      const matchStart = matchIdx !== -1 ? matchIdx : 0;
      const matchEnd = matchIdx !== -1 ? matchIdx + trimmed.length : Math.min(trimmed.length, text.length);
      const matchedText = text.slice(matchStart, matchEnd) || trimmed;

      // Extract excerpt (±60 characters around match)
      const excerptStart = Math.max(0, matchStart - 60);
      const excerptEnd = Math.min(text.length, matchEnd + 60);
      const prefixEllipsis = excerptStart > 0 ? '…' : '';
      const suffixEllipsis = excerptEnd < text.length ? '…' : '';
      const excerpt = `${prefixEllipsis}${text.slice(excerptStart, excerptEnd)}${suffixEllipsis}`;

      const blockStart = hit.startCharOffset as number;
      const hitStartChar = blockStart + matchStart;
      const hitEndChar = blockStart + matchEnd;

      const prefix = text.slice(Math.max(0, matchStart - 32), matchStart);
      const suffix = text.slice(matchEnd, matchEnd + 32);

      const anchor: TextAnchor = {
        cfi: `epubcfi(/6/${2 * (hit.spineIndex + 1)}!/4/2:0)`,
        spineIndex: hit.spineIndex as number,
        startCharOffset: hitStartChar,
        endCharOffset: hitEndChar,
        quote: {
          exact: matchedText,
          prefix,
          suffix,
        },
      };

      hits.push({
        bookId: this.bookId,
        spineIndex: hit.spineIndex as number,
        chapterTitle: hit.chapterTitle as string,
        excerpt,
        matchedText,
        anchor,
      });
    }

    return hits;
  }
}

/**
 * Cross-library streaming search across all downloaded books.
 */
export async function searchAllBooks(query: string, limit: number = 30, signal?: AbortSignal): Promise<SearchHit[]> {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];

  const hits: SearchHit[] = [];
  const resultLimit = Math.max(0, Math.min(100, Math.floor(limit)));
  if (!resultLimit) return hits;
  // Keyset paging bounds retained rows, without OFFSET rescans or a library-wide array.
  let lastKey: [string, number] | undefined;
  let scanned = 0;
  while (!signal?.aborted) {
    const collection = lastKey
      ? db.book_search_chunks.where('[bookId+spineIndex]').above(lastKey)
      : db.book_search_chunks.orderBy('[bookId+spineIndex]');
    const chunks = await collection.limit(8).toArray();
    if (signal?.aborted || chunks.length === 0) break;
    for (const chunk of chunks) {
      for (const block of chunk.blocks) {
        if (++scanned % 64 === 0) {
          await new Promise<void>(resolve => setTimeout(resolve, 0));
          if (signal?.aborted) return [];
        }
        const lower = block.text.toLowerCase();
        const matchIdx = lower.indexOf(trimmed);
        if (matchIdx !== -1) {
          const matchedText = block.text.slice(matchIdx, matchIdx + trimmed.length);
          const excerptStart = Math.max(0, matchIdx - 50);
          const excerptEnd = Math.min(block.text.length, matchIdx + trimmed.length + 50);
          const excerpt = block.text.slice(excerptStart, excerptEnd);

          hits.push({
            bookId: chunk.bookId,
            spineIndex: chunk.spineIndex,
            chapterTitle: chunk.chapterTitle,
            excerpt: `…${excerpt}…`,
            matchedText,
            anchor: {
              cfi: `epubcfi(/6/${2 * (chunk.spineIndex + 1)}!/4/2:0)`,
              spineIndex: chunk.spineIndex,
              startCharOffset: block.startCharOffset + matchIdx,
              endCharOffset: block.startCharOffset + matchIdx + trimmed.length,
              quote: {
                exact: matchedText,
                prefix: block.text.slice(Math.max(0, matchIdx - 32), matchIdx),
                suffix: block.text.slice(matchIdx + trimmed.length, matchIdx + trimmed.length + 32),
              },
            },
          });

          if (hits.length >= resultLimit) return hits;
        }
      }
    }
    const last = chunks[chunks.length - 1];
    lastKey = [last.bookId, last.spineIndex];
    // Let the worker receive cancellation between batches.
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  }
  return hits;
}
