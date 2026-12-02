import type { BackupRequest, BackupResult } from '../workers/backup.worker';

/** One dedicated worker per operation; no large archive bytes are parsed on the UI thread. */
export class BackupClient {
  private worker?: Worker;
  private reject?: (error: Error) => void;
  constructor(private createWorker = () => new Worker('/workers/backup.worker.js')) {}

  run(request: BackupRequest): Promise<BackupResult> {
    this.dispose();
    return new Promise((resolve, reject) => {
      try {
        const worker = this.createWorker();
        this.worker = worker;
        this.reject = reject;
        const finish = () => { worker.terminate(); this.worker = undefined; this.reject = undefined; };
        worker.onmessage = ({ data }: MessageEvent<{ result?: BackupResult; error?: string }>) => {
          finish();
          if (data.error) reject(new Error(data.error));
          else if (data.result) resolve(data.result);
          else reject(new Error('Could not read the backup response.'));
        };
        worker.onerror = worker.onmessageerror = () => { finish(); reject(new Error('Backup worker failed. Please try again.')); };
        worker.postMessage(request, request.type === 'RESTORE' ? [request.buffer] : []);
      } catch (error) {
        this.worker?.terminate();
        this.worker = undefined;
        this.reject = undefined;
        reject(error);
      }
    });
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = undefined;
    this.reject?.(new Error('Backup cancelled.'));
    this.reject = undefined;
  }
}
