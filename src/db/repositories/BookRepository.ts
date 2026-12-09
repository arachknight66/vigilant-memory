import { asBlob } from '../stored-bytes';
import { projectShelfBook, type ShelfBook } from '../../components/library/shelf-book';
import { db } from '../database';
import { getDefaultHlc } from '../../sync/hlc';
import type { LocalBookRecord, MetadataOverrides, ReadingStatus } from '../../types/domain';

export class BookRepository {
  public static async getShelf(userId: string = 'local', includeDeleted = false): Promise<ShelfBook[]> {
    const books: ShelfBook[] = [];
    await db.books.where('userId').equals(userId).each(book => {
      if (includeDeleted || !book.deletedAt) books.push(projectShelfBook(book));
    });
    return books;
  }

  public static async getCover(bookId: string): Promise<Blob | null> {
    const cover = (await db.books.get(bookId))?.coverThumbnail;
    return cover ? asBlob(cover, 'image/webp') : null;
  }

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

  public static async restore(bookId: string): Promise<void> {
    const book = await db.books.get(bookId);
    if (!book) return;

    const now = new Date().toISOString();
    const hlc = getDefaultHlc().now();

    await db.transaction('rw', [db.books, db.sync_outbox], async () => {
      await (db.books as any).where('id').equals(bookId).modify({
        deletedAt: null,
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

  public static async hardDelete(bookId: string): Promise<void> {
    const book = await db.books.get(bookId);
    if (!book) return;

    await db.transaction(
      'rw',
      [
        db.books,
        db.book_resources,
        db.book_search_chunks,
        db.device_reading_states,
        db.annotations,
        db.reading_sessions,
      ],
      async () => {
        await db.books.delete(bookId);
        await db.book_resources.where('bookId').equals(bookId).delete();
        await db.book_search_chunks.where('bookId').equals(bookId).delete();
        await db.device_reading_states.where('bookId').equals(bookId).delete();
        await db.annotations.where('bookId').equals(bookId).delete();
        await db.reading_sessions.where('bookId').equals(bookId).delete();
      },
    );
  }
}
