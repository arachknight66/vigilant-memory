import { expect, it, vi } from 'vitest';
import { createImportWorker } from '../../src/engine/import-queue';

it('serializes workers and releases the slot on termination or constructor failure', async () => {
  const factory = vi.fn(() => ({ terminate: vi.fn(), addEventListener: vi.fn() } as unknown as Worker));
  const first = await createImportWorker(undefined, factory);
  let secondStarted = false;
  const waiting = createImportWorker(undefined, factory).then(worker => { secondStarted = true; return worker; });
  await Promise.resolve();
  expect(secondStarted).toBe(false);
  first.terminate();
  const second = await waiting;
  expect(factory).toHaveBeenCalledTimes(2);
  second.terminate();
  await expect(createImportWorker(undefined, () => { throw new Error('unavailable'); })).rejects.toThrow('unavailable');
  const third = await createImportWorker(undefined, factory);
  third.terminate();
});
