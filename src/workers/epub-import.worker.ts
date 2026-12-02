/// <reference lib="webworker" />
import '../compat/polyfills';
import { EpubImportError, USER_FACING_ERROR_MESSAGES, type EpubErrorCode } from '../engine/errors';
import { importEpubBuffer, type ImportDuplicatePolicy } from '../engine/importer';

declare let self: DedicatedWorkerGlobalScope;

export type ImportWorkerRequest = {
  type: 'IMPORT_EPUB_BUFFER';
  requestId: string;
  userId: string;
  fileName: string;
  buffer: ArrayBuffer;
  duplicatePolicy?: ImportDuplicatePolicy;
  replaceTargetBookId?: string;
  cacheBookId?: string;
};

export type ImportWorkerResponse =
  | {
      type: 'IMPORT_PROGRESS';
      requestId: string;
      stage: 'hashing' | 'unpacking' | 'sanitizing' | 'indexing' | 'persisting';
      percent: number;
    }
  | {
      type: 'DUPLICATE_DETECTED';
      requestId: string;
      matchType: 'exact_hash' | 'fuzzy_metadata';
      existingBookId: string;
      existingTitle: string;
      fileHash: string;
    }
  | {
      type: 'IMPORT_SUCCESS';
      requestId: string;
      bookId: string;
      fileHash: string;
      totalLocations: number;
      title: string;
      author: string;
    }
  | {
      type: 'IMPORT_ERROR';
      requestId: string;
      code: EpubErrorCode;
      message: string;
    };

self.addEventListener('message', async (event: MessageEvent<ImportWorkerRequest>) => {
  const req = event.data;
  if (!req || req.type !== 'IMPORT_EPUB_BUFFER') return;

  const { requestId, userId, buffer, duplicatePolicy, replaceTargetBookId } = req;

  try {
    const result = await importEpubBuffer(buffer, {
      userId,
      duplicatePolicy,
      replaceTargetBookId,
      cacheBookId: req.cacheBookId,
      onProgress: (stage, percent) => {
        self.postMessage({
          type: 'IMPORT_PROGRESS',
          requestId,
          stage,
          percent,
        });
      },
    });

    if ('isDuplicate' in result) {
      self.postMessage({
        type: 'DUPLICATE_DETECTED',
        requestId,
        matchType: result.matchType,
        existingBookId: result.existingBookId,
        existingTitle: result.existingTitle,
        fileHash: result.fileHash,
      });
      return;
    }

    self.postMessage({
      type: 'IMPORT_SUCCESS',
      requestId,
      bookId: result.bookId,
      fileHash: result.fileHash,
      totalLocations: result.totalLocations,
      title: result.title,
      author: result.author,
    });
  } catch (err) {
    if (err instanceof EpubImportError) {
      self.postMessage({
        type: 'IMPORT_ERROR',
        requestId,
        code: err.code,
        message: err.message || USER_FACING_ERROR_MESSAGES[err.code],
      });
    } else {
      self.postMessage({
        type: 'IMPORT_ERROR',
        requestId,
        code: 'INVALID_ZIP',
        message: (err as Error).message || 'Failed to import book.',
      });
    }
  }
});
