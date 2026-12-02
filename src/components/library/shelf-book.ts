import type { LocalBookRecord } from '../../types/domain';

/** Only the metadata needed by the shelf; never retains chapter maps or cover blobs. */
export type ShelfBook = Pick<LocalBookRecord, 'id' | 'userId' | 'createdAt' | 'fileSize' | 'isDownloaded' | 'title' | 'author' | 'series' | 'seriesIndex' | 'metadataOverrides' | 'readingStatus' | 'lastReadAt' | 'updatedAt' | 'deletedAt' | 'cloudSyncStatus' | 'epubStoragePath'> & {
  canonicalPosition: { progressPercentage: number } | null;
};
export function projectShelfBook(book: LocalBookRecord): ShelfBook {
  const { id, userId, createdAt, fileSize, isDownloaded, title, author, series, seriesIndex, metadataOverrides, readingStatus, lastReadAt, updatedAt, deletedAt, cloudSyncStatus, epubStoragePath } = book;
  return { id, userId, createdAt, fileSize, isDownloaded, title, author, series, seriesIndex, metadataOverrides, readingStatus, lastReadAt, updatedAt, deletedAt, cloudSyncStatus, epubStoragePath,
    canonicalPosition: book.canonicalPosition ? { progressPercentage: book.canonicalPosition.progressPercentage } : null };
}
