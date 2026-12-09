/**
 * Binary data kept in IndexedDB. WebKit refuses to store Blob/File values in private
 * browsing ("Error preparing Blob/File data"), so new writes use ArrayBuffer. Older
 * records may still hold a Blob; readers accept both.
 */
export type StoredBytes = Blob | ArrayBuffer;

export function toStoredBytes(data: Uint8Array): ArrayBuffer {
  return data.slice().buffer as ArrayBuffer;
}

export async function blobToStoredBytes(blob: Blob): Promise<ArrayBuffer> {
  return blob.arrayBuffer();
}

export function asBlob(data: StoredBytes, type: string): Blob {
  return data instanceof Blob ? data : new Blob([data], { type });
}

export function storedSize(data: StoredBytes): number {
  return data instanceof Blob ? data.size : data.byteLength;
}
