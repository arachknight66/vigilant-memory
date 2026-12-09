import { blobToStoredBytes, toStoredBytes } from '../db/stored-bytes';
import { db } from '../db/database';
import {
  CHARS_PER_LOCATION,
  type BookResourceRecord,
  type BookSearchChunkRecord,
  type LocalBookRecord,
  type SpineLocationEntry,
  type TextAnchor,
} from '../types/domain';
import { computeFileHashAndBookId } from './identity';
import { indexSpineChapter } from './indexer';
import { getOpfPath, parseOpf } from './opf-parser';
import { guessMediaType } from './paths';
import { sanitizeCss, sanitizeXhtml } from './sanitizer';
import { deobfuscateFont, inspectEncryption, unzipEpub } from './unpacker';
import { getDefaultHlc } from '../sync/hlc';

export type ImportDuplicatePolicy = 'detect' | 'exact_only' | 'replace_existing' | 'import_separate';

export interface ImportOptions {
  userId?: string;
  duplicatePolicy?: ImportDuplicatePolicy;
  replaceTargetBookId?: string;
  cacheBookId?: string;
  onProgress?: (stage: 'hashing' | 'unpacking' | 'sanitizing' | 'indexing' | 'persisting', percent: number) => void;
}

export interface ImportSuccessResult {
  bookId: string;
  fileHash: string;
  title: string;
  author: string;
  totalLocations: number;
  totalChars: number;
}

export interface ImportDuplicateResult {
  isDuplicate: true;
  matchType: 'exact_hash' | 'fuzzy_metadata';
  existingBookId: string;
  existingTitle: string;
  fileHash: string;
}

export type ImportResult = ImportSuccessResult | ImportDuplicateResult;

/**
 * Full EPUB Import pipeline (ADR-001 through ADR-009).
 * Unpacks, sanitizes, indexes, and atomically persists to IndexedDB.
 */
