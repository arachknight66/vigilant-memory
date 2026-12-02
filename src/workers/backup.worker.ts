/// <reference lib="webworker" />
import '../compat/polyfills';
import { BackupRestoreService } from '../db/backup';

declare const self: DedicatedWorkerGlobalScope;
export type BackupRequest =
  | { type: 'EXPORT_JSON' | 'EXPORT_ZIP'; userId: string }
  | { type: 'RESTORE'; buffer: ArrayBuffer };
export type BackupResult =
  | { type: 'EXPORT'; blob: Blob }
  | { type: 'RESTORE'; stats: { restoredBooks: number; restoredAnnotations: number; restoredVocabulary: number } };

self.onmessage = async ({ data }: MessageEvent<BackupRequest>) => {
  try {
    let result: BackupResult;
    if (data.type === 'RESTORE') {
      result = { type: 'RESTORE', stats: await BackupRestoreService.restoreBackup(data.buffer) };
    } else {
      const blob = data.type === 'EXPORT_JSON'
        ? new Blob([await BackupRestoreService.exportJsonSnapshot(data.userId)], { type: 'application/json' })
        : await BackupRestoreService.exportFullZipBlob(data.userId);
      result = { type: 'EXPORT', blob };
    }
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Backup failed. Please try again.' });
  }
};
