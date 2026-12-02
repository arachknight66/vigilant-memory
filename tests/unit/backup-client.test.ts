import { expect, it, vi } from 'vitest';
import { BackupClient } from '../../src/db/backup-client';

it('terminates on failure and rejects a cancelled backup instead of retaining the worker', async () => {
  const worker = { postMessage: vi.fn(), terminate: vi.fn(), onmessage: null, onerror: null, onmessageerror: null };
  const client = new BackupClient(() => worker as unknown as Worker);
  const result = client.run({ type: 'EXPORT_JSON', userId: 'local' });
  const rejected = expect(result).rejects.toThrow('cancelled');
  client.dispose();
  await rejected;
  expect(worker.terminate).toHaveBeenCalledOnce();
});
