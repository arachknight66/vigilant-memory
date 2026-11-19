import { db } from '../database';
import { getDefaultHlc } from '../../sync/hlc';
import type { LocalBookRecord, MetadataOverrides, ReadingStatus } from '../../types/domain';

export class BookRepository {
  public static async getById(bookId: string): Promise<LocalBookRecord | undefined> {
    return db.books.get(bookId);
  }

  public static async getAll(userId: string = 'local'): Promise<LocalBookRecord[]> {
    return db.books
      .where('userId')
      .equals(userId)
      .filter((b) => !b.deletedAt)
      .reverse()
      .sortBy('updatedAt');
  }

  public static async updateReadingStatus(bookId: string, status: ReadingStatus): Promise<void> {
    const book = await db.books.get(bookId);
    if (!book) return;

    const now = new Date().toISOString();
    const hlc = getDefaultHlc().now();

    await db.transaction('rw', [db.books, db.sync_outbox], async () => {
      await (db.books as any).where('id').equals(bookId).modify({
        readingStatus: status,
        updatedAt: now,
        hlc,
      });

      if (book.userId !== 'local') {
        await db.sync_outbox.put({
          entityType: 'books',
          entityId: bookId,
          hlc,
          createdAt: now,
        });
      }
    });
  }

  public static async updateMetadataOverrides(
    bookId: string,
    overrides: MetadataOverrides,
  ): Promise<void> {
    const book = await db.books.get(bookId);
    if (!book) return;

    const now = new Date().toISOString();
    const hlc = getDefaultHlc().now();

    await db.transaction('rw', [db.books, db.sync_outbox], async () => {
      await (db.books as any).where('id').equals(bookId).modify({
        metadataOverrides: { ...book.metadataOverrides, ...overrides },
        updatedAt: now,
        hlc,
      });

      if (book.userId !== 'local') {
        await db.sync_outbox.put({
          entityType: 'books',
          entityId: bookId,
          hlc,
          createdAt: now,
        });
      }
    });
  }

  public static async softDelete(bookId: string): Promise<void> {
    const book = await db.books.get(bookId);
    if (!book) return;

    const now = new Date().toISOString();
    const hlc = getDefaultHlc().now();

    await db.transaction('rw', [db.books, db.sync_outbox], async () => {
      await (db.books as any).where('id').equals(bookId).modify({
        deletedAt: now,
        updatedAt: now,
        hlc,
      });

      if (book.userId !== 'local') {
        await db.sync_outbox.put({
          entityType: 'books',
          entityId: bookId,
          hlc,
          createdAt: now,
        });
      }
    });
  }
}