export async function importEpubBuffer(
  buffer: ArrayBuffer | Uint8Array,
  options: ImportOptions = {},
): Promise<ImportResult> {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const userId = options.userId || 'local';
  const { cacheBookId } = options;
  const duplicatePolicy = options.duplicatePolicy || 'detect';

  // 1. Compute SHA-256 and deterministic UUID v5 bookId
  options.onProgress?.('hashing', 10);
  const { fileHash, bookId: computedBookId } = await computeFileHashAndBookId(bytes);
  const bookId =
    cacheBookId || options.replaceTargetBookId ||
    (duplicatePolicy === 'import_separate' ? crypto.randomUUID() : computedBookId);

  const verifyCloudBook = async () => {
    const book = await db.books.get(bookId);
    if (!book || book.userId !== userId || book.deletedAt || book.fileHash !== fileHash) {
      throw new Error('The downloaded EPUB does not match this library entry.');
    }
  };
  if (cacheBookId) await verifyCloudBook();

  // 2. Exact duplicate detection (ADR-006, scoped per user)
  if (!cacheBookId && (duplicatePolicy === 'detect' || duplicatePolicy === 'exact_only')) {
    const existingExact = await db.books.get(bookId);
    if (existingExact && existingExact.userId === userId && !existingExact.deletedAt) {
      if (userId !== 'local' && !existingExact.epubStoragePath) {
        await db.pending_uploads.put({
          bookId, userId, blob: toStoredBytes(bytes),
          createdAt: new Date().toISOString(), retryCount: 0,
        });
      }
      return {
        isDuplicate: true,
        matchType: 'exact_hash',
        existingBookId: existingExact.id,
        existingTitle: existingExact.title,
        fileHash,
      };
    }
  }

  // 3. Unpack archive with decompression bomb & zip-slip protection
  options.onProgress?.('unpacking', 25);
  const entries = unzipEpub(bytes);

  // 4. DRM inspection & font de-obfuscation
  const obfuscatedFonts = inspectEncryption(entries);

  // 5. Parse container.xml and OPF
  const opfPath = getOpfPath(entries);
  const packageDoc = parseOpf(entries, opfPath);

  // De-obfuscate fonts if declared in encryption.xml
  if (obfuscatedFonts.length > 0 && packageDoc.metadata.uniqueIdentifier) {
    for (const obFont of obfuscatedFonts) {
      const fontBytes = entries.get(obFont.path);
      if (fontBytes) {
        const cleanedFont = await deobfuscateFont(fontBytes, obFont.algorithm, packageDoc.metadata.uniqueIdentifier);
        entries.set(obFont.path, cleanedFont);
      }
    }
  }

  // 6. Fuzzy metadata duplicate detection (ADR-006)
  if (!cacheBookId && duplicatePolicy === 'detect') {
    const allBooks = await db.books.where('userId').equals(userId).toArray();
    const existingFuzzy = allBooks.find((b) => {
      if (b.deletedAt) return false;
      if (b.opfIdentifier && packageDoc.metadata.opfIdentifier && b.opfIdentifier === packageDoc.metadata.opfIdentifier) {
        return true;
      }
      const normOld = `${b.title.trim().toLowerCase()}|${b.author.trim().toLowerCase()}`;
      const normNew = `${packageDoc.metadata.title.trim().toLowerCase()}|${packageDoc.metadata.author.trim().toLowerCase()}`;
      return normOld === normNew;
    });

    if (existingFuzzy && existingFuzzy.id !== bookId) {
      return {
        isDuplicate: true,
        matchType: 'fuzzy_metadata',
        existingBookId: existingFuzzy.id,
        existingTitle: existingFuzzy.title,
        fileHash,
      };
    }
  }

  // 7. Sanitize chapters & stylesheets, compute Global Locations & search chunks
  options.onProgress?.('sanitizing', 45);
  const resourcesToPersist: BookResourceRecord[] = [];
  const searchChunksToPersist: BookSearchChunkRecord[] = [];
  const locationEntries: SpineLocationEntry[] = [];

  let cumulativeChars = 0;

  for (let i = 0; i < packageDoc.spine.length; i++) {
    const spineItem = packageDoc.spine[i];
    const rawChapter = entries.get(spineItem.href);
    if (!rawChapter) continue;

    // Canonical XHTML sanitization & text-node normalization (ADR-004)
    const { doc, bytes: cleanBytes } = sanitizeXhtml(rawChapter);
    entries.set(spineItem.href, cleanBytes);

    // Find chapter title from TOC if available
    const tocEntry = packageDoc.toc.find((t) => t.spineIndex === i);
    const chapterTitle = tocEntry?.label || `Chapter ${i + 1}`;

    // Index locations and extract search chunks (ADR-005, ADR-009)
    const { locationEntry, searchChunk, charLength } = indexSpineChapter(
      doc,
      spineItem,
      cumulativeChars,
      bookId,
      chapterTitle,
    );

    locationEntries.push(locationEntry);
    searchChunksToPersist.push(searchChunk);
    cumulativeChars += charLength;
  }

  options.onProgress?.('indexing', 75);

  // Sanitize CSS stylesheets
  for (const [path, data] of entries.entries()) {
    const mediaType = guessMediaType(path);
    if (mediaType === 'text/css') {
      const rawCss = new TextDecoder('utf-8').decode(data);
      const cleanCss = sanitizeCss(rawCss);
      const cleanBytes = new TextEncoder().encode(cleanCss);
      entries.set(path, cleanBytes);
    }
  }

  // Collect all unpacked entries for IndexedDB book_resources (ADR-003)
  for (const [path, data] of entries.entries()) {
    resourcesToPersist.push({
      bookId,
      path,
      mediaType: guessMediaType(path),
      data,
      byteLength: data.byteLength,
    });
  }

  // 8. Generate Cover Thumbnail WebP (OffscreenCanvas with fallback)
  let coverThumbnailBlob: Blob | null = null;
  if (packageDoc.coverPath && entries.has(packageDoc.coverPath)) {
    const coverBytes = entries.get(packageDoc.coverPath)!;
    coverThumbnailBlob = await createCoverThumbnail(coverBytes, packageDoc.coverPath);
  }

  // 9. Initial Canonical Position
  const firstSpine = packageDoc.spine[0];
  const initialAnchor: TextAnchor = {
    cfi: `epubcfi(/6/2[${firstSpine?.idref || 'start'}]!/4/2/1:0)`,
    spineIndex: 0,
    startCharOffset: 0,
    endCharOffset: 0,
    quote: { exact: '', prefix: '', suffix: '' },
  };

  const now = new Date().toISOString();
  const hlc = getDefaultHlc().now();
  const totalLocations = Math.max(1, Math.ceil(cumulativeChars / CHARS_PER_LOCATION));

  const bookRecord: LocalBookRecord = {
    id: bookId,
    userId,
    fileHash,
    fileSize: bytes.byteLength,
    opfIdentifier: packageDoc.metadata.opfIdentifier,
    title: packageDoc.metadata.title,
    author: packageDoc.metadata.author,
    language: packageDoc.metadata.language,
    publisher: packageDoc.metadata.publisher,
    description: packageDoc.metadata.description,
    publishedDate: packageDoc.metadata.publishedDate,
    series: packageDoc.metadata.series,
    seriesIndex: packageDoc.metadata.seriesIndex,
    metadataOverrides: {},
    readingStatus: 'unread',
    totalChars: cumulativeChars,
    totalLocations,
    spine: packageDoc.spine,
    toc: packageDoc.toc,
    locationMap: locationEntries,
    canonicalPosition: {
      anchor: initialAnchor,
      globalLocation: 1,
      progressPercentage: 0,
      chapterTitle: packageDoc.toc[0]?.label || 'Start',
      deviceId: getDefaultHlc().deviceId,
      deviceName: 'This Device',
      updatedAt: now,
      hlc,
    },
    coverThumbnail: coverThumbnailBlob ? await blobToStoredBytes(coverThumbnailBlob) : null,
    coverStoragePath: null,
    epubStoragePath: null,
    isDownloaded: true,
    cloudSyncStatus: userId === 'local' ? 'local_only' : 'pending_upload',
    lastReadAt: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    hlc,
  };

  // 10. Persist atomically to IndexedDB
  options.onProgress?.('persisting', 90);
  await db.transaction(
    'rw',
    [db.books, db.book_resources, db.book_search_chunks, db.pending_uploads, db.sync_outbox],
    async () => {
      if (cacheBookId) {
        await verifyCloudBook();
        await db.book_resources.where('bookId').equals(bookId).delete();
        await db.book_search_chunks.where('bookId').equals(bookId).delete();
        await db.book_resources.bulkPut(resourcesToPersist);
        await db.book_search_chunks.bulkPut(searchChunksToPersist);
        await db.books.where('id').equals(bookId).modify((book) => { book.isDownloaded = true; });
        return;
      }

      // If replacing existing book edition, clean up previous book_resources
      if (options.replaceTargetBookId) {
        await db.book_resources.where('bookId').equals(options.replaceTargetBookId).delete();
        await db.book_search_chunks.where('bookId').equals(options.replaceTargetBookId).delete();
      }

      await db.books.put(bookRecord);
      await db.book_resources.bulkPut(resourcesToPersist);
      await db.book_search_chunks.bulkPut(searchChunksToPersist);

      if (userId !== 'local') {
        await db.pending_uploads.put({
          bookId,
          userId,
          blob: toStoredBytes(bytes),
          createdAt: now,
          retryCount: 0,
        });

        await db.sync_outbox.put({
          entityType: 'books',
          entityId: bookId,
          hlc,
          createdAt: now,
        });
      }
    },
  );

  options.onProgress?.('persisting', 100);

  return {
    bookId,
    fileHash,
    title: packageDoc.metadata.title,
    author: packageDoc.metadata.author,
    totalLocations,
    totalChars: cumulativeChars,
  };
}

async function createCoverThumbnail(coverBytes: Uint8Array, coverPath: string): Promise<Blob> {
  const mime = guessMediaType(coverPath);
  const rawBlob = new Blob([coverBytes as BlobPart], { type: mime });

  // Use OffscreenCanvas / createImageBitmap if available
  if (typeof createImageBitmap === 'function' && typeof OffscreenCanvas !== 'undefined') {
    try {
      const bmp = await createImageBitmap(rawBlob);
      const MAX_W = 400;
      const MAX_H = 600;
      let targetW = bmp.width;
      let targetH = bmp.height;

      if (targetW > MAX_W || targetH > MAX_H) {
        const ratio = Math.min(MAX_W / targetW, MAX_H / targetH);
        targetW = Math.round(targetW * ratio);
        targetH = Math.round(targetH * ratio);
      }

      const canvas = new OffscreenCanvas(targetW, targetH);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bmp, 0, 0, targetW, targetH);
        return await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 });
      }
    } catch {
      // fallback to rawBlob
    }
  }

  return rawBlob;
}
