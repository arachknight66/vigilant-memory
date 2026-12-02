/// <reference lib="webworker" />
import '../compat/polyfills';
import { SearchWorkerRuntime } from '../engine/search-worker-runtime';
import type { SearchWorkerRequest } from '../engine/search-worker-runtime';
export type { SearchWorkerRequest, SearchWorkerResponse } from '../engine/search-worker-runtime';
declare let self: DedicatedWorkerGlobalScope;
const runtime = new SearchWorkerRuntime(response => self.postMessage(response));
self.addEventListener('message', (event: MessageEvent<SearchWorkerRequest>) => {
  void runtime.handle(event.data);
});
