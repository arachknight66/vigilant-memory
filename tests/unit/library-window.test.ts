import { describe, it, expect } from 'vitest';
import { shelfWindow } from '../../src/components/library/useShelfWindow';
describe('shelf window', () => {
  it('bounds a thousand rows with two viewport overscan', () => {
    const range = shelfWindow(1000, 250, 50000, 750);
    expect(range.start).toBe(194);
    expect(range.end).toBe(209);
    expect(range.end - range.start).toBeLessThan(20);
  });
  it('clamps beyond either edge', () => {
    expect(shelfWindow(2, 250, -500, 750)).toEqual({ start: 0, end: 2 });
    expect(shelfWindow(2, 250, 50000, 750)).toEqual({ start: 1, end: 2 });
  });
});

import { BookRepository } from '../../src/db/repositories/BookRepository';
import { db } from '../../src/db/database';
import type { LocalBookRecord } from '../../src/types/domain';
import { liveQuery } from 'dexie';

describe('lightweight reactive shelf', () => {
  it('discards chapter structures, position anchors, and blobs and observes metadata mutations', async () => {
    await db.books.clear();
    const book = { id: 'shelf-test', userId: 'local', title: 'Before', author: 'Author', series: null, seriesIndex: null,
      metadataOverrides: {}, readingStatus: 'unread', lastReadAt: null, updatedAt: '2026-01-01', deletedAt: null,
      cloudSyncStatus: 'local_only', epubStoragePath: null, spine: Array(1000).fill({ href: 'chapter' }), toc: [], locationMap: [],
      coverThumbnail: new TextEncoder().encode('cover').buffer, canonicalPosition: { progressPercentage: 42, anchor: { quote: { exact: 'not retained' } } },
    } as unknown as LocalBookRecord;
    await db.books.put(book);
    const snapshots: string[] = [];
    let resolveUpdated!: () => void;
    const updated = new Promise<void>(resolve => { resolveUpdated = resolve; });
    let resolveInitial!: () => void;
    const initial = new Promise<void>(resolve => { resolveInitial = resolve; });
    const subscription = liveQuery(() => BookRepository.getShelf()).subscribe(rows => {
      snapshots.push(rows[0]?.title);
      resolveInitial();
      if (rows[0]?.title === 'After') resolveUpdated();
    });
    try {
      await initial;
      const [summary] = await BookRepository.getShelf();
      expect(summary).not.toHaveProperty('spine');
      expect(summary).not.toHaveProperty('toc');
      expect(summary).not.toHaveProperty('locationMap');
      expect(summary).not.toHaveProperty('coverThumbnail');
      expect(summary.canonicalPosition).toEqual({ progressPercentage: 42 });
      const cover = await BookRepository.getCover(book.id);
      expect(cover).toBeInstanceOf(Blob);
      expect(cover?.size).toBe(5);
      await db.books.put({ ...book, title: 'After' });
      await updated;
      expect(snapshots).toEqual(['Before', 'After']);
      await db.books.put({ ...book, deletedAt: '2026-02-01' });
      expect(await BookRepository.getShelf()).toEqual([]);
    } finally { subscription.unsubscribe(); await db.books.clear(); }
  });
});
