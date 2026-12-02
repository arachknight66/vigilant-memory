let queue: Promise<void> = Promise.resolve();

/** One import worker across downloads, recommendations, duplicate resolution and file picking. */
export async function createImportWorker(
  signal?: AbortSignal,
  factory: () => Worker = () => new Worker('/workers/epub-import.worker.js'),
): Promise<Worker> {
  let release!: () => void;
  const previous = queue;
  queue = new Promise<void>(resolve => { release = resolve; });
  await previous;
  try {
    signal?.throwIfAborted();
    const worker = factory();
    const terminate = worker.terminate.bind(worker);
    const cleanup = () => {
      signal?.removeEventListener('abort', abort);
      release();
    };
    const abort = () => worker.terminate();
    worker.terminate = () => { terminate(); cleanup(); };
    worker.addEventListener('error', cleanup, { once: true });
    worker.addEventListener('messageerror', cleanup, { once: true });
    signal?.addEventListener('abort', abort, { once: true });
    return worker;
  } catch (error) {
    release();
    throw error;
  }
}
